import { NextResponse } from 'next/server';
import {
  COLLECTIONS,
  compJudgeDocId,
  CompetitionJudgeDoc,
  EvaluationDoc,
  getDb,
  JudgeDoc,
  logActivity,
  UserDoc,
} from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const competitionId = parseInt(params.id, 10);
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const db = getDb();
    const [cjSnap, judgesSnap, usersSnap, evalsSnap] = await Promise.all([
      db.collection(COLLECTIONS.COMPETITION_JUDGES).where('competition_id', '==', competitionId).get(),
      db.collection(COLLECTIONS.JUDGES).get(),
      db.collection(COLLECTIONS.USERS).get(),
      db.collection(COLLECTIONS.EVALUATIONS).where('competition_id', '==', competitionId).get(),
    ]);

    const userById = new Map<number, UserDoc>();
    for (const d of usersSnap.docs) {
      const u = d.data() as UserDoc;
      userById.set(u.id, u);
    }

    const judgeById = new Map<number, JudgeDoc>();
    for (const d of judgesSnap.docs) {
      const j = d.data() as JudgeDoc;
      judgeById.set(j.id, j);
    }

    const evals = evalsSnap.docs.map((d) => d.data() as EvaluationDoc);
    const assignedIds = new Set<number>();

    const assignedJudges = cjSnap.docs
      .map((d) => d.data() as CompetitionJudgeDoc)
      .map((cj) => {
        assignedIds.add(cj.judge_id);
        const j = judgeById.get(cj.judge_id);
        const u = j ? userById.get(j.user_id) : undefined;
        if (!j || !u) return null;
        return {
          judge_id: j.id,
          user_id: u.id,
          full_name: u.full_name,
          username: u.username,
          email: u.email,
          organization: j.organization,
          bio: j.bio,
          phone: j.phone,
          assigned_at: cj.assigned_at,
          submitted_evals: evals.filter(
            (e) => e.judge_id === j.id && e.status === 'submitted'
          ).length,
          draft_evals: evals.filter((e) => e.judge_id === j.id && e.status === 'draft').length,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.judge_id - b.judge_id);

    const availableJudges = Array.from(judgeById.values())
      .filter((j) => !assignedIds.has(j.id))
      .map((j) => {
        const u = userById.get(j.user_id);
        if (!u || !u.is_active) return null;
        return {
          judge_id: j.id,
          full_name: u.full_name,
          username: u.username,
          email: u.email,
          organization: j.organization,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.full_name.localeCompare(b.full_name));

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
    const ids: number[] = Array.isArray(body.judge_ids)
      ? body.judge_ids.map(Number).filter(Boolean)
      : body.judge_id
      ? [Number(body.judge_id)]
      : [];

    if (ids.length === 0) {
      return NextResponse.json({ error: 'Judge ID is required' }, { status: 400 });
    }

    const db = getDb();
    const now = new Date().toISOString();

    for (const judgeId of ids) {
      const judgeSnap = await db.collection(COLLECTIONS.JUDGES).doc(String(judgeId)).get();
      if (!judgeSnap.exists) continue;
      const judge = judgeSnap.data() as JudgeDoc;
      const uSnap = await db.collection(COLLECTIONS.USERS).doc(String(judge.user_id)).get();
      const judgeName = uSnap.exists ? (uSnap.data() as UserDoc).full_name : `Judge #${judgeId}`;

      await db
        .collection(COLLECTIONS.COMPETITION_JUDGES)
        .doc(compJudgeDocId(competitionId, judgeId))
        .set({
          competition_id: competitionId,
          judge_id: judgeId,
          assigned_at: now,
        });

      await logActivity(
        user.id,
        user.full_name,
        'JUDGE_ASSIGNED',
        `Assigned judge "${judgeName}" to competition`,
        competitionId
      );
    }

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
    const judgeIdStr = searchParams.get('judge_id');

    if (!judgeIdStr) {
      return NextResponse.json({ error: 'Judge ID is required' }, { status: 400 });
    }

    const judgeId = parseInt(judgeIdStr, 10);
    const db = getDb();

    let judgeName = String(judgeId);
    const judgeSnap = await db.collection(COLLECTIONS.JUDGES).doc(String(judgeId)).get();
    if (judgeSnap.exists) {
      const judge = judgeSnap.data() as JudgeDoc;
      const uSnap = await db.collection(COLLECTIONS.USERS).doc(String(judge.user_id)).get();
      if (uSnap.exists) judgeName = (uSnap.data() as UserDoc).full_name;
    }

    await db
      .collection(COLLECTIONS.COMPETITION_JUDGES)
      .doc(compJudgeDocId(competitionId, judgeId))
      .delete();

    await logActivity(
      user.id,
      user.full_name,
      'JUDGE_REMOVED',
      `Unassigned judge "${judgeName}" from competition`,
      competitionId
    );

    return NextResponse.json({ success: true, message: 'Judge unassigned successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to unassign judge' }, { status: 500 });
  }
}
