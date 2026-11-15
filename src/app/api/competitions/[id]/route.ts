import { NextResponse } from 'next/server';
import { getDatabase, logActivity } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const competitionId = parseInt(params.id, 10);
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const db = getDatabase();

    const comp = db.prepare(`
      SELECT * FROM competitions WHERE id = ?
    `).get(competitionId) as any;

    if (!comp) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    // Teams
    const teams = db.prepare(`
      SELECT t.*, 
        (SELECT COUNT(*) FROM team_members WHERE team_id = t.id) as members_count
      FROM teams t
      WHERE t.competition_id = ?
      ORDER BY t.id ASC
    `).all(competitionId);

    // Criteria
    const criteria = db.prepare(`
      SELECT * FROM judging_criteria 
      WHERE competition_id = ? 
      ORDER BY order_index ASC, id ASC
    `).all(competitionId);

    // Assigned Judges
    const judges = db.prepare(`
      SELECT j.id as judge_id, u.id as user_id, u.full_name, u.username, u.email, 
             j.organization, j.bio, j.phone, cj.assigned_at,
             (SELECT COUNT(*) FROM evaluations WHERE competition_id = ? AND judge_id = j.id AND status = 'submitted') as submitted_evaluations_count
      FROM competition_judges cj
      JOIN judges j ON cj.judge_id = j.id
      JOIN users u ON j.user_id = u.id
      WHERE cj.competition_id = ?
      ORDER BY j.id ASC
    `).all(competitionId, competitionId);

    // Summary calculations
    const totalMaxMarks = criteria.reduce((sum: number, c: any) => sum + Number(c.max_marks), 0);

    return NextResponse.json({
      competition: {
        ...comp,
        is_results_published: Boolean(comp.is_results_published),
        is_finalized: Boolean(comp.is_finalized),
      },
      teams,
      criteria,
      judges,
      totalMaxMarks,
    });
  } catch (error: any) {
    console.error('Competition details error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to fetch competition' }, { status: 500 });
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
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const body = await request.json();
    const db = getDatabase();

    const existing = db.prepare('SELECT * FROM competitions WHERE id = ?').get(competitionId) as any;
    if (!existing) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    const description = body.description !== undefined ? String(body.description).trim() : existing.description;
    const event_date = body.event_date !== undefined ? body.event_date : existing.event_date;
    const venue = body.venue !== undefined ? String(body.venue).trim() : existing.venue;
    const status = body.status !== undefined ? body.status : existing.status;
    const max_teams = body.max_teams !== undefined ? Number(body.max_teams) : existing.max_teams;
    const max_judges = body.max_judges !== undefined ? Number(body.max_judges) : existing.max_judges;
    const is_results_published = body.is_results_published !== undefined ? (body.is_results_published ? 1 : 0) : existing.is_results_published;
    const is_finalized = body.is_finalized !== undefined ? (body.is_finalized ? 1 : 0) : existing.is_finalized;

    const now = new Date().toISOString();

    db.prepare(`
      UPDATE competitions
      SET name = ?, description = ?, event_date = ?, venue = ?, status = ?,
          max_teams = ?, max_judges = ?, is_results_published = ?, is_finalized = ?, updated_at = ?
      WHERE id = ?
    `).run(
      name,
      description,
      event_date,
      venue,
      status,
      max_teams,
      max_judges,
      is_results_published,
      is_finalized,
      now,
      competitionId
    );

    logActivity(
      user.id,
      user.full_name,
      'COMPETITION_UPDATED',
      `Updated settings for "${name}" (Status: ${status}, Published: ${Boolean(is_results_published)}, Finalized: ${Boolean(is_finalized)})`,
      competitionId
    );

    return NextResponse.json({
      success: true,
      message: 'Competition updated successfully',
    });
  } catch (error: any) {
    console.error('Competition update error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to update competition' }, { status: 500 });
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
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const db = getDatabase();
    const existing = db.prepare('SELECT name FROM competitions WHERE id = ?').get(competitionId) as { name: string } | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    db.prepare('DELETE FROM competitions WHERE id = ?').run(competitionId);

    logActivity(
      user.id,
      user.full_name,
      'COMPETITION_DELETED',
      `Deleted competition: "${existing.name}" (ID: ${competitionId})`
    );

    return NextResponse.json({
      success: true,
      message: 'Competition deleted successfully',
    });
  } catch (error: any) {
    console.error('Competition delete error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to delete competition' }, { status: 500 });
  }
}
