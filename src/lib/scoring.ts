import { getDatabase } from './db';

export interface CriterionBreakdown {
  id: number;
  name: string;
  max_marks: number;
  score: number;
}

export interface JudgeScoreRecord {
  judge_id: number;
  judge_name: string;
  organization: string;
  status: 'submitted' | 'draft' | 'pending';
  total_score: number;
  feedback: string;
  submitted_at: string | null;
  criterion_scores: Record<number, number>;
}

export interface TeamResult {
  team_id: number;
  team_name: string;
  reg_number: string;
  description: string;
  judge_scores: JudgeScoreRecord[];
  final_score: number;
  average_score: number;
  evaluated_judges_count: number;
  total_judges_count: number;
  is_fully_evaluated: boolean;
  rank: number;
  is_tied: boolean;
}

export interface CompetitionResultsSummary {
  competition_id: number;
  competition_name: string;
  status: string;
  is_finalized: boolean;
  is_results_published: boolean;
  total_teams: number;
  total_judges: number;
  criteria: Array<{ id: number; name: string; max_marks: number }>;
  max_possible_score_per_judge: number;
  max_possible_final_score: number;
  is_provisional: boolean;
  pending_evaluations_count: number;
  total_required_evaluations: number;
  completion_percentage: number;
  results: TeamResult[];
}

