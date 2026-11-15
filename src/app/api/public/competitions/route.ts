import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';

export async function GET() {
  try {
    const db = getDatabase();

    const competitions = db.prepare(`
      SELECT 
        c.id, c.name, c.description, c.event_date, c.venue, c.status,
        c.is_results_published, c.is_finalized,
        (SELECT COUNT(*) FROM teams WHERE competition_id = c.id) as team_count,
        (SELECT COUNT(*) FROM competition_judges WHERE competition_id = c.id) as judge_count
      FROM competitions c
      WHERE c.is_results_published = 1 OR c.status = 'Completed'
      ORDER BY c.event_date DESC, c.id DESC
    `).all();

    return NextResponse.json({ competitions });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to fetch public competitions' }, { status: 500 });
  }
}
