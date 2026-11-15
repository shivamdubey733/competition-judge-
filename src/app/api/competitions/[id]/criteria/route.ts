import { NextResponse } from 'next/server';
import { getDatabase, logActivity } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const competitionId = parseInt(params.id, 10);
    const db = getDatabase();

    const criteria = db.prepare(`
      SELECT * FROM judging_criteria 
      WHERE competition_id = ? 
      ORDER BY order_index ASC, id ASC
    `).all(competitionId);

    const totalMaxMarks = criteria.reduce((sum: number, c: any) => sum + Number(c.max_marks), 0);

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
    const body = await request.json();
    const { name, description, max_marks, order_index = 0 } = body;

    if (!name || max_marks === undefined || Number(max_marks) <= 0) {
      return NextResponse.json(
        { error: 'Criterion name and a positive maximum marks value are required' },
        { status: 400 }
      );
    }

    const db = getDatabase();
    const now = new Date().toISOString();

    const result = db.prepare(`
      INSERT INTO judging_criteria (competition_id, name, description, max_marks, order_index, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      competitionId,
      String(name).trim(),
      description ? String(description).trim() : '',
      Number(max_marks),
      Number(order_index) || 0,
      now
    );

    logActivity(
      user.id,
      user.full_name,
      'CRITERION_ADDED',
      `Added judging criterion "${name}" (Max: ${max_marks} marks)`,
      competitionId
    );

    return NextResponse.json({
      success: true,
      criterionId: Number(result.lastInsertRowid),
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
    const body = await request.json();
    const { criterion_id, name, description, max_marks, order_index } = body;

    if (!criterion_id || !name || max_marks === undefined || Number(max_marks) <= 0) {
      return NextResponse.json({ error: 'Valid criterion ID, name, and maximum marks are required' }, { status: 400 });
    }

    const db = getDatabase();

    db.prepare(`
      UPDATE judging_criteria
      SET name = ?, description = ?, max_marks = ?, order_index = ?
      WHERE id = ? AND competition_id = ?
    `).run(
      String(name).trim(),
      description ? String(description).trim() : '',
      Number(max_marks),
      Number(order_index) || 0,
      criterion_id,
      competitionId
    );

    logActivity(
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
    const { searchParams } = new URL(request.url);
    const criterionId = searchParams.get('criterion_id');

    if (!criterionId) {
      return NextResponse.json({ error: 'Criterion ID is required' }, { status: 400 });
    }

    const db = getDatabase();
    const crit = db.prepare('SELECT name FROM judging_criteria WHERE id = ? AND competition_id = ?').get(criterionId, competitionId) as { name: string } | undefined;

    db.prepare('DELETE FROM judging_criteria WHERE id = ? AND competition_id = ?').run(criterionId, competitionId);

    logActivity(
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
