import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const competitionId = searchParams.get('competition_id');
    const limit = Math.min(200, parseInt(searchParams.get('limit') || '100', 10));

    const db = getDatabase();

    let query = `
      SELECT 
        a.id,
        a.user_id,
        a.user_name,
        a.action,
        a.details,
        a.competition_id,
        a.created_at,
        c.name as competition_name
      FROM activity_logs a
      LEFT JOIN competitions c ON a.competition_id = c.id
    `;

    const params: any[] = [];
    if (competitionId) {
      query += ` WHERE a.competition_id = ? `;
      params.push(parseInt(competitionId, 10));
    }

    query += ` ORDER BY a.id DESC LIMIT ? `;
    params.push(limit);

    const logs = db.prepare(query).all(...params);

    return NextResponse.json({ logs });
  } catch (error: any) {
    console.error('Activity logs error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to fetch activity logs' }, { status: 500 });
  }
}
