import { NextResponse } from 'next/server';
import { COLLECTIONS, CompetitionDoc, CompetitionJudgeDoc, getDb, TeamDoc } from '@/lib/db';
import { calculateCompetitionResults } from '@/lib/scoring';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = getDb();
    const [compsSnap, teamsSnap, cjSnap] = await Promise.all([
      db.collection(COLLECTIONS.COMPETITIONS).get(),
      db.collection(COLLECTIONS.TEAMS).get(),
      db.collection(COLLECTIONS.COMPETITION_JUDGES).get(),
    ]);

    const teams = teamsSnap.docs.map((d) => d.data() as TeamDoc);
    const cjList = cjSnap.docs.map((d) => d.data() as CompetitionJudgeDoc);

    const published = compsSnap.docs
      .map((d) => d.data() as CompetitionDoc)
      .filter((c) => Boolean(c.is_results_published) || c.status === 'Completed')
      .sort((a, b) => b.event_date.localeCompare(a.event_date) || b.id - a.id);

    const enriched = await Promise.all(
      published.map(async (c) => {
        const teamCount = teams.filter((t) => t.competition_id === c.id).length;
        const judgeCount = cjList.filter((cj) => cj.competition_id === c.id).length;
        let winner_team: string | null = null;
        let winner_score: number | null = null;

        if (teamCount > 0) {
          try {
            const summary = await calculateCompetitionResults(c.id);
            const top = summary.results[0];
            if (top && top.final_score > 0) {
              winner_team = top.team_name;
              winner_score = top.final_score;
            }
          } catch {
            // leave winner null
          }
        }

        return {
          id: c.id,
          name: c.name,
          description: c.description,
          event_date: c.event_date,
          venue: c.venue,
          status: c.status,
          is_results_published: c.is_results_published,
          is_finalized: c.is_finalized,
          team_count: teamCount,
          total_teams: teamCount,
          judge_count: judgeCount,
          winner_team,
          winner_score,
        };
      })
    );

    return NextResponse.json(
      { competitions: enriched },
      { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch public competitions' },
      { status: 500 }
    );
  }
}
