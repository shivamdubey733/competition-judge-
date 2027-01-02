import { NextResponse } from 'next/server';
import { calculateCompetitionResults } from '@/lib/scoring';
import { COLLECTIONS, CompetitionDoc, getDb } from '@/lib/db';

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
    const compSnap = await db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get();

    if (!compSnap.exists) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    const comp = compSnap.data() as CompetitionDoc;
    if (!comp.is_results_published && comp.status !== 'Completed') {
      return NextResponse.json(
        { error: 'Official results for this competition have not been released to the public yet.' },
        { status: 403 }
      );
    }

    const results = await calculateCompetitionResults(competitionId);

    // Public view hides Absent / Disqualified teams and private penalty reasons
    const activeRanked = results.results.filter(
      (r) => (r.participation_status || 'active') === 'active'
    );

    const publicResults = {
      competition_id: results.competition_id,
      competition_name: results.competition_name,
      event_date: results.event_date || '',
      venue: results.venue || '',
      created_by_name: results.created_by_name || 'Administrator',
      created_by_email: results.created_by_email || '',
      status: results.status,
      is_finalized: results.is_finalized,
      is_provisional: results.is_provisional,
      total_teams: activeRanked.length,
      total_judges: results.total_judges,
      max_possible_final_score: results.max_possible_final_score,
      criteria: results.criteria,
      leaderboard: activeRanked.map((r) => ({
        rank: r.rank,
        team_name: r.team_name,
        reg_number: r.reg_number,
        description: r.description,
        gross_score: r.gross_score,
        penalty_marks: r.penalty_marks,
        final_score: r.final_score,
        average_score: r.average_score,
        is_tied: r.is_tied,
        judge_scores: r.judge_scores.map((js) => ({
          judge_name: js.judge_name,
          organization: js.organization,
          total_score: js.total_score,
        })),
      })),
    };

    return NextResponse.json(
      { leaderboard: publicResults },
      { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch public leaderboard' },
      { status: 500 }
    );
  }
}
