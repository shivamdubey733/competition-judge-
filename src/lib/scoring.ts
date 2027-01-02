import {
  COLLECTIONS,
  CompetitionDoc,
  CompetitionJudgeDoc,
  EvaluationDoc,
  EvaluationScoreDoc,
  getCompetitionCreator,
  getDb,
  JudgeDoc,
  JudgingCriterionDoc,
  TeamDoc,
  TeamPenaltyDoc,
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

export interface TeamPenaltySummary {
  id: number;
  category: string;
  marks: number;
  reason: string;
  created_at: string;
}

export interface TeamResult {
  team_id: number;
  team_name: string;
  reg_number: string;
  description: string;
  participation_status: 'active' | 'absent' | 'disqualified';
  status_reason: string;
  judge_scores: JudgeScoreRecord[];
  gross_score: number;
  penalty_marks: number;
  penalties: TeamPenaltySummary[];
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
  event_date?: string;
  venue?: string;
  created_by_name?: string;
  created_by_email?: string;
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
  const [compSnap, criteriaSnap, cjSnap, teamsSnap, evalsSnap, penaltiesSnap] = await Promise.all([
    db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get(),
    db.collection(COLLECTIONS.JUDGING_CRITERIA).where('competition_id', '==', competitionId).get(),
    db.collection(COLLECTIONS.COMPETITION_JUDGES).where('competition_id', '==', competitionId).get(),
    db.collection(COLLECTIONS.TEAMS).where('competition_id', '==', competitionId).get(),
    db.collection(COLLECTIONS.EVALUATIONS).where('competition_id', '==', competitionId).get(),
    db.collection(COLLECTIONS.TEAM_PENALTIES).where('competition_id', '==', competitionId).get(),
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

  const [judgeDocs, scoreSnaps, creator] = await Promise.all([
    judgeRefs.length > 0 ? db.getAll(...judgeRefs) : Promise.resolve([]),
    Promise.all(scorePromises),
    getCompetitionCreator(comp.created_by),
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

  // Group penalties by team_id
  const penaltiesByTeam = new Map<number, TeamPenaltySummary[]>();
  for (const d of penaltiesSnap.docs) {
    const p = d.data() as TeamPenaltyDoc;
    const list = penaltiesByTeam.get(p.team_id) || [];
    list.push({
      id: p.id,
      category: p.category,
      marks: Number(p.marks) || 0,
      reason: p.reason || '',
      created_at: p.created_at,
    });
    penaltiesByTeam.set(p.team_id, list);
  }

  // Only ACTIVE teams count toward required evaluation progress
  const activeTeamsCount = teams.filter(
    (t) => (t.participation_status || 'active') === 'active'
  ).length;
  const totalJudgesCount = assignedJudges.length;
  const totalRequiredEvaluations = activeTeamsCount * totalJudgesCount;
  let totalSubmittedEvaluations = 0;

  const rawActiveResults: Array<Omit<TeamResult, 'rank' | 'is_tied'>> = [];
  const rawInactiveResults: Array<Omit<TeamResult, 'rank' | 'is_tied'>> = [];

  for (const team of teams) {
    const participationStatus: 'active' | 'absent' | 'disqualified' =
      team.participation_status === 'absent' || team.participation_status === 'disqualified'
        ? team.participation_status
        : 'active';
    const statusReason = team.status_reason || '';

    const judgeScores: JudgeScoreRecord[] = [];
    let teamGrossScore = 0;
    let submittedJudgesForTeam = 0;

    for (const judge of assignedJudges) {
      const evaluation = evalMap[`${team.id}:${judge.judge_id}`];
      if (evaluation && evaluation.status === 'submitted') {
        submittedJudgesForTeam += 1;
        if (participationStatus === 'active') {
          totalSubmittedEvaluations += 1;
        }
        teamGrossScore += Number(evaluation.total_score);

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

    const teamPenalties = (penaltiesByTeam.get(team.id) || []).sort((a, b) => b.id - a.id);
    const totalPenalty = Number(
      teamPenalties.reduce((sum, p) => sum + Number(p.marks || 0), 0).toFixed(2)
    );
    const cleanGross = Number(teamGrossScore.toFixed(2));
    const netFinal = Math.max(0, Number((cleanGross - totalPenalty).toFixed(2)));

    const averageScore =
      submittedJudgesForTeam > 0
        ? Number((cleanGross / submittedJudgesForTeam).toFixed(2))
        : 0;
    const isFullyEvaluated =
      participationStatus === 'active' &&
      totalJudgesCount > 0 &&
      submittedJudgesForTeam === totalJudgesCount;

    const record: Omit<TeamResult, 'rank' | 'is_tied'> = {
      team_id: team.id,
      team_name: team.name,
      reg_number: team.reg_number,
      description: team.description || '',
      participation_status: participationStatus,
      status_reason: statusReason,
      judge_scores: judgeScores,
      gross_score: cleanGross,
      penalty_marks: totalPenalty,
      penalties: teamPenalties,
      final_score: netFinal,
      average_score: averageScore,
      evaluated_judges_count: submittedJudgesForTeam,
      total_judges_count: totalJudgesCount,
      is_fully_evaluated: isFullyEvaluated,
    };

    if (participationStatus === 'active') {
      rawActiveResults.push(record);
    } else {
      rawInactiveResults.push(record);
    }
  }

  rawActiveResults.sort((a, b) => {
    if (b.final_score !== a.final_score) return b.final_score - a.final_score;
    if (b.average_score !== a.average_score) return b.average_score - a.average_score;
    return a.team_name.localeCompare(b.team_name);
  });

  rawInactiveResults.sort((a, b) => {
    if (a.participation_status !== b.participation_status) {
      return a.participation_status === 'disqualified' ? -1 : 1;
    }
    return a.team_name.localeCompare(b.team_name);
  });

  const rankedResults: TeamResult[] = [];
  let currentRank = 1;

  for (let i = 0; i < rawActiveResults.length; i++) {
    const current = rawActiveResults[i];
    let isTied = false;

    if (i > 0) {
      const prev = rawActiveResults[i - 1];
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
      i < rawActiveResults.length - 1 &&
      rawActiveResults[i + 1].final_score === current.final_score &&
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

  // Append DQ / Absent teams at bottom with no rank (rank = 0)
  for (const inactive of rawInactiveResults) {
    rankedResults.push({
      ...inactive,
      rank: 0,
      is_tied: false,
    });
  }

  const isProvisional =
    totalRequiredEvaluations > 0 && totalSubmittedEvaluations < totalRequiredEvaluations;
  const pendingCount = Math.max(0, totalRequiredEvaluations - totalSubmittedEvaluations);
  const completionPct =
    totalRequiredEvaluations > 0
      ? Math.round((totalSubmittedEvaluations / totalRequiredEvaluations) * 100)
      : 0;

  return {
    competition_id: comp.id,
    competition_name: comp.name,
    event_date: comp.event_date || '',
    venue: comp.venue || '',
    created_by_name: creator.name,
    created_by_email: creator.email,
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
