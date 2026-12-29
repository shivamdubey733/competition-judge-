import { NextResponse } from 'next/server';
import {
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
    if (!user || user.role !== 'judge' || !user.judge_id) {
      return NextResponse.json({ error: 'Unauthorized: Judge access required' }, { status: 403 });
    }

    const db = getDb();
    const [cjSnap, compsSnap, teamsSnap, criteriaSnap, evalsSnap] = await Promise.all([
      db.collection(COLLECTIONS.COMPETITION_JUDGES).where('judge_id', '==', user.judge_id).get(),
      db.collection(COLLECTIONS.COMPETITIONS).get(),
      db.collection(COLLECTIONS.TEAMS).get(),
      db.collection(COLLECTIONS.JUDGING_CRITERIA).get(),
      db.collection(COLLECTIONS.EVALUATIONS).where('judge_id', '==', user.judge_id).get(),
    ]);

    const compsMap = new Map<number, CompetitionDoc>();
    for (const d of compsSnap.docs) {
      const c = d.data() as CompetitionDoc;
      compsMap.set(c.id, c);
    }

    const teams = teamsSnap.docs.map((d) => d.data() as TeamDoc);
    const criteria = criteriaSnap.docs.map((d) => d.data() as JudgingCriterionDoc);
    const myEvals = evalsSnap.docs.map((d) => d.data() as EvaluationDoc);

    const enriched = cjSnap.docs
      .map((d) => d.data() as CompetitionJudgeDoc)
      .map((cj) => {
        const comp = compsMap.get(cj.competition_id);
        if (!comp) return null;

        const activeCompTeams = teams.filter(
          (t) => t.competition_id === comp.id && (t.participation_status || 'active') === 'active'
        );
        const activeTeamIds = new Set(activeCompTeams.map((t) => t.id));
        const total_teams = activeCompTeams.length;
        const compEvals = myEvals.filter(
          (e) => e.competition_id === comp.id && activeTeamIds.has(e.team_id)
        );
        const evaluated_teams = compEvals.filter((e) => e.status === 'submitted').length;
        const draft_teams = compEvals.filter((e) => e.status === 'draft').length;
        const total_max_marks = criteria
          .filter((cr) => cr.competition_id === comp.id)
          .reduce((sum, cr) => sum + Number(cr.max_marks), 0);

        const pending_teams = Math.max(0, total_teams - evaluated_teams);
        const progress_percentage =
          total_teams > 0 ? Math.round((evaluated_teams / total_teams) * 100) : 0;

        return {
          id: comp.id,
          name: comp.name,
          description: comp.description,
          event_date: comp.event_date,
          venue: comp.venue,
          status: comp.status,
          is_finalized: comp.is_finalized,
          is_results_published: comp.is_results_published,
          assigned_at: cj.assigned_at,
          total_teams,
          evaluated_teams,
          draft_teams,
          total_max_marks,
          pending_teams,
          progress_percentage,
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .sort((a, b) => (STATUS_ORDER[a.status] || 9) - (STATUS_ORDER[b.status] || 9) || b.id - a.id);

    return NextResponse.json({ competitions: enriched });
  } catch (error: any) {
    console.error('Judge competitions error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch judge competitions' },
      { status: 500 }
    );
  }
}
