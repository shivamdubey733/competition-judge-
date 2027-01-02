import { NextResponse } from 'next/server';
import {
  COLLECTIONS,
  CompetitionDoc,
  CompetitionJudgeDoc,
  deleteWhere,
  EvaluationDoc,
  getCompetitionCreator,
  getDb,
  JudgeDoc,
  JudgingCriterionDoc,
  logActivity,
  TeamDoc,
  TeamMemberDoc,
  UserDoc,
} from '@/lib/db';
import { canManageCompetition } from '@/lib/auth-guards';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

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

    const db = getDb();
    const [compSnap, teamsSnap, criteriaSnap, cjSnap, evalsSnap] = await Promise.all([
      db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get(),
      db.collection(COLLECTIONS.TEAMS).where('competition_id', '==', competitionId).get(),
      db.collection(COLLECTIONS.JUDGING_CRITERIA).where('competition_id', '==', competitionId).get(),
      db.collection(COLLECTIONS.COMPETITION_JUDGES).where('competition_id', '==', competitionId).get(),
      db.collection(COLLECTIONS.EVALUATIONS).where('competition_id', '==', competitionId).get(),
    ]);

    if (!compSnap.exists) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    const comp = compSnap.data() as CompetitionDoc;
    if (!canManageCompetition(user, comp)) {
      return NextResponse.json(
        { error: 'Forbidden: This competition is managed by another administrator.' },
        { status: 403 }
      );
    }
    const rawTeams = teamsSnap.docs
      .map((d) => d.data() as TeamDoc)
      .sort((a, b) => a.id - b.id);
    const evals = evalsSnap.docs.map((d) => d.data() as EvaluationDoc);
    const cjList = cjSnap.docs.map((d) => d.data() as CompetitionJudgeDoc);

    // Targeted fetch for only this competition's team members and assigned judges
    const teamIds = rawTeams.map((t) => t.id);
    const memberPromises: Promise<FirebaseFirestore.QuerySnapshot>[] = [];
    for (let i = 0; i < teamIds.length; i += 30) {
      const chunk = teamIds.slice(i, i + 30);
      memberPromises.push(
        db.collection(COLLECTIONS.TEAM_MEMBERS).where('team_id', 'in', chunk).get()
      );
    }

    const assignedJudgeIds = Array.from(new Set(cjList.map((cj) => cj.judge_id)));
    const judgeRefs = assignedJudgeIds.map((jid) =>
      db.collection(COLLECTIONS.JUDGES).doc(String(jid))
    );

    const [memberSnaps, judgeDocs, creator] = await Promise.all([
      Promise.all(memberPromises),
      judgeRefs.length > 0 ? db.getAll(...judgeRefs) : Promise.resolve([]),
      getCompetitionCreator(comp.created_by),
    ]);

    const allMembers = memberSnaps.flatMap((s) =>
      s.docs.map((d) => d.data() as TeamMemberDoc)
    );

    const teams = rawTeams.map((t) => {
      const teamMembers = allMembers
        .filter((m) => m.team_id === t.id)
        .sort((a, b) => a.id - b.id);
      return {
        ...t,
        members_count: teamMembers.length,
        members: teamMembers,
      };
    });

    const criteria = criteriaSnap.docs
      .map((d) => d.data() as JudgingCriterionDoc)
      .sort((a, b) => a.order_index - b.order_index || a.id - b.id);

    const judgeById = new Map<number, JudgeDoc>();
    const userIds = new Set<number>();
    for (const d of judgeDocs) {
      if (!d.exists) continue;
      const j = d.data() as JudgeDoc;
      judgeById.set(j.id, j);
      userIds.add(j.user_id);
    }

    const userRefs = Array.from(userIds).map((uid) =>
      db.collection(COLLECTIONS.USERS).doc(String(uid))
    );
    const userDocs = userRefs.length > 0 ? await db.getAll(...userRefs) : [];

    const userById = new Map<number, UserDoc>();
    for (const d of userDocs) {
      if (!d.exists) continue;
      const u = d.data() as UserDoc;
      userById.set(u.id, u);
    }

    const judges = cjList
      .map((cj) => {
        const j = judgeById.get(cj.judge_id);
        const u = j ? userById.get(j.user_id) : undefined;
        if (!j || !u) return null;
        return {
          id: j.id,
          judge_id: j.id,
          user_id: u.id,
          full_name: u.full_name,
          username: u.username,
          email: u.email,
          organization: j.organization,
          bio: j.bio,
          phone: j.phone,
          assigned_at: cj.assigned_at,
          submitted_evaluations_count: evals.filter(
            (e) => e.judge_id === j.id && e.status === 'submitted'
          ).length,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.judge_id - b.judge_id);

    const totalMaxMarks = criteria.reduce((sum, c) => sum + Number(c.max_marks), 0);

    return NextResponse.json({
      competition: {
        ...comp,
        is_results_published: Boolean(comp.is_results_published),
        is_finalized: Boolean(comp.is_finalized),
        is_registration_open: Boolean(comp.is_registration_open),
        created_by_name: creator.name,
        created_by_email: creator.email,
      },
      teams,
      criteria,
      judges,
      totalMaxMarks,
    });
  } catch (error: any) {
    console.error('Competition details error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch competition' },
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
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const body = await request.json();
    const db = getDb();
    const compRef = db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId));
    const existingSnap = await compRef.get();
    if (!existingSnap.exists) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    const existing = existingSnap.data() as CompetitionDoc;
    if (!canManageCompetition(user, existing)) {
      return NextResponse.json(
        { error: 'Forbidden: You can only modify your own competitions.' },
        { status: 403 }
      );
    }
    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    const description =
      body.description !== undefined ? String(body.description).trim() : existing.description;
    const event_date = body.event_date !== undefined ? body.event_date : existing.event_date;
    const venue = body.venue !== undefined ? String(body.venue).trim() : existing.venue;
    const status = body.status !== undefined ? body.status : existing.status;
    const max_teams = body.max_teams !== undefined ? Number(body.max_teams) : existing.max_teams;
    const max_judges =
      body.max_judges !== undefined ? Number(body.max_judges) : existing.max_judges;
    const max_members_per_team =
      body.max_members_per_team !== undefined
        ? Number(body.max_members_per_team) > 0
          ? Math.min(50, Math.max(1, Math.floor(Number(body.max_members_per_team))))
          : 0
        : (existing.max_members_per_team ?? 0);
    const is_results_published =
      body.is_results_published !== undefined
        ? body.is_results_published
          ? 1
          : 0
        : existing.is_results_published;
    const is_finalized =
      body.is_finalized !== undefined ? (body.is_finalized ? 1 : 0) : existing.is_finalized;
    const is_registration_open =
      body.is_registration_open !== undefined
        ? body.is_registration_open
          ? 1
          : 0
        : (existing.is_registration_open ?? 0);

    await compRef.update({
      name,
      description,
      event_date,
      venue,
      status,
      max_teams,
      max_judges,
      max_members_per_team,
      is_results_published,
      is_finalized,
      is_registration_open,
      updated_at: new Date().toISOString(),
    });

    await logActivity(
      user.id,
      user.full_name,
      'COMPETITION_UPDATED',
      `Updated settings for "${name}" (Status: ${status}, Reg Open: ${Boolean(is_registration_open)}, Published: ${Boolean(is_results_published)}, Finalized: ${Boolean(is_finalized)})`,
      competitionId
    );

    return NextResponse.json({ success: true, message: 'Competition updated successfully' });
  } catch (error: any) {
    console.error('Competition update error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to update competition' },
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
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const db = getDb();
    const compRef = db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId));
    const existingSnap = await compRef.get();
    if (!existingSnap.exists) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    const existing = existingSnap.data() as CompetitionDoc;
    if (!canManageCompetition(user, existing)) {
      return NextResponse.json(
        { error: 'Forbidden: You can only delete your own competitions.' },
        { status: 403 }
      );
    }

    // Cascade delete related docs
    const [deletedTeamIds, deletedEvalIds] = await Promise.all([
      deleteWhere(COLLECTIONS.TEAMS, 'competition_id', competitionId),
      deleteWhere(COLLECTIONS.EVALUATIONS, 'competition_id', competitionId),
    ]);

    await Promise.all([
      ...deletedTeamIds.map((tid) => deleteWhere(COLLECTIONS.TEAM_MEMBERS, 'team_id', tid)),
      ...deletedEvalIds.map((eid) =>
        deleteWhere(COLLECTIONS.EVALUATION_SCORES, 'evaluation_id', eid)
      ),
      deleteWhere(COLLECTIONS.COMPETITION_JUDGES, 'competition_id', competitionId),
      deleteWhere(COLLECTIONS.JUDGING_CRITERIA, 'competition_id', competitionId),
      deleteWhere(COLLECTIONS.TEAM_PENALTIES, 'competition_id', competitionId),
      deleteWhere(COLLECTIONS.ACTIVITY_LOGS, 'competition_id', competitionId),
      compRef.delete(),
    ]);

    await logActivity(
      user.id,
      user.full_name,
      'COMPETITION_DELETED',
      `Deleted competition: "${existing.name}" (ID: ${competitionId})`
    );

    return NextResponse.json({ success: true, message: 'Competition deleted successfully' });
  } catch (error: any) {
    console.error('Competition delete error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to delete competition' },
      { status: 500 }
    );
  }
}
