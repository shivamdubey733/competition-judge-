import {
  COLLECTIONS,
  CompetitionDoc,
  CompetitionJudgeDoc,
  EvaluationDoc,
  EvaluationScoreDoc,
  getDb,
  JudgeDoc,
  JudgingCriterionDoc,
  TeamDoc,
  UserDoc,
} from './db';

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

export async function calculateCompetitionResults(
  competitionId: number
): Promise<CompetitionResultsSummary> {
  const db = getDb();

  // Fetch core competition docs in parallel
  const [compSnap, criteriaSnap, cjSnap, teamsSnap, evalsSnap] = await Promise.all([
    db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get(),
    db.collection(COLLECTIONS.JUDGING_CRITERIA).where('competition_id', '==', competitionId).get(),
    db.collection(COLLECTIONS.COMPETITION_JUDGES).where('competition_id', '==', competitionId).get(),
    db.collection(COLLECTIONS.TEAMS).where('competition_id', '==', competitionId).get(),
    db.collection(COLLECTIONS.EVALUATIONS).where('competition_id', '==', competitionId).get(),
  ]);

  if (!compSnap.exists) {
    throw new Error('Competition not found');
  }

  const comp = compSnap.data() as CompetitionDoc;
  const cjList = cjSnap.docs.map((d) => d.data() as CompetitionJudgeDoc);
  const evaluations = evalsSnap.docs.map((d) => d.data() as EvaluationDoc);
  const evalIds = Array.from(new Set(evaluations.map((e) => e.id)));

  // Fetch only assigned judge docs + chunked evaluation scores in parallel
  const assignedJudgeIds = Array.from(new Set(cjList.map((cj) => cj.judge_id)));
  const judgeRefs = assignedJudgeIds.map((jid) =>
    db.collection(COLLECTIONS.JUDGES).doc(String(jid))
  );
  const scorePromises: Promise<FirebaseFirestore.QuerySnapshot>[] = [];
  for (let i = 0; i < evalIds.length; i += 30) {
    const chunk = evalIds.slice(i, i + 30);
    scorePromises.push(
      db.collection(COLLECTIONS.EVALUATION_SCORES).where('evaluation_id', 'in', chunk).get()
    );
  }

  const [judgeDocs, scoreSnaps] = await Promise.all([
    judgeRefs.length > 0 ? db.getAll(...judgeRefs) : Promise.resolve([]),
    Promise.all(scorePromises),
  ]);

  const judgeById = new Map<number, JudgeDoc>();
  const userIds = new Set<number>();
  for (const d of judgeDocs) {
    if (!d.exists) continue;
    const j = d.data() as JudgeDoc;
    judgeById.set(j.id, j);
    userIds.add(j.user_id);
  }

  const userRefs = Array.from(userIds).map((uid) =>
    db.collection(COLLECTIONS.USERS).doc(String(uid))
  );
  const userDocs = userRefs.length > 0 ? await db.getAll(...userRefs) : [];

  const userById = new Map<number, UserDoc>();
  for (const d of userDocs) {
    if (!d.exists) continue;
    const u = d.data() as UserDoc;
    userById.set(u.id, u);
  }

  const criteria = criteriaSnap.docs
    .map((d) => d.data() as JudgingCriterionDoc)
    .sort((a, b) => a.order_index - b.order_index || a.id - b.id);

  const maxPossiblePerJudge = criteria.reduce((sum, c) => sum + Number(c.max_marks), 0);

  const assignedJudges = cjList
    .map((cj) => {
      const judge = judgeById.get(cj.judge_id);
      const user = judge ? userById.get(judge.user_id) : undefined;
      if (!judge || !user) return null;
      return {
        judge_id: judge.id,
        judge_name: user.full_name,
        organization: judge.organization || 'Independent Evaluator',
      };
    })
    .filter((j): j is { judge_id: number; judge_name: string; organization: string } => j !== null)
    .sort((a, b) => a.judge_id - b.judge_id);

  const teams = teamsSnap.docs
    .map((d) => d.data() as TeamDoc)
    .sort((a, b) => a.id - b.id);

  const scoresByEval: Record<number, Record<number, number>> = {};
  for (const scSnap of scoreSnaps) {
    for (const d of scSnap.docs) {
      const s = d.data() as EvaluationScoreDoc;
      if (!scoresByEval[s.evaluation_id]) {
        scoresByEval[s.evaluation_id] = {};
      }
      scoresByEval[s.evaluation_id][s.criterion_id] = Number(s.score);
    }
  }

  // Map evaluations by `${team_id}:${judge_id}`
  const evalMap: Record<string, EvaluationDoc> = {};
  for (const e of evaluations) {
    evalMap[`${e.team_id}:${e.judge_id}`] = e;
  }

  const totalJudgesCount = assignedJudges.length;
  const totalRequiredEvaluations = teams.length * totalJudgesCount;
  let totalSubmittedEvaluations = 0;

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
          organization: judge.organization,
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
          organization: judge.organization,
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
          organization: judge.organization,
          status: 'pending',
          total_score: 0,
          feedback: '',
          submitted_at: null,
          criterion_scores: {},
        });
      }
    }

    const averageScore =
      submittedJudgesForTeam > 0
        ? Number((teamTotalScore / submittedJudgesForTeam).toFixed(2))
        : 0;
    const isFullyEvaluated =
      totalJudgesCount > 0 && submittedJudgesForTeam === totalJudgesCount;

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

  rawResults.sort((a, b) => {
    if (b.final_score !== a.final_score) return b.final_score - a.final_score;
    if (b.average_score !== a.average_score) return b.average_score - a.average_score;
    return a.team_name.localeCompare(b.team_name);
  });

  const rankedResults: TeamResult[] = [];
  let currentRank = 1;

  for (let i = 0; i < rawResults.length; i++) {
    const current = rawResults[i];
    let isTied = false;

    if (i > 0) {
      const prev = rawResults[i - 1];
      if (prev.final_score === current.final_score && current.final_score > 0) {
        currentRank = rankedResults[i - 1].rank;
        isTied = true;
        rankedResults[i - 1].is_tied = true;
      } else {
        currentRank = i + 1;
      }
    } else {
      currentRank = 1;
    }

    if (
      i < rawResults.length - 1 &&
      rawResults[i + 1].final_score === current.final_score &&
      current.final_score > 0
    ) {
      isTied = true;
    }

    rankedResults.push({
      ...current,
      rank: currentRank,
      is_tied: isTied,
    });
  }

  const isProvisional =
    totalRequiredEvaluations > 0 && totalSubmittedEvaluations < totalRequiredEvaluations;
  const pendingCount = totalRequiredEvaluations - totalSubmittedEvaluations;
  const completionPct =
    totalRequiredEvaluations > 0
      ? Math.round((totalSubmittedEvaluations / totalRequiredEvaluations) * 100)
      : 0;

  return {
    competition_id: comp.id,
    competition_name: comp.name,
    status: comp.status,
    is_finalized: Boolean(comp.is_finalized),
    is_results_published: Boolean(comp.is_results_published),
    total_teams: teams.length,
    total_judges: totalJudgesCount,
    criteria: criteria.map((c) => ({
      id: c.id,
      name: c.name,
      max_marks: Number(c.max_marks),
    })),
    max_possible_score_per_judge: maxPossiblePerJudge,
    max_possible_final_score: maxPossiblePerJudge * totalJudgesCount,
    is_provisional: isProvisional,
    pending_evaluations_count: pendingCount,
    total_required_evaluations: totalRequiredEvaluations,
    completion_percentage: completionPct,
    results: rankedResults,
  };
}
