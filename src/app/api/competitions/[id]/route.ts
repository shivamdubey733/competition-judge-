import { NextResponse } from 'next/server';
import {
  COLLECTIONS,
  CompetitionDoc,
  CompetitionJudgeDoc,
  deleteWhere,
  EvaluationDoc,
  getDb,
  JudgeDoc,
  JudgingCriterionDoc,
  logActivity,
  TeamDoc,
  TeamMemberDoc,
  UserDoc,
} from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const competitionId = parseInt(params.id, 10);
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const db = getDb();
    const [compSnap, teamsSnap, membersSnap, criteriaSnap, cjSnap, judgesSnap, usersSnap, evalsSnap] =
      await Promise.all([
        db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get(),
        db.collection(COLLECTIONS.TEAMS).where('competition_id', '==', competitionId).get(),
        db.collection(COLLECTIONS.TEAM_MEMBERS).get(),
        db.collection(COLLECTIONS.JUDGING_CRITERIA).where('competition_id', '==', competitionId).get(),
        db.collection(COLLECTIONS.COMPETITION_JUDGES).where('competition_id', '==', competitionId).get(),
        db.collection(COLLECTIONS.JUDGES).get(),
        db.collection(COLLECTIONS.USERS).get(),
        db.collection(COLLECTIONS.EVALUATIONS).where('competition_id', '==', competitionId).get(),
      ]);

    if (!compSnap.exists) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    const comp = compSnap.data() as CompetitionDoc;
    const allMembers = membersSnap.docs.map((d) => d.data() as TeamMemberDoc);
    const evals = evalsSnap.docs.map((d) => d.data() as EvaluationDoc);

    const teams = teamsSnap.docs
      .map((d) => d.data() as TeamDoc)
      .sort((a, b) => a.id - b.id)
      .map((t) => ({
        ...t,
        members_count: allMembers.filter((m) => m.team_id === t.id).length,
      }));

    const criteria = criteriaSnap.docs
      .map((d) => d.data() as JudgingCriterionDoc)
      .sort((a, b) => a.order_index - b.order_index || a.id - b.id);

    const judgeById = new Map<number, JudgeDoc>();
    for (const d of judgesSnap.docs) {
      const j = d.data() as JudgeDoc;
      judgeById.set(j.id, j);
    }

    const userById = new Map<number, UserDoc>();
    for (const d of usersSnap.docs) {
      const u = d.data() as UserDoc;
      userById.set(u.id, u);
    }

    const judges = cjSnap.docs
      .map((d) => d.data() as CompetitionJudgeDoc)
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
    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    const description =
      body.description !== undefined ? String(body.description).trim() : existing.description;
    const event_date = body.event_date !== undefined ? body.event_date : existing.event_date;
    const venue = body.venue !== undefined ? String(body.venue).trim() : existing.venue;
    const status = body.status !== undefined ? body.status : existing.status;
    const max_teams = body.max_teams !== undefined ? Number(body.max_teams) : existing.max_teams;
    const max_judges =
      body.max_judges !== undefined ? Number(body.max_judges) : existing.max_judges;
    const is_results_published =
      body.is_results_published !== undefined
        ? body.is_results_published
          ? 1
          : 0
        : existing.is_results_published;
    const is_finalized =
      body.is_finalized !== undefined ? (body.is_finalized ? 1 : 0) : existing.is_finalized;

    await compRef.update({
      name,
      description,
      event_date,
      venue,
      status,
      max_teams,
      max_judges,
      is_results_published,
      is_finalized,
      updated_at: new Date().toISOString(),
    });

    await logActivity(
      user.id,
      user.full_name,
      'COMPETITION_UPDATED',
      `Updated settings for "${name}" (Status: ${status}, Published: ${Boolean(is_results_published)}, Finalized: ${Boolean(is_finalized)})`,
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