export function calculateCompetitionResults(competitionId: number): CompetitionResultsSummary {
  const db = getDatabase();

  // 1. Get competition info
  const comp = db.prepare(`
    SELECT id, name, status, is_finalized, is_results_published 
    FROM competitions WHERE id = ?
  `).get(competitionId) as {
    id: number;
    name: string;
    status: string;
    is_finalized: number;
    is_results_published: number;
  } | undefined;

  if (!comp) {
    throw new Error('Competition not found');
  }

  // 2. Get criteria
  const criteria = db.prepare(`
    SELECT id, name, max_marks 
    FROM judging_criteria 
    WHERE competition_id = ? 
    ORDER BY order_index ASC, id ASC
  `).all(competitionId) as Array<{ id: number; name: string; max_marks: number }>;

  const maxPossiblePerJudge = criteria.reduce((sum, c) => sum + Number(c.max_marks), 0);

  // 3. Get assigned judges
  const assignedJudges = db.prepare(`
    SELECT j.id as judge_id, u.full_name as judge_name, j.organization
    FROM competition_judges cj
    JOIN judges j ON cj.judge_id = j.id
    JOIN users u ON j.user_id = u.id
    WHERE cj.competition_id = ?
    ORDER BY j.id ASC
  `).all(competitionId) as Array<{ judge_id: number; judge_name: string; organization: string }>;

  // 4. Get participating teams
  const teams = db.prepare(`
    SELECT id, name, reg_number, description 
    FROM teams 
    WHERE competition_id = ? 
    ORDER BY id ASC
  `).all(competitionId) as Array<{ id: number; name: string; reg_number: string; description: string }>;

  // 5. Get all evaluations for this competition
  const evaluations = db.prepare(`
    SELECT id, team_id, judge_id, status, feedback, total_score, submitted_at
    FROM evaluations
    WHERE competition_id = ?
  `).all(competitionId) as Array<{
    id: number;
    team_id: number;
    judge_id: number;
    status: 'draft' | 'submitted';
    feedback: string;
    total_score: number;
    submitted_at: string | null;
  }>;

  // 6. Get all evaluation score items
  const evalIds = evaluations.map((e) => e.id);
  let allScores: Array<{ evaluation_id: number; criterion_id: number; score: number }> = [];
  if (evalIds.length > 0) {
    const placeholders = evalIds.map(() => '?').join(',');
    allScores = db.prepare(`
      SELECT evaluation_id, criterion_id, score 
      FROM evaluation_scores 
      WHERE evaluation_id IN (${placeholders})
    `).all(...evalIds) as Array<{ evaluation_id: number; criterion_id: number; score: number }>;
  }

  // Map scores by evaluation id
  const scoresByEval: Record<number, Record<number, number>> = {};
  for (const s of allScores) {
    if (!scoresByEval[s.evaluation_id]) {
      scoresByEval[s.evaluation_id] = {};
    }
    scoresByEval[s.evaluation_id][s.criterion_id] = Number(s.score);
  }

  // Map evaluations by `team_id:judge_id`
  const evalMap: Record<string, (typeof evaluations)[0]> = {};
  for (const e of evaluations) {
    evalMap[`${e.team_id}:${e.judge_id}`] = e;
  }

  const totalJudgesCount = assignedJudges.length;
  const totalRequiredEvaluations = teams.length * totalJudgesCount;
  let totalSubmittedEvaluations = 0;

  // Process each team
  const rawResults: Array<{
    team_id: number;
    team_name: string;
    reg_number: string;
    description: string;
    judge_scores: JudgeScoreRecord[];
    final_score: number;
    average_score: number;
    evaluated_judges_count: number;
    total_judges_count: number;
    is_fully_evaluated: boolean;
  }> = [];

  for (const team of teams) {
    const judgeScores: JudgeScoreRecord[] = [];
    let teamTotalScore = 0;
    let submittedJudgesForTeam = 0;

    for (const judge of assignedJudges) {
      const evaluation = evalMap[`${team.id}:${judge.judge_id}`];
      if (evaluation && evaluation.status === 'submitted') {
        submittedJudgesForTeam += 1;
        totalSubmittedEvaluations += 1;
        teamTotalScore += Number(evaluation.total_score);

        judgeScores.push({
          judge_id: judge.judge_id,
          judge_name: judge.judge_name,
          organization: judge.organization || 'Independent Evaluator',
          status: 'submitted',
          total_score: Number(evaluation.total_score),
          feedback: evaluation.feedback || '',
          submitted_at: evaluation.submitted_at,
          criterion_scores: scoresByEval[evaluation.id] || {},
        });
      } else if (evaluation && evaluation.status === 'draft') {
        judgeScores.push({
          judge_id: judge.judge_id,
          judge_name: judge.judge_name,
          organization: judge.organization || 'Independent Evaluator',
          status: 'draft',
          total_score: Number(evaluation.total_score),
          feedback: evaluation.feedback || '',
          submitted_at: null,
          criterion_scores: scoresByEval[evaluation.id] || {},
        });
      } else {
        judgeScores.push({
          judge_id: judge.judge_id,
          judge_name: judge.judge_name,
          organization: judge.organization || 'Independent Evaluator',
          status: 'pending',
          total_score: 0,
          feedback: '',
          submitted_at: null,
          criterion_scores: {},
        });
      }
    }

    const averageScore = submittedJudgesForTeam > 0 ? Number((teamTotalScore / submittedJudgesForTeam).toFixed(2)) : 0;
    const isFullyEvaluated = totalJudgesCount > 0 && submittedJudgesForTeam === totalJudgesCount;

    rawResults.push({
      team_id: team.id,
      team_name: team.name,
      reg_number: team.reg_number,
      description: team.description || '',
      judge_scores: judgeScores,
      final_score: Number(teamTotalScore.toFixed(2)),
      average_score: averageScore,
      evaluated_judges_count: submittedJudgesForTeam,
      total_judges_count: totalJudgesCount,
      is_fully_evaluated: isFullyEvaluated,
    });
  }

  // Sort teams from highest final score to lowest
  rawResults.sort((a, b) => {
    if (b.final_score !== a.final_score) {
      return b.final_score - a.final_score;
    }
    // Secondary tie-breaker by average or name
    if (b.average_score !== a.average_score) {
      return b.average_score - a.average_score;
    }
    return a.team_name.localeCompare(b.team_name);
  });

  // Assign standard competition ranks (handles ties with equal ranks)
  const rankedResults: TeamResult[] = [];
  let currentRank = 1;

  for (let i = 0; i < rawResults.length; i++) {
    const current = rawResults[i];
    let isTied = false;

    if (i > 0) {
      const prev = rawResults[i - 1];
      if (prev.final_score === current.final_score && current.final_score > 0) {
        // Equal rank to previous
        currentRank = rankedResults[i - 1].rank;
        isTied = true;
        rankedResults[i - 1].is_tied = true;
      } else {
        currentRank = i + 1;
      }
    } else {
      currentRank = 1;
    }

    // Check if next is also tied
    if (i < rawResults.length - 1 && rawResults[i + 1].final_score === current.final_score && current.final_score > 0) {
      isTied = true;
    }

    rankedResults.push({
      ...current,
      rank: currentRank,
      is_tied: isTied,
    });
  }

  const isProvisional = totalRequiredEvaluations > 0 && totalSubmittedEvaluations < totalRequiredEvaluations;
  const pendingCount = totalRequiredEvaluations - totalSubmittedEvaluations;
  const completionPct = totalRequiredEvaluations > 0 ? Math.round((totalSubmittedEvaluations / totalRequiredEvaluations) * 100) : 0;

  return {
    competition_id: comp.id,
    competition_name: comp.name,
    status: comp.status,
    is_finalized: Boolean(comp.is_finalized),
    is_results_published: Boolean(comp.is_results_published),
    total_teams: teams.length,
    total_judges: totalJudgesCount,
    criteria: criteria.map((c) => ({ id: c.id, name: c.name, max_marks: Number(c.max_marks) })),
    max_possible_score_per_judge: maxPossiblePerJudge,
    max_possible_final_score: maxPossiblePerJudge * totalJudgesCount,
    is_provisional: isProvisional,
    pending_evaluations_count: pendingCount,
    total_required_evaluations: totalRequiredEvaluations,
    completion_percentage: completionPct,
    results: rankedResults,
  };
}
