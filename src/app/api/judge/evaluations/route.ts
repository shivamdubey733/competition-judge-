import { NextResponse } from 'next/server';
import { getDatabase, logActivity } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'judge' || !user.judge_id) {
      return NextResponse.json({ error: 'Unauthorized: Judge access required' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const competitionIdStr = searchParams.get('competition_id');
    if (!competitionIdStr) {
      return NextResponse.json({ error: 'competition_id parameter is required' }, { status: 400 });
    }

    const competitionId = parseInt(competitionIdStr, 10);
    const db = getDatabase();

    // Verify judge is assigned to this competition
    const assignment = db.prepare(`
      SELECT * FROM competition_judges WHERE competition_id = ? AND judge_id = ?
    `).get(competitionId, user.judge_id);

    if (!assignment) {
      return NextResponse.json({ error: 'Access denied: You are not assigned to evaluate this competition' }, { status: 403 });
    }

    const competition = db.prepare(`
      SELECT id, name, description, event_date, venue, status, is_finalized, is_results_published
      FROM competitions WHERE id = ?
    `).get(competitionId) as any;

    // Criteria
    const criteria = db.prepare(`
      SELECT id, name, description, max_marks, order_index
      FROM judging_criteria 
      WHERE competition_id = ? 
      ORDER BY order_index ASC, id ASC
    `).all(competitionId) as Array<{ id: number; name: string; description: string; max_marks: number; order_index: number }>;

    // Teams
    const teams = db.prepare(`
      SELECT id, name, reg_number, description
      FROM teams 
      WHERE competition_id = ? 
      ORDER BY id ASC
    `).all(competitionId) as Array<{ id: number; name: string; reg_number: string; description: string }>;

    // Fetch this judge's evaluations ONLY (other judges' evaluations are strictly excluded)
    const judgeEvaluations = db.prepare(`
      SELECT id, team_id, status, feedback, total_score, submitted_at, updated_at
      FROM evaluations
      WHERE competition_id = ? AND judge_id = ?
    `).all(competitionId, user.judge_id) as any[];

    // Fetch scores for this judge's evaluations
    const evalMap: Record<number, any> = {};
    for (const ev of judgeEvaluations) {
      const scoreRows = db.prepare(`
        SELECT criterion_id, score FROM evaluation_scores WHERE evaluation_id = ?
      `).all(ev.id) as Array<{ criterion_id: number; score: number }>;

      const scores: Record<number, number> = {};
      for (const s of scoreRows) {
        scores[s.criterion_id] = Number(s.score);
      }

      evalMap[ev.team_id] = {
        ...ev,
        scores,
      };
    }

    // Attach evaluation to each team
    const teamsWithEvaluations = teams.map((team) => {
      const evaluation = evalMap[team.id] || null;
      return {
        ...team,
        evaluation: evaluation || {
          id: null,
          status: 'pending',
          feedback: '',
          total_score: 0,
          scores: {},
          submitted_at: null,
        },
      };
    });

    const evaluatedCount = judgeEvaluations.filter((e) => e.status === 'submitted').length;
    const totalTeams = teams.length;
    const pendingCount = Math.max(0, totalTeams - evaluatedCount);

    return NextResponse.json({
      competition,
      criteria,
      teams: teamsWithEvaluations,
      stats: {
        totalTeams,
        evaluatedCount,
        pendingCount,
        progressPct: totalTeams > 0 ? Math.round((evaluatedCount / totalTeams) * 100) : 0,
      },
    });
  } catch (error: any) {
    console.error('Judge evaluations GET error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to fetch evaluations' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'judge' || !user.judge_id) {
      return NextResponse.json({ error: 'Unauthorized: Judge access required' }, { status: 403 });
    }

    const body = await request.json();
    const {
      competition_id,
      team_id,
      scores, // Record<string | number, number>
      feedback = '',
      action, // 'save_draft' | 'submit'
    } = body;

    if (!competition_id || !team_id || !action) {
      return NextResponse.json({ error: 'competition_id, team_id, and action are required' }, { status: 400 });
    }

    const db = getDatabase();

    // 1. Verify judge assignment
    const assignment = db.prepare(`
      SELECT * FROM competition_judges WHERE competition_id = ? AND judge_id = ?
    `).get(competition_id, user.judge_id);

    if (!assignment) {
      return NextResponse.json({ error: 'You are not assigned to evaluate this competition' }, { status: 403 });
    }

    // 2. Verify competition status & locking
    const competition = db.prepare(`
      SELECT id, name, status, is_finalized FROM competitions WHERE id = ?
    `).get(competition_id) as { id: number; name: string; status: string; is_finalized: number } | undefined;

    if (!competition) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    if (competition.is_finalized) {
      return NextResponse.json({ error: 'This competition has been finalized by the administrator. Scores are locked.' }, { status: 403 });
    }

    // 3. Verify existing evaluation state (cannot edit if submitted unless reopened by admin)
    const existingEval = db.prepare(`
      SELECT id, status FROM evaluations WHERE competition_id = ? AND team_id = ? AND judge_id = ?
    `).get(competition_id, team_id, user.judge_id) as { id: number; status: string } | undefined;

    if (existingEval && existingEval.status === 'submitted') {
      return NextResponse.json({
        error: 'This evaluation has already been officially submitted. Contact the administrator to reopen it if changes are needed.',
      }, { status: 403 });
    }

    // 4. Validate criteria & marks
    const criteria = db.prepare(`
      SELECT id, name, max_marks FROM judging_criteria WHERE competition_id = ?
    `).all(competition_id) as Array<{ id: number; name: string; max_marks: number }>;

    let calculatedTotal = 0;
    const cleanScores: Array<{ criterion_id: number; score: number }> = [];

    for (const crit of criteria) {
      const rawVal = scores ? scores[crit.id] : 0;
      const numVal = Number(rawVal);

      if (isNaN(numVal) || numVal < 0) {
        return NextResponse.json({
          error: `Invalid mark for "${crit.name}". Marks must be a positive number.`,
        }, { status: 400 });
      }

      if (numVal > Number(crit.max_marks)) {
        return NextResponse.json({
          error: `Marks for "${crit.name}" cannot exceed the maximum allowed (${crit.max_marks} marks).`,
        }, { status: 400 });
      }

      calculatedTotal += numVal;
      cleanScores.push({ criterion_id: crit.id, score: numVal });
    }

    const newStatus = action === 'submit' ? 'submitted' : 'draft';
    const now = new Date().toISOString();
    const submittedAt = action === 'submit' ? now : null;

    let evaluationId = existingEval?.id;

    if (existingEval) {
      // Update existing evaluation
      db.prepare(`
        UPDATE evaluations
        SET status = ?, feedback = ?, total_score = ?, submitted_at = COALESCE(?, submitted_at), updated_at = ?
        WHERE id = ?
      `).run(newStatus, feedback ? String(feedback).trim() : '', calculatedTotal, submittedAt, now, existingEval.id);
    } else {
      // Insert new evaluation
      const res = db.prepare(`
        INSERT INTO evaluations (competition_id, team_id, judge_id, status, feedback, total_score, submitted_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        competition_id,
        team_id,
        user.judge_id,
        newStatus,
        feedback ? String(feedback).trim() : '',
        calculatedTotal,
        submittedAt,
        now
      );
      evaluationId = Number(res.lastInsertRowid);
    }

    // Save individual criteria marks
    const upsertScore = db.prepare(`
      INSERT INTO evaluation_scores (evaluation_id, criterion_id, score)
      VALUES (?, ?, ?)
      ON CONFLICT(evaluation_id, criterion_id) DO UPDATE SET score = excluded.score
    `);

    for (const sc of cleanScores) {
      upsertScore.run(evaluationId, sc.criterion_id, sc.score);
    }

    const team = db.prepare('SELECT name FROM teams WHERE id = ?').get(team_id) as { name: string } | undefined;

    logActivity(
      user.id,
      user.full_name,
      action === 'submit' ? 'EVALUATION_SUBMITTED' : 'EVALUATION_DRAFT_SAVED',
      `${action === 'submit' ? 'Submitted final evaluation' : 'Saved draft evaluation'} for team "${team?.name}" with total score ${calculatedTotal}`,
      competition_id
    );

    return NextResponse.json({
      success: true,
      evaluationId,
      status: newStatus,
      total_score: calculatedTotal,
      message: action === 'submit' 
        ? `Evaluation successfully submitted! Total score: ${calculatedTotal}` 
        : `Draft evaluation saved. Total score: ${calculatedTotal}`,
    });
  } catch (error: any) {
    console.error('Judge evaluations POST error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to save evaluation' }, { status: 500 });
  }
}
