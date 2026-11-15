import { NextResponse } from 'next/server';
import { getDatabase, logActivity } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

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
    const { evaluation_id, judge_id, team_id } = body;

    const db = getDatabase();
    const now = new Date().toISOString();

    let targetEval: any = null;

    if (evaluation_id) {
      targetEval = db.prepare('SELECT * FROM evaluations WHERE id = ? AND competition_id = ?').get(evaluation_id, competitionId);
    } else if (judge_id && team_id) {
      targetEval = db.prepare('SELECT * FROM evaluations WHERE judge_id = ? AND team_id = ? AND competition_id = ?').get(judge_id, team_id, competitionId);
    }

    if (!targetEval) {
      return NextResponse.json({ error: 'Evaluation not found' }, { status: 404 });
    }

    // Switch status back to 'draft'
    db.prepare(`
      UPDATE evaluations
      SET status = 'draft', updated_at = ?
      WHERE id = ?
    `).run(now, targetEval.id);

    const team = db.prepare('SELECT name FROM teams WHERE id = ?').get(targetEval.team_id) as { name: string } | undefined;
    const judge = db.prepare('SELECT u.full_name FROM judges j JOIN users u ON j.user_id = u.id WHERE j.id = ?').get(targetEval.judge_id) as { full_name: string } | undefined;

    logActivity(
      user.id,
      user.full_name,
      'EVALUATION_REOPENED',
      `Admin reopened evaluation for judge "${judge?.full_name}" on team "${team?.name}" to allow revisions`,
      competitionId
    );

    return NextResponse.json({
      success: true,
      message: 'Evaluation has been successfully reopened for editing.',
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to reopen evaluation' }, { status: 500 });
  }
}
