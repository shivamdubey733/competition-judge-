import { NextResponse } from 'next/server';
import { calculateCompetitionResults } from '@/lib/scoring';
import { getDatabase } from '@/lib/db';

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

    const db = getDatabase();
    const comp = db.prepare('SELECT is_results_published, status FROM competitions WHERE id = ?').get(competitionId) as { is_results_published: number; status: string } | undefined;

    if (!comp) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    if (!comp.is_results_published && comp.status !== 'Completed') {
      return NextResponse.json(
        { error: 'Official results for this competition have not been released to the public yet.' },
        { status: 403 }
      );
    }

    const results = calculateCompetitionResults(competitionId);

    // Sanitize results for public viewing (strip internal judge IDs or sensitive contact info)
    const publicResults = {
      competition_id: results.competition_id,
      competition_name: results.competition_name,
      status: results.status,
      is_finalized: results.is_finalized,
      is_provisional: results.is_provisional,
      total_teams: results.total_teams,
      total_judges: results.total_judges,
      max_possible_final_score: results.max_possible_final_score,
      criteria: results.criteria,
      leaderboard: results.results.map((r) => ({
        rank: r.rank,
        team_name: r.team_name,
        reg_number: r.reg_number,
        description: r.description,
        final_score: r.final_score,
        average_score: r.average_score,
        is_tied: r.is_tied,
        // Individual judge scores without private remarks
        judge_scores: r.judge_scores.map((js) => ({
          judge_name: js.judge_name,
          organization: js.organization,
          total_score: js.total_score,
        })),
      })),
    };

    return NextResponse.json({ leaderboard: publicResults });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to fetch public leaderboard' }, { status: 500 });
  }
}
