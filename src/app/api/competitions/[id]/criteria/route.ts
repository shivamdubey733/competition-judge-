import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  CompetitionDoc,
  deleteWhere,
  getDb,
  JudgingCriterionDoc,
  logActivity,
  nextId,
} from '@/lib/db';
import { canManageCompetition } from '@/lib/auth-guards';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

async function verifyCriteriaOwnership(user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>, competitionId: number) {
  const db = getDb();
  const compSnap = await db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get();
  if (!compSnap.exists) return { ok: false as const, status: 404, error: 'Competition not found' };
  if (!canManageCompetition(user, compSnap.data() as CompetitionDoc)) {
    return {
      ok: false as const,
      status: 403,
      error: 'Forbidden: You can only manage criteria in your own competitions.',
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
    const check = await verifyCriteriaOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }
    const db = getDb();

    const snap = await db
      .collection(COLLECTIONS.JUDGING_CRITERIA)
      .where('competition_id', '==', competitionId)
      .get();

    const criteria = snap.docs
      .map((d) => d.data() as JudgingCriterionDoc)
      .sort((a, b) => a.order_index - b.order_index || a.id - b.id);

    const totalMaxMarks = criteria.reduce((sum, c) => sum + Number(c.max_marks), 0);

    return NextResponse.json({ criteria, totalMaxMarks });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to fetch criteria' }, { status: 500 });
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
    const check = await verifyCriteriaOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }
    const body = await request.json();
    const { name, description, max_marks, order_index = 0 } = body;

    if (!name || max_marks === undefined || Number(max_marks) <= 0) {
      return NextResponse.json(
        { error: 'Criterion name and a positive maximum marks value are required' },
        { status: 400 }
      );
    }

    const db = getDb();
    const [critId, logId] = await Promise.all([
      nextId(COLLECTIONS.JUDGING_CRITERIA),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
    ]);
    const now = new Date().toISOString();

    const doc: JudgingCriterionDoc = {
      id: critId,
      competition_id: competitionId,
      name: String(name).trim(),
      description: description ? String(description).trim() : '',
      max_marks: Number(max_marks),
      order_index: Number(order_index) || 0,
      created_at: now,
    };

    const batch = db.batch();
    batch.set(db.collection(COLLECTIONS.JUDGING_CRITERIA).doc(String(critId)), doc);
    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'CRITERION_ADDED',
      `Added judging criterion "${name}" (Max: ${max_marks} marks)`,
      competitionId
    );
    await batch.commit();

    return NextResponse.json({
      success: true,
      criterionId: critId,
      message: 'Criterion added successfully',
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to add criterion' }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const competitionId = parseInt(params.id, 10);
    const check = await verifyCriteriaOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }
    const body = await request.json();
    const { criterion_id, name, description, max_marks, order_index } = body;

    if (!criterion_id || !name || max_marks === undefined || Number(max_marks) <= 0) {
      return NextResponse.json(
        { error: 'Valid criterion ID, name, and maximum marks are required' },
        { status: 400 }
      );
    }

    const db = getDb();
    const ref = db.collection(COLLECTIONS.JUDGING_CRITERIA).doc(String(criterion_id));
    const snap = await ref.get();
    if (!snap.exists || (snap.data() as JudgingCriterionDoc).competition_id !== competitionId) {
      return NextResponse.json({ error: 'Criterion not found' }, { status: 404 });
    }

    await ref.update({
      name: String(name).trim(),
      description: description ? String(description).trim() : '',
      max_marks: Number(max_marks),
      order_index: Number(order_index) || 0,
    });

    await logActivity(
      user.id,
      user.full_name,
      'CRITERION_UPDATED',
      `Updated criterion "${name}" (Max: ${max_marks} marks)`,
      competitionId
    );

    return NextResponse.json({ success: true, message: 'Criterion updated successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to update criterion' }, { status: 500 });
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
    const check = await verifyCriteriaOwnership(user, competitionId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }
    const { searchParams } = new URL(request.url);
    const criterionIdStr = searchParams.get('criterion_id');

    if (!criterionIdStr) {
      return NextResponse.json({ error: 'Criterion ID is required' }, { status: 400 });
    }

    const criterionId = parseInt(criterionIdStr, 10);
    const db = getDb();
    const ref = db.collection(COLLECTIONS.JUDGING_CRITERIA).doc(String(criterionId));
    const snap = await ref.get();
    const crit = snap.exists ? (snap.data() as JudgingCriterionDoc) : null;

    if (crit && crit.competition_id === competitionId) {
      await Promise.all([
        deleteWhere(COLLECTIONS.EVALUATION_SCORES, 'criterion_id', criterionId),
        ref.delete(),
      ]);
    }

    await logActivity(
      user.id,
      user.full_name,
      'CRITERION_DELETED',
      `Deleted criterion "${crit ? crit.name : criterionId}"`,
      competitionId
    );

    return NextResponse.json({ success: true, message: 'Criterion deleted successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to delete criterion' }, { status: 500 });
  }
}
