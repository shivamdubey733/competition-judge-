import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  CompetitionDoc,
  compJudgeDocId,
  CompetitionJudgeDoc,
  EvaluationDoc,
  getDb,
  JudgeDoc,
  logActivity,
  nextIds,
  UserDoc,
} from '@/lib/db';
import { canManageCompetition, canManageJudge } from '@/lib/auth-guards';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

async function verifyCompOwnership(
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  competitionId: number
) {
  const db = getDb();
  const compSnap = await db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get();
  if (!compSnap.exists) return { ok: false as const, status: 404, error: 'Competition not found' };
  if (!canManageCompetition(user, compSnap.data() as CompetitionDoc)) {
    return {
      ok: false as const,
      status: 403,
      error: 'Forbidden: You can only manage judges in your own competitions.',
    };
  }
  return { ok: true as const };
}

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const competitionId = parseInt(params.id, 10);
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const check = await verifyCompOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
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
      .filter((j) => !assignedIds.has(j.id) && canManageJudge(user, j))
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
    const check = await verifyCompOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }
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
    const uniqueIds = Array.from(new Set(ids));
    const judgeRefs = uniqueIds.map((jid) => db.collection(COLLECTIONS.JUDGES).doc(String(jid)));
    const judgeSnaps = judgeRefs.length > 0 ? await db.getAll(...judgeRefs) : [];

    const validJudges = judgeSnaps
      .filter((s) => s.exists)
      .map((s) => s.data() as JudgeDoc)
      .filter((j) => canManageJudge(user, j));

    if (validJudges.length === 0) {
      return NextResponse.json({ success: true, message: 'No valid judges found to assign' });
    }

    const userRefs = Array.from(new Set(validJudges.map((j) => j.user_id))).map((uid) =>
      db.collection(COLLECTIONS.USERS).doc(String(uid))
    );
    const [userSnaps, logIds] = await Promise.all([
      userRefs.length > 0 ? db.getAll(...userRefs) : Promise.resolve([]),
      nextIds(COLLECTIONS.ACTIVITY_LOGS, validJudges.length),
    ]);

    const userNameById = new Map<number, string>();
    for (const s of userSnaps) {
      if (s.exists) {
        const u = s.data() as UserDoc;
        userNameById.set(u.id, u.full_name);
      }
    }

    const batch = db.batch();
    validJudges.forEach((judge, idx) => {
      const judgeName = userNameById.get(judge.user_id) || `Judge #${judge.id}`;
      batch.set(
        db.collection(COLLECTIONS.COMPETITION_JUDGES).doc(compJudgeDocId(competitionId, judge.id)),
        {
          competition_id: competitionId,
          judge_id: judge.id,
          assigned_at: now,
        }
      );
      addActivityToBatch(
        batch,
        logIds[idx],
        user.id,
        user.full_name,
        'JUDGE_ASSIGNED',
        `Assigned judge "${judgeName}" to competition`,
        competitionId
      );
    });
    await batch.commit();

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
    const check = await verifyCompOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }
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
