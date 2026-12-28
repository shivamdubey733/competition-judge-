import { NextResponse } from 'next/server';
import {
  COLLECTIONS,
  CompetitionDoc,
  evaluationDocId,
  EvaluationDoc,
  getDb,
  JudgeDoc,
  logActivity,
  TeamDoc,
  UserDoc,
} from '@/lib/db';
import { canManageCompetition } from '@/lib/auth-guards';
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
    const { evaluation_id, judge_id, team_id, reason } = body;

    const db = getDb();
    const compSnap = await db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get();
    if (!compSnap.exists) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }
    if (!canManageCompetition(user, compSnap.data() as CompetitionDoc)) {
      return NextResponse.json(
        { error: 'Forbidden: You can only manage your own competitions.' },
        { status: 403 }
      );
    }

    let evalRef = null;
    let targetEval: EvaluationDoc | null = null;

    if (judge_id && team_id) {
      evalRef = db
        .collection(COLLECTIONS.EVALUATIONS)
        .doc(evaluationDocId(competitionId, Number(team_id), Number(judge_id)));
      const snap = await evalRef.get();
      if (snap.exists) targetEval = snap.data() as EvaluationDoc;
    } else if (evaluation_id) {
      const snap = await db
        .collection(COLLECTIONS.EVALUATIONS)
        .where('id', '==', Number(evaluation_id))
        .where('competition_id', '==', competitionId)
        .limit(1)
        .get();
      if (!snap.empty) {
        evalRef = snap.docs[0].ref;
        targetEval = snap.docs[0].data() as EvaluationDoc;
      }
    }

    if (!evalRef || !targetEval) {
      return NextResponse.json({ error: 'Evaluation not found' }, { status: 404 });
    }

    const [, teamSnap, judgeSnap] = await Promise.all([
      evalRef.update({
        status: 'draft',
        updated_at: new Date().toISOString(),
      }),
      db.collection(COLLECTIONS.TEAMS).doc(String(targetEval.team_id)).get(),
      db.collection(COLLECTIONS.JUDGES).doc(String(targetEval.judge_id)).get(),
    ]);

    const teamName = teamSnap.exists ? (teamSnap.data() as TeamDoc).name : `Team #${targetEval.team_id}`;
    let judgeName = `Judge #${targetEval.judge_id}`;
    if (judgeSnap.exists) {
      const uSnap = await db
        .collection(COLLECTIONS.USERS)
        .doc(String((judgeSnap.data() as JudgeDoc).user_id))
        .get();
      if (uSnap.exists) judgeName = (uSnap.data() as UserDoc).full_name;
    }

    const reasonText = reason && String(reason).trim() ? ` (Reason: ${String(reason).trim()})` : '';
    await logActivity(
      user.id,
      user.full_name,
      'EVALUATION_REOPENED',
      `Admin reopened evaluation for judge "${judgeName}" on team "${teamName}" to allow revisions${reasonText}`,
      competitionId
    );

    return NextResponse.json({
      success: true,
      message: 'Evaluation has been successfully reopened for editing.',
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to reopen evaluation' },
      { status: 500 }
    );
  }
}
