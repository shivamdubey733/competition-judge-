import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'judge' || !user.judge_id) {
      return NextResponse.json({ error: 'Unauthorized: Judge access required' }, { status: 403 });
    }

    const db = getDatabase();

    // Query competitions assigned to this judge
    const competitions = db.prepare(`
      SELECT 
        c.id, c.name, c.description, c.event_date, c.venue, c.status,
        c.is_finalized, c.is_results_published,
        cj.assigned_at,
        (SELECT COUNT(*) FROM teams WHERE competition_id = c.id) as total_teams,
        (SELECT COUNT(*) FROM evaluations WHERE competition_id = c.id AND judge_id = ? AND status = 'submitted') as evaluated_teams,
        (SELECT COUNT(*) FROM evaluations WHERE competition_id = c.id AND judge_id = ? AND status = 'draft') as draft_teams,
        (SELECT COALESCE(SUM(max_marks), 0) FROM judging_criteria WHERE competition_id = c.id) as total_max_marks
      FROM competition_judges cj
      JOIN competitions c ON cj.competition_id = c.id
      WHERE cj.judge_id = ?
      ORDER BY 
        CASE c.status WHEN 'Active' THEN 1 WHEN 'Upcoming' THEN 2 ELSE 3 END,
        c.id DESC
    `).all(user.judge_id, user.judge_id, user.judge_id) as any[];

    // Calculate pending teams and completion percentage
    const enriched = competitions.map((comp) => {
      const pending = Math.max(0, comp.total_teams - comp.evaluated_teams);
      const progressPct = comp.total_teams > 0 ? Math.round((comp.evaluated_teams / comp.total_teams) * 100) : 0;
      return {
        ...comp,
        pending_teams: pending,
        progress_percentage: progressPct,
      };
    });

    return NextResponse.json({ competitions: enriched });
  } catch (error: any) {
    console.error('Judge competitions error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to fetch judge competitions' }, { status: 500 });
  }
}
