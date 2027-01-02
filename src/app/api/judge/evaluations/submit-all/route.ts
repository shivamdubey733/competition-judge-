import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  compJudgeDocId,
  CompetitionDoc,
  EvaluationDoc,
  getDb,
  nextId,
  TeamDoc,
} from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'judge' || !user.judge_id) {
      return NextResponse.json({ error: 'Unauthorized: Judge access required' }, { status: 403 });
    }

    const body = await request.json();
    const competitionId = Number(body.competition_id);
    if (!competitionId || isNaN(competitionId)) {
      return NextResponse.json({ error: 'Valid competition_id is required' }, { status: 400 });
    }

    const db = getDb();
    const [assignmentSnap, compSnap, teamsSnap, evalsSnap] = await Promise.all([
      db
        .collection(COLLECTIONS.COMPETITION_JUDGES)
        .doc(compJudgeDocId(competitionId, user.judge_id))
        .get(),
      db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get(),
      db.collection(COLLECTIONS.TEAMS).where('competition_id', '==', competitionId).get(),
      db
        .collection(COLLECTIONS.EVALUATIONS)
        .where('competition_id', '==', competitionId)
        .where('judge_id', '==', user.judge_id)
        .get(),
    ]);

    if (!assignmentSnap.exists) {
      return NextResponse.json(
        { error: 'You are not assigned to evaluate this competition.' },
        { status: 403 }
      );
    }

    if (!compSnap.exists) {
      return NextResponse.json({ error: 'Competition not found.' }, { status: 404 });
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

    const activeTeamIds = new Set(
      teamsSnap.docs
        .map((d) => d.data() as TeamDoc)
        .filter((t) => (t.participation_status || 'active') === 'active')
        .map((t) => t.id)
    );

    const draftDocs = evalsSnap.docs.filter((d) => {
      const ev = d.data() as EvaluationDoc;
      return ev.status === 'draft' && activeTeamIds.has(ev.team_id);
    });

    if (draftDocs.length === 0) {
      return NextResponse.json(
        { error: 'No saved draft evaluations found to submit. Save drafts first.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const logId = await nextId(COLLECTIONS.ACTIVITY_LOGS);
    const batch = db.batch();

    for (const d of draftDocs) {
      batch.update(d.ref, {
        status: 'submitted',
        submitted_at: now,
        updated_at: now,
      });
    }

    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'EVALUATIONS_BULK_SUBMITTED',
      `Judge permanently submitted ${draftDocs.length} draft evaluation(s) for competition "${competition.name}"`,
      competitionId
    );

    await batch.commit();

    return NextResponse.json({
      success: true,
      submittedCount: draftDocs.length,
      message: `Successfully submitted ${draftDocs.length} evaluation(s) permanently!`,
    });
  } catch (error: any) {
    console.error('Submit all evaluations error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to submit draft evaluations' },
      { status: 500 }
    );
  }
}
