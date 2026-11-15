import { NextResponse } from 'next/server';
import { getDatabase, logActivity } from '@/lib/db';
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

    const db = getDatabase();

    // Assigned judges
    const assignedJudges = db.prepare(`
      SELECT j.id as judge_id, u.id as user_id, u.full_name, u.username, u.email, 
             j.organization, j.bio, j.phone, cj.assigned_at,
             (SELECT COUNT(*) FROM evaluations WHERE competition_id = ? AND judge_id = j.id AND status = 'submitted') as submitted_evals,
             (SELECT COUNT(*) FROM evaluations WHERE competition_id = ? AND judge_id = j.id AND status = 'draft') as draft_evals
      FROM competition_judges cj
      JOIN judges j ON cj.judge_id = j.id
      JOIN users u ON j.user_id = u.id
      WHERE cj.competition_id = ?
      ORDER BY j.id ASC
    `).all(competitionId, competitionId, competitionId);

    // Available unassigned judges
    const availableJudges = db.prepare(`
      SELECT j.id as judge_id, u.full_name, u.username, u.email, j.organization
      FROM judges j
      JOIN users u ON j.user_id = u.id
      WHERE u.is_active = 1
        AND j.id NOT IN (SELECT judge_id FROM competition_judges WHERE competition_id = ?)
      ORDER BY u.full_name ASC
    `).all(competitionId);

    return NextResponse.json({ assignedJudges, availableJudges });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to fetch judges' }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const competitionId = parseInt(params.id, 10);
    const body = await request.json();
    const { judge_id } = body;

    if (!judge_id) {
      return NextResponse.json({ error: 'Judge ID is required' }, { status: 400 });
    }

    const db = getDatabase();
    const now = new Date().toISOString();

    const judge = db.prepare(`
      SELECT u.full_name FROM judges j JOIN users u ON j.user_id = u.id WHERE j.id = ?
    `).get(judge_id) as { full_name: string } | undefined;

    if (!judge) {
      return NextResponse.json({ error: 'Judge not found' }, { status: 404 });
    }

    db.prepare(`
      INSERT OR IGNORE INTO competition_judges (competition_id, judge_id, assigned_at)
      VALUES (?, ?, ?)
    `).run(competitionId, judge_id, now);

    logActivity(
      user.id,
      user.full_name,
      'JUDGE_ASSIGNED',
      `Assigned judge "${judge.full_name}" to competition`,
      competitionId
    );

    return NextResponse.json({ success: true, message: 'Judge assigned successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to assign judge' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const competitionId = parseInt(params.id, 10);
    const { searchParams } = new URL(request.url);
    const judgeId = searchParams.get('judge_id');

    if (!judgeId) {
      return NextResponse.json({ error: 'Judge ID is required' }, { status: 400 });
    }

    const db = getDatabase();
    const judge = db.prepare(`
      SELECT u.full_name FROM judges j JOIN users u ON j.user_id = u.id WHERE j.id = ?
    `).get(judgeId) as { full_name: string } | undefined;

    db.prepare(`
      DELETE FROM competition_judges WHERE competition_id = ? AND judge_id = ?
    `).run(competitionId, judgeId);

    logActivity(
      user.id,
      user.full_name,
      'JUDGE_REMOVED',
      `Unassigned judge "${judge ? judge.full_name : judgeId}" from competition`,
      competitionId
    );

    return NextResponse.json({ success: true, message: 'Judge unassigned successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to unassign judge' }, { status: 500 });
  }
}
