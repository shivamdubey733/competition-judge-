import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  compJudgeDocId,
  CompetitionDoc,
  evalScoreDocId,
  evaluationDocId,
  EvaluationDoc,
  EvaluationScoreDoc,
  getDb,
  JudgingCriterionDoc,
  nextId,
  TeamDoc,
} from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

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
    const db = getDb();

    // Verify judge is assigned to this competition
    const assignmentSnap = await db
      .collection(COLLECTIONS.COMPETITION_JUDGES)
      .doc(compJudgeDocId(competitionId, user.judge_id))
      .get();

    if (!assignmentSnap.exists) {
      return NextResponse.json(
        { error: 'Access denied: You are not assigned to evaluate this competition' },
        { status: 403 }
      );
    }

    const [compSnap, criteriaSnap, teamsSnap, evalsSnap] = await Promise.all([
      db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get(),
      db.collection(COLLECTIONS.JUDGING_CRITERIA).where('competition_id', '==', competitionId).get(),
      db.collection(COLLECTIONS.TEAMS).where('competition_id', '==', competitionId).get(),
      db
        .collection(COLLECTIONS.EVALUATIONS)
        .where('competition_id', '==', competitionId)
        .where('judge_id', '==', user.judge_id)
        .get(),
    ]);

    const competition = compSnap.exists ? (compSnap.data() as CompetitionDoc) : null;

    const criteria = criteriaSnap.docs
      .map((d) => d.data() as JudgingCriterionDoc)
      .sort((a, b) => a.order_index - b.order_index || a.id - b.id);

    const teams = teamsSnap.docs
      .map((d) => d.data() as TeamDoc)
      .sort((a, b) => a.id - b.id);

    // Fetch ONLY this judge's evaluations (blind judging)
    const judgeEvaluations = evalsSnap.docs.map((d) => d.data() as EvaluationDoc);
    const evalIds = judgeEvaluations.map((e) => e.id);

    // Fetch evaluation scores in parallel (chunked for Firestore 'in' query limit of 30)
    const scoresByEval: Record<number, Record<number, number>> = {};
    const scorePromises: Promise<FirebaseFirestore.QuerySnapshot>[] = [];
    for (let i = 0; i < evalIds.length; i += 30) {
      const chunk = evalIds.slice(i, i + 30);
      scorePromises.push(
        db.collection(COLLECTIONS.EVALUATION_SCORES).where('evaluation_id', 'in', chunk).get()
      );
    }
    const scoreSnaps = await Promise.all(scorePromises);
    for (const scSnap of scoreSnaps) {
      for (const d of scSnap.docs) {
        const s = d.data() as EvaluationScoreDoc;
        if (!scoresByEval[s.evaluation_id]) scoresByEval[s.evaluation_id] = {};
        scoresByEval[s.evaluation_id][s.criterion_id] = Number(s.score);
      }
    }

    const evalMap: Record<number, any> = {};
    for (const ev of judgeEvaluations) {
      evalMap[ev.team_id] = {
        ...ev,
        scores: scoresByEval[ev.id] || {},
      };
    }

    const teamsWithEvaluations = teams.map((team) => ({
      ...team,
      participation_status: team.participation_status || 'active',
      status_reason: team.status_reason || '',
      evaluation: evalMap[team.id] || {
        id: null,
        status: 'pending',
        feedback: '',
        total_score: 0,
        scores: {},
        submitted_at: null,
      },
    }));

    const activeTeams = teamsWithEvaluations.filter((t) => t.participation_status === 'active');
    const evaluatedCount = activeTeams.filter((t) => t.evaluation?.status === 'submitted').length;
    const totalTeams = activeTeams.length;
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
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch evaluations' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'judge' || !user.judge_id) {
      return NextResponse.json({ error: 'Unauthorized: Judge access required' }, { status: 403 });
    }

    const body = await request.json();
    const competitionId = Number(body.competition_id);
    const teamId = Number(body.team_id);
    const { scores, feedback = '', action } = body;

    if (!competitionId || !teamId || !action) {
      return NextResponse.json(
        { error: 'competition_id, team_id, and action are required' },
        { status: 400 }
      );
    }

    const db = getDb();

    const evalRef = db
      .collection(COLLECTIONS.EVALUATIONS)
      .doc(evaluationDocId(competitionId, teamId, user.judge_id));

    // Fetch all validation records in parallel
    const [assignmentSnap, compSnap, existingSnap, criteriaSnap, teamSnap] = await Promise.all([
      db.collection(COLLECTIONS.COMPETITION_JUDGES).doc(compJudgeDocId(competitionId, user.judge_id)).get(),
      db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get(),
      evalRef.get(),
      db.collection(COLLECTIONS.JUDGING_CRITERIA).where('competition_id', '==', competitionId).get(),
      db.collection(COLLECTIONS.TEAMS).doc(String(teamId)).get(),
    ]);

    if (!assignmentSnap.exists) {
      return NextResponse.json(
        { error: 'You are not assigned to evaluate this competition' },
        { status: 403 }
      );
    }

    if (!compSnap.exists) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }
    const competition = compSnap.data() as CompetitionDoc;

    if (competition.status !== 'Active') {
      return NextResponse.json(
        {
          error:
            competition.status === 'Upcoming'
              ? 'Judging is not open yet. Wait until the administrator sets this competition status to Active.'
              : 'This competition is marked Completed. Scoring is now closed.',
        },
        { status: 403 }
      );
    }

    if (competition.is_finalized) {
      return NextResponse.json(
        { error: 'This competition has been finalized by the administrator. Scores are locked.' },
        { status: 403 }
      );
    }

    if (teamSnap.exists) {
      const teamData = teamSnap.data() as TeamDoc;
      if (teamData.participation_status === 'absent') {
        return NextResponse.json(
          { error: 'This team is marked Absent / No-Show and does not require evaluation.' },
          { status: 403 }
        );
      }
      if (teamData.participation_status === 'disqualified') {
        return NextResponse.json(
          { error: 'This team has been disqualified and is locked from scoring.' },
          { status: 403 }
        );
      }
    }

    const existingEval = existingSnap.exists ? (existingSnap.data() as EvaluationDoc) : null;

    if (existingEval && existingEval.status === 'submitted') {
      return NextResponse.json(
        {
          error:
            'This evaluation has already been officially submitted. Contact the administrator to reopen it if changes are needed.',
        },
        { status: 403 }
      );
    }

    const criteria = criteriaSnap.docs.map((d) => d.data() as JudgingCriterionDoc);

    let calculatedTotal = 0;
    const cleanScores: Array<{ criterion_id: number; score: number }> = [];

    for (const crit of criteria) {
      const rawVal = scores ? scores[crit.id] : 0;
      const numVal = Number(rawVal);

      if (isNaN(numVal) || numVal < 0) {
        return NextResponse.json(
          { error: `Invalid mark for "${crit.name}". Marks must be a positive number.` },
          { status: 400 }
        );
      }

      if (numVal > Number(crit.max_marks)) {
        return NextResponse.json(
          {
            error: `Marks for "${crit.name}" cannot exceed the maximum allowed (${crit.max_marks} marks).`,
          },
          { status: 400 }
        );
      }

      calculatedTotal += numVal;
      cleanScores.push({ criterion_id: crit.id, score: numVal });
    }

    const newStatus: 'draft' | 'submitted' = action === 'submit' ? 'submitted' : 'draft';
    const now = new Date().toISOString();
    const submittedAt = action === 'submit' ? now : existingEval?.submitted_at || null;
    const [evaluationId, logId] = await Promise.all([
      existingEval ? Promise.resolve(existingEval.id) : nextId(COLLECTIONS.EVALUATIONS),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
    ]);

    const evalDoc: EvaluationDoc = {
      id: evaluationId,
      competition_id: competitionId,
      team_id: teamId,
      judge_id: user.judge_id,
      status: newStatus,
      feedback: feedback ? String(feedback).trim() : '',
      total_score: Number(calculatedTotal.toFixed(2)),
      submitted_at: submittedAt,
      updated_at: now,
    };

    const teamName = teamSnap.exists ? (teamSnap.data() as TeamDoc).name : `Team #${teamId}`;

    const batch = db.batch();
    batch.set(evalRef, evalDoc);
    for (const sc of cleanScores) {
      const scoreRef = db
        .collection(COLLECTIONS.EVALUATION_SCORES)
        .doc(evalScoreDocId(evaluationId, sc.criterion_id));
      batch.set(scoreRef, {
        evaluation_id: evaluationId,
        criterion_id: sc.criterion_id,
        score: sc.score,
      });
    }
    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      action === 'submit' ? 'EVALUATION_SUBMITTED' : 'EVALUATION_DRAFT_SAVED',
      `${action === 'submit' ? 'Submitted final evaluation' : 'Saved draft evaluation'} for team "${teamName}" with total score ${calculatedTotal}`,
      competitionId
    );
    await batch.commit();

    return NextResponse.json({
      success: true,
      evaluationId,
      status: newStatus,
      total_score: Number(calculatedTotal.toFixed(2)),
      message:
        action === 'submit'
          ? `Evaluation successfully submitted! Total score: ${calculatedTotal}`
          : `Draft evaluation saved. Total score: ${calculatedTotal}`,
    });
  } catch (error: any) {
    console.error('Judge evaluations POST error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to save evaluation' },
      { status: 500 }
    );
  }
}
