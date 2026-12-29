import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  CompetitionDoc,
  getDb,
  nextId,
  TeamDoc,
} from '@/lib/db';
import { canManageCompetition } from '@/lib/auth-guards';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = ['active', 'absent', 'disqualified'] as const;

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
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const body = await request.json();
    const teamId = Number(body.team_id);
    const nextStatus = String(body.participation_status || 'active').toLowerCase();
    const statusReason = String(body.status_reason || '').trim().slice(0, 300);

    if (!teamId || isNaN(teamId)) {
      return NextResponse.json({ error: 'Valid team_id is required.' }, { status: 400 });
    }
    if (!ALLOWED_STATUSES.includes(nextStatus as any)) {
      return NextResponse.json(
        { error: 'Invalid status. Must be active, absent, or disqualified.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const [compSnap, teamSnap, logId] = await Promise.all([
      db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get(),
      db.collection(COLLECTIONS.TEAMS).doc(String(teamId)).get(),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
    ]);

    if (!compSnap.exists) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }
    const comp = compSnap.data() as CompetitionDoc;
    if (!canManageCompetition(user, comp)) {
      return NextResponse.json(
        { error: 'Forbidden: You can only manage teams in your own competitions.' },
        { status: 403 }
      );
    }
    if (comp.is_finalized) {
      return NextResponse.json(
        { error: 'Competition is finalized and locked. Unlock scores first to change team status.' },
        { status: 403 }
      );
    }

    if (!teamSnap.exists || (teamSnap.data() as TeamDoc).competition_id !== competitionId) {
      return NextResponse.json({ error: 'Team not found in this competition.' }, { status: 404 });
    }

    const team = teamSnap.data() as TeamDoc;
    const cleanReason = nextStatus === 'active' ? '' : statusReason;
    const batch = db.batch();
    batch.update(teamSnap.ref, {
      participation_status: nextStatus,
      status_reason: cleanReason,
      updated_at: new Date().toISOString(),
    });
    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'TEAM_STATUS_UPDATED',
      `Set team "${team.name}" status to ${nextStatus.toUpperCase()}${cleanReason ? ` (${cleanReason})` : ''}`,
      competitionId
    );
    await batch.commit();

    return NextResponse.json({
      success: true,
      participation_status: nextStatus,
      status_reason: cleanReason,
      message: `Team "${team.name}" marked as ${nextStatus.toUpperCase()}.`,
    });
  } catch (error: any) {
    console.error('Team status PUT error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to update team status' },
      { status: 500 }
    );
  }
}
