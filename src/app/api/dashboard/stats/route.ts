import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const db = getDatabase();

    const totalComps = db.prepare('SELECT COUNT(*) as count FROM competitions').get() as { count: number };
    const activeComps = db.prepare("SELECT COUNT(*) as count FROM competitions WHERE status = 'Active'").get() as { count: number };
    const completedComps = db.prepare("SELECT COUNT(*) as count FROM competitions WHERE status = 'Completed'").get() as { count: number };
    const upcomingComps = db.prepare("SELECT COUNT(*) as count FROM competitions WHERE status = 'Upcoming'").get() as { count: number };
    const totalTeams = db.prepare('SELECT COUNT(*) as count FROM teams').get() as { count: number };
    const totalJudges = db.prepare('SELECT COUNT(*) as count FROM judges').get() as { count: number };
    const totalEvaluations = db.prepare("SELECT COUNT(*) as count FROM evaluations WHERE status = 'submitted'").get() as { count: number };

    const recentActivities = db.prepare(`
      SELECT id, user_name, action, details, competition_id, created_at
      FROM activity_logs
      ORDER BY id DESC
      LIMIT 10
    `).all();

    const activeCompetitionList = db.prepare(`
      SELECT c.id, c.name, c.status, c.event_date, c.venue,
        (SELECT COUNT(*) FROM teams WHERE competition_id = c.id) as teams_count,
        (SELECT COUNT(*) FROM competition_judges WHERE competition_id = c.id) as judges_count,
        (SELECT COUNT(*) FROM evaluations WHERE competition_id = c.id AND status = 'submitted') as submitted_evals,
        (SELECT SUM(max_marks) FROM judging_criteria WHERE competition_id = c.id) as total_max_marks
      FROM competitions c
      ORDER BY 
        CASE c.status WHEN 'Active' THEN 1 WHEN 'Upcoming' THEN 2 ELSE 3 END,
        c.id DESC
      LIMIT 5
    `).all();

    return NextResponse.json({
      stats: {
        totalCompetitions: totalComps.count,
        activeCompetitions: activeComps.count,
        completedCompetitions: completedComps.count,
        upcomingCompetitions: upcomingComps.count,
        totalTeams: totalTeams.count,
        totalJudges: totalJudges.count,
        submittedEvaluations: totalEvaluations.count,
      },
      recentActivities,
      activeCompetitions: activeCompetitionList,
    });
  } catch (error: any) {
    console.error('Stats API error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to fetch dashboard stats' }, { status: 500 });
  }
}
