import { NextResponse } from 'next/server';
import {
  ActivityLogDoc,
  COLLECTIONS,
  CompetitionDoc,
  CompetitionJudgeDoc,
  EvaluationDoc,
  getDb,
  JudgingCriterionDoc,
  TeamDoc,
} from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const STATUS_ORDER: Record<string, number> = {
  Active: 1,
  Upcoming: 2,
  Completed: 3,
};

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const db = getDb();
    const [compsSnap, teamsSnap, judgesSnap, cjSnap, criteriaSnap, evalsSnap, logsSnap] =
      await Promise.all([
        db.collection(COLLECTIONS.COMPETITIONS).get(),
        db.collection(COLLECTIONS.TEAMS).get(),
        db.collection(COLLECTIONS.JUDGES).get(),
        db.collection(COLLECTIONS.COMPETITION_JUDGES).get(),
        db.collection(COLLECTIONS.JUDGING_CRITERIA).get(),
        db.collection(COLLECTIONS.EVALUATIONS).get(),
        db.collection(COLLECTIONS.ACTIVITY_LOGS).get(),
      ]);

    const comps = compsSnap.docs.map((d) => d.data() as CompetitionDoc);
    const teams = teamsSnap.docs.map((d) => d.data() as TeamDoc);
    const cjList = cjSnap.docs.map((d) => d.data() as CompetitionJudgeDoc);
    const criteria = criteriaSnap.docs.map((d) => d.data() as JudgingCriterionDoc);
    const evals = evalsSnap.docs.map((d) => d.data() as EvaluationDoc);
    const submittedEvals = evals.filter((e) => e.status === 'submitted');

    const recentActivities = logsSnap.docs
      .map((d) => d.data() as ActivityLogDoc)
      .sort((a, b) => b.id - a.id)
      .slice(0, 10);

    const activeCompetitionList = [...comps]
      .sort((a, b) => (STATUS_ORDER[a.status] || 9) - (STATUS_ORDER[b.status] || 9) || b.id - a.id)
      .slice(0, 5)
      .map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
        event_date: c.event_date,
        venue: c.venue,
        teams_count: teams.filter((t) => t.competition_id === c.id).length,
        judges_count: cjList.filter((cj) => cj.competition_id === c.id).length,
        submitted_evals: submittedEvals.filter((e) => e.competition_id === c.id).length,
        total_max_marks: criteria
          .filter((cr) => cr.competition_id === c.id)
          .reduce((sum, cr) => sum + Number(cr.max_marks), 0),
      }));

    return NextResponse.json({
      stats: {
        totalCompetitions: comps.length,
        activeCompetitions: comps.filter((c) => c.status === 'Active').length,
        completedCompetitions: comps.filter((c) => c.status === 'Completed').length,
        upcomingCompetitions: comps.filter((c) => c.status === 'Upcoming').length,
        totalTeams: teams.length,
        totalJudges: judgesSnap.size,
        submittedEvaluations: submittedEvals.length,
      },
      recentActivities,
      activeCompetitions: activeCompetitionList,
    });
  } catch (error: any) {
    console.error('Stats API error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch dashboard stats' },
      { status: 500 }
    );
  }
}
