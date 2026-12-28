import { NextResponse } from 'next/server';
import { COLLECTIONS, CompetitionDoc, getDb } from '@/lib/db';
import { canManageCompetition } from '@/lib/auth-guards';
import { calculateCompetitionResults } from '@/lib/scoring';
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
    const [compSnap, user] = await Promise.all([
      db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get(),
      getCurrentUser(),
    ]);

    if (!compSnap.exists) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    const comp = compSnap.data() as CompetitionDoc;

    // Only the owning admin (or Super Admin) can view unpublished results
    if (!comp.is_results_published && !canManageCompetition(user, comp)) {
      return NextResponse.json(
        {
          error:
            user?.role === 'admin'
              ? 'Forbidden: This competition is managed by another administrator.'
              : 'Official results for this competition have not been published by the administrator yet.',
        },
        { status: 403 }
      );
    }

    const results = await calculateCompetitionResults(competitionId);
    return NextResponse.json({ summary: results, results });
  } catch (error: any) {
    console.error('Results calculation error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to calculate competition results' },
      { status: 500 }
    );
  }
}
