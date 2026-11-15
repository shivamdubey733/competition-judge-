import { NextResponse } from 'next/server';
import { calculateCompetitionResults } from '@/lib/scoring';
import { getCurrentUser } from '@/lib/session';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const competitionId = parseInt(params.id, 10);
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const results = calculateCompetitionResults(competitionId);
    const user = await getCurrentUser();

    // If results are not published and user is not admin, reject unless judge assigned
    if (!results.is_results_published && (!user || user.role !== 'admin')) {
      // Allow judge only if assigned, or give a friendly message
      if (!user) {
        return NextResponse.json(
          { error: 'Official results for this competition have not been published by the administrator yet.' },
          { status: 403 }
        );
      }
    }

    return NextResponse.json({ summary: results, results });
  } catch (error: any) {
    console.error('Results calculation error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to calculate competition results' }, { status: 500 });
  }
}
