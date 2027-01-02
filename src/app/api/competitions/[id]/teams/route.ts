import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  CompetitionDoc,
  deleteWhere,
  getDb,
  logActivity,
  nextId,
  nextIds,
  TeamDoc,
  TeamMemberDoc,
} from '@/lib/db';
import { canManageCompetition } from '@/lib/auth-guards';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

async function verifyTeamOwnership(user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>, competitionId: number) {
  const db = getDb();
  const compSnap = await db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get();
  if (!compSnap.exists) return { ok: false as const, status: 404, error: 'Competition not found' };
  const comp = compSnap.data() as CompetitionDoc;
  if (!canManageCompetition(user, comp)) {
    return {
      ok: false as const,
      status: 403,
      error: 'Forbidden: You can only manage teams in your own competitions.',
    };
  }
  return { ok: true as const, comp };
}

export async function GET(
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

    const check = await verifyTeamOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    const db = getDb();
    const teamsSnap = await db
      .collection(COLLECTIONS.TEAMS)
      .where('competition_id', '==', competitionId)
      .get();

    const rawTeams = teamsSnap.docs
      .map((d) => d.data() as TeamDoc)
      .sort((a, b) => a.id - b.id);

    const teamIds = rawTeams.map((t) => t.id);
    const memberChunks: Promise<FirebaseFirestore.QuerySnapshot>[] = [];
    for (let i = 0; i < teamIds.length; i += 30) {
      const chunk = teamIds.slice(i, i + 30);
      memberChunks.push(
        db.collection(COLLECTIONS.TEAM_MEMBERS).where('team_id', 'in', chunk).get()
      );
    }
    const memberSnaps = await Promise.all(memberChunks);
    const allMembers = memberSnaps
      .flatMap((s) => s.docs.map((d) => d.data() as TeamMemberDoc))
      .sort((a, b) => a.id - b.id);

    const teams = rawTeams.map((t) => ({
      ...t,
      members: allMembers.filter((m) => m.team_id === t.id),
    }));

    return NextResponse.json({ teams });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to fetch teams' }, { status: 500 });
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

    const check = await verifyTeamOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    const body = await request.json();
    const { name, reg_number, college = '', description, contact_email, members = [] } = body;

    if (!name || !reg_number) {
      return NextResponse.json(
        { error: 'Team name and registration number are required' },
        { status: 400 }
      );
    }

    const cleanName = String(name).trim();
    const db = getDb();
    const existingTeamsSnap = await db
      .collection(COLLECTIONS.TEAMS)
      .where('competition_id', '==', competitionId)
      .get();
    const lowerName = cleanName.toLowerCase();
    const duplicate = existingTeamsSnap.docs.some(
      (d) => String((d.data() as TeamDoc).name || '').trim().toLowerCase() === lowerName
    );
    if (duplicate) {
      return NextResponse.json(
        {
          error: `A team named "${cleanName}" already exists in this competition. Team names must be unique within the same competition.`,
        },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const validMembers = Array.isArray(members)
      ? members.filter((m) => m?.name && String(m.name).trim())
      : [];

    const maxMembersPerTeam = Number(check.comp.max_members_per_team) || 0;
    if (maxMembersPerTeam > 0 && validMembers.length > maxMembersPerTeam) {
      return NextResponse.json(
        {
          error: `This competition allows a maximum of ${maxMembersPerTeam} member${maxMembersPerTeam === 1 ? '' : 's'} per team. Remove extra member(s) or increase the limit in Settings.`,
        },
        { status: 400 }
      );
    }

    const [teamId, memberIds, logId] = await Promise.all([
      nextId(COLLECTIONS.TEAMS),
      nextIds(COLLECTIONS.TEAM_MEMBERS, validMembers.length),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
    ]);

    const teamDoc: TeamDoc = {
      id: teamId,
      competition_id: competitionId,
      name: cleanName,
      reg_number: String(reg_number).trim(),
      college: college ? String(college).trim().slice(0, 150) : '',
      description: description ? String(description).trim() : '',
      contact_email: contact_email ? String(contact_email).trim() : '',
      created_at: now,
      updated_at: now,
    };

    const batch = db.batch();
    batch.set(db.collection(COLLECTIONS.TEAMS).doc(String(teamId)), teamDoc);

    validMembers.forEach((m, idx) => {
      const memberId = memberIds[idx];
      batch.set(db.collection(COLLECTIONS.TEAM_MEMBERS).doc(String(memberId)), {
        id: memberId,
        team_id: teamId,
        name: String(m.name).trim(),
        role: m.role ? String(m.role).trim() : 'Member',
        email: m.email ? String(m.email).trim() : '',
        phone: m.phone ? String(m.phone).trim() : '',
        created_at: now,
      });
    });

    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'TEAM_ADDED',
      `Added team "${name}" (${reg_number}) with ${validMembers.length} member(s)`,
      competitionId
    );

    await batch.commit();

    return NextResponse.json({
      success: true,
      teamId,
      message: 'Team added successfully',
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to add team' }, { status: 500 });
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
    const check = await verifyTeamOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }
    const body = await request.json();
    const { team_id, name, reg_number, college = '', description, contact_email, members } = body;

    if (!team_id || !name || !reg_number) {
      return NextResponse.json(
        { error: 'Team ID, name, and registration number are required' },
        { status: 400 }
      );
    }

    const teamId = Number(team_id);
    const cleanName = String(name).trim();
    const db = getDb();
    const ref = db.collection(COLLECTIONS.TEAMS).doc(String(teamId));
    const [snap, existingTeamsSnap] = await Promise.all([
      ref.get(),
      db.collection(COLLECTIONS.TEAMS).where('competition_id', '==', competitionId).get(),
    ]);
    if (!snap.exists || (snap.data() as TeamDoc).competition_id !== competitionId) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    const lowerName = cleanName.toLowerCase();
    const duplicate = existingTeamsSnap.docs.some((d) => {
      const t = d.data() as TeamDoc;
      return t.id !== teamId && String(t.name || '').trim().toLowerCase() === lowerName;
    });
    if (duplicate) {
      return NextResponse.json(
        {
          error: `Another team named "${cleanName}" already exists in this competition. Team names must be unique within the same competition.`,
        },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const validMembers = Array.isArray(members)
      ? members.filter((m) => m?.name && String(m.name).trim())
      : [];

    const maxMembersPerTeam = Number(check.comp.max_members_per_team) || 0;
    if (maxMembersPerTeam > 0 && validMembers.length > maxMembersPerTeam) {
      return NextResponse.json(
        {
          error: `This competition allows a maximum of ${maxMembersPerTeam} member${maxMembersPerTeam === 1 ? '' : 's'} per team. Remove extra member(s) or increase the limit in Settings.`,
        },
        { status: 400 }
      );
    }

    const tasks: Promise<unknown>[] = [
      ref.update({
        name: cleanName,
        reg_number: String(reg_number).trim(),
        college: college ? String(college).trim().slice(0, 150) : '',
        description: description ? String(description).trim() : '',
        contact_email: contact_email ? String(contact_email).trim() : '',
        updated_at: now,
      }),
    ];
    if (Array.isArray(members)) {
      tasks.push(deleteWhere(COLLECTIONS.TEAM_MEMBERS, 'team_id', teamId));
    }

    const [memberIds, logId] = await Promise.all([
      validMembers.length > 0 ? nextIds(COLLECTIONS.TEAM_MEMBERS, validMembers.length) : Promise.resolve([]),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
      ...tasks,
    ]);

    const batch = db.batch();
    validMembers.forEach((m, idx) => {
      const memberId = memberIds[idx];
      batch.set(db.collection(COLLECTIONS.TEAM_MEMBERS).doc(String(memberId)), {
        id: memberId,
        team_id: teamId,
        name: String(m.name).trim(),
        role: m.role ? String(m.role).trim() : 'Member',
        email: m.email ? String(m.email).trim() : '',
        phone: m.phone ? String(m.phone).trim() : '',
        created_at: now,
      });
    });

    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'TEAM_UPDATED',
      `Updated team "${name}" (${reg_number})`,
      competitionId
    );
    await batch.commit();

    return NextResponse.json({ success: true, message: 'Team updated successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to update team' }, { status: 500 });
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
    const check = await verifyTeamOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }
    const { searchParams } = new URL(request.url);
    const teamIdStr = searchParams.get('team_id');

    if (!teamIdStr) {
      return NextResponse.json({ error: 'Team ID is required' }, { status: 400 });
    }

    const teamId = parseInt(teamIdStr, 10);
    const db = getDb();
    const ref = db.collection(COLLECTIONS.TEAMS).doc(String(teamId));
    const snap = await ref.get();

    if (!snap.exists || (snap.data() as TeamDoc).competition_id !== competitionId) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    const team = snap.data() as TeamDoc;
    const deletedEvalIds = await deleteWhere(COLLECTIONS.EVALUATIONS, 'team_id', teamId);
    await Promise.all([
      deleteWhere(COLLECTIONS.TEAM_MEMBERS, 'team_id', teamId),
      deleteWhere(COLLECTIONS.TEAM_PENALTIES, 'team_id', teamId),
      ...deletedEvalIds.map((eid) =>
        deleteWhere(COLLECTIONS.EVALUATION_SCORES, 'evaluation_id', eid)
      ),
      ref.delete(),
    ]);

    await logActivity(
      user.id,
      user.full_name,
      'TEAM_DELETED',
      `Deleted team "${team.name}" (ID: ${teamId})`,
      competitionId
    );

    return NextResponse.json({ success: true, message: 'Team deleted successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to delete team' }, { status: 500 });
  }
}
