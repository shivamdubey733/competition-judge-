import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  CompetitionDoc,
  getDb,
  nextId,
  TeamDoc,
  TeamPenaltyDoc,
} from '@/lib/db';
import { canManageCompetition } from '@/lib/auth-guards';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

async function verifyAccess(
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  competitionId: number
) {
  const db = getDb();
  const compSnap = await db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get();
  if (!compSnap.exists) {
    return { ok: false as const, status: 404, error: 'Competition not found' };
  }
  const comp = compSnap.data() as CompetitionDoc;
  if (!canManageCompetition(user, comp)) {
    return {
      ok: false as const,
      status: 403,
      error: 'Forbidden: You can only manage penalties for your own competitions.',
    };
  }
  return { ok: true as const, comp };
}

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const competitionId = parseInt(params.id, 10);
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const check = await verifyAccess(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    const db = getDb();
    const [penaltiesSnap, teamsSnap] = await Promise.all([
      db.collection(COLLECTIONS.TEAM_PENALTIES).where('competition_id', '==', competitionId).get(),
      db.collection(COLLECTIONS.TEAMS).where('competition_id', '==', competitionId).get(),
    ]);

    const teamMap = new Map<number, TeamDoc>();
    for (const d of teamsSnap.docs) {
      const t = d.data() as TeamDoc;
      teamMap.set(t.id, t);
    }

    const penalties = penaltiesSnap.docs
      .map((d) => d.data() as TeamPenaltyDoc)
      .sort((a, b) => b.id - a.id)
      .map((p) => {
        const t = teamMap.get(p.team_id);
        return {
          ...p,
          team_name: t?.name || `Team #${p.team_id}`,
          reg_number: t?.reg_number || '',
        };
      });

    return NextResponse.json({ penalties });
  } catch (error: any) {
    console.error('Penalties GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch penalties' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const competitionId = parseInt(params.id, 10);
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const check = await verifyAccess(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    if (check.comp.is_finalized) {
      return NextResponse.json(
        { error: 'Competition is finalized and locked. Unlock scores first to add penalties.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const teamId = Number(body.team_id);
    const category = String(body.category || 'Time Limit Exceeded').trim().slice(0, 80);
    const marks = Number(body.marks);
    const reason = String(body.reason || '').trim().slice(0, 300);

    if (!teamId || isNaN(teamId)) {
      return NextResponse.json({ error: 'Please select a valid team.' }, { status: 400 });
    }
    if (!category) {
      return NextResponse.json({ error: 'Penalty type is required.' }, { status: 400 });
    }
    if (isNaN(marks) || marks <= 0 || marks > 1000) {
      return NextResponse.json(
        { error: 'Penalty marks must be a positive number (greater than 0).' },
        { status: 400 }
      );
    }

    const db = getDb();
    const [teamSnap, penaltyId, logId] = await Promise.all([
      db.collection(COLLECTIONS.TEAMS).doc(String(teamId)).get(),
      nextId(COLLECTIONS.TEAM_PENALTIES),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
    ]);

    if (!teamSnap.exists || (teamSnap.data() as TeamDoc).competition_id !== competitionId) {
      return NextResponse.json({ error: 'Team not found in this competition.' }, { status: 404 });
    }

    const team = teamSnap.data() as TeamDoc;
    const cleanMarks = Number(marks.toFixed(2));
    const doc: TeamPenaltyDoc = {
      id: penaltyId,
      competition_id: competitionId,
      team_id: teamId,
      category,
      marks: cleanMarks,
      reason,
      created_by: user.id,
      created_by_name: user.full_name,
      created_at: new Date().toISOString(),
    };

    const batch = db.batch();
    batch.set(db.collection(COLLECTIONS.TEAM_PENALTIES).doc(String(penaltyId)), doc);
    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'TEAM_PENALTY_ADDED',
      `Applied -${cleanMarks} penalty (${category}) to team "${team.name}"${reason ? `: ${reason}` : ''}`,
      competitionId
    );
    await batch.commit();

    return NextResponse.json({
      success: true,
      penalty: { ...doc, team_name: team.name, reg_number: team.reg_number },
      message: `Applied -${cleanMarks} mark penalty to ${team.name}.`,
    });
  } catch (error: any) {
    console.error('Penalties POST error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to add penalty' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const competitionId = parseInt(params.id, 10);
    const check = await verifyAccess(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    if (check.comp.is_finalized) {
      return NextResponse.json(
        { error: 'Competition is finalized and locked. Unlock scores first to edit penalties.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const penaltyId = Number(body.penalty_id);
    const category = String(body.category || 'Time Limit Exceeded').trim().slice(0, 80);
    const marks = Number(body.marks);
    const reason = String(body.reason || '').trim().slice(0, 300);

    if (!penaltyId || isNaN(marks) || marks <= 0 || marks > 1000) {
      return NextResponse.json({ error: 'Valid penalty ID and positive marks are required.' }, { status: 400 });
    }

    const db = getDb();
    const ref = db.collection(COLLECTIONS.TEAM_PENALTIES).doc(String(penaltyId));
    const [snap, logId] = await Promise.all([ref.get(), nextId(COLLECTIONS.ACTIVITY_LOGS)]);

    if (!snap.exists || (snap.data() as TeamPenaltyDoc).competition_id !== competitionId) {
      return NextResponse.json({ error: 'Penalty record not found.' }, { status: 404 });
    }

    const cleanMarks = Number(marks.toFixed(2));
    const batch = db.batch();
    batch.update(ref, { category, marks: cleanMarks, reason });
    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'TEAM_PENALTY_UPDATED',
      `Updated penalty #${penaltyId} to -${cleanMarks} (${category})${reason ? `: ${reason}` : ''}`,
      competitionId
    );
    await batch.commit();

    return NextResponse.json({ success: true, message: 'Penalty updated successfully.' });
  } catch (error: any) {
    console.error('Penalties PUT error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to update penalty' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const competitionId = parseInt(params.id, 10);
    const check = await verifyAccess(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    if (check.comp.is_finalized) {
      return NextResponse.json(
        { error: 'Competition is finalized and locked. Unlock scores first to remove penalties.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const penaltyIdStr = searchParams.get('penalty_id');
    const penaltyId = parseInt(penaltyIdStr || '', 10);
    if (isNaN(penaltyId)) {
      return NextResponse.json({ error: 'penalty_id is required.' }, { status: 400 });
    }

    const db = getDb();
    const ref = db.collection(COLLECTIONS.TEAM_PENALTIES).doc(String(penaltyId));
    const [snap, logId] = await Promise.all([ref.get(), nextId(COLLECTIONS.ACTIVITY_LOGS)]);

    if (!snap.exists || (snap.data() as TeamPenaltyDoc).competition_id !== competitionId) {
      return NextResponse.json({ error: 'Penalty record not found.' }, { status: 404 });
    }

    const existing = snap.data() as TeamPenaltyDoc;
    const batch = db.batch();
    batch.delete(ref);
    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'TEAM_PENALTY_REMOVED',
      `Removed -${existing.marks} penalty (${existing.category}) from team #${existing.team_id}`,
      competitionId
    );
    await batch.commit();

    return NextResponse.json({ success: true, message: 'Penalty removed successfully.' });
  } catch (error: any) {
    console.error('Penalties DELETE error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to delete penalty' },
      { status: 500 }
    );
  }
}
