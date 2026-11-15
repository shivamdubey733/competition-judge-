import { NextResponse } from 'next/server';
import { getDatabase, logActivity } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get('status');

    const db = getDatabase();

    let query = `
      SELECT 
        c.id, c.name, c.description, c.event_date, c.venue, c.status, 
        c.max_teams, c.max_judges, c.is_results_published, c.is_finalized,
        c.created_at, c.updated_at,
        (SELECT COUNT(*) FROM teams WHERE competition_id = c.id) as team_count,
        (SELECT COUNT(*) FROM competition_judges WHERE competition_id = c.id) as judge_count,
        (SELECT COUNT(*) FROM judging_criteria WHERE competition_id = c.id) as criteria_count,
        (SELECT COALESCE(SUM(max_marks), 0) FROM judging_criteria WHERE competition_id = c.id) as total_max_marks,
        (SELECT COUNT(*) FROM evaluations WHERE competition_id = c.id AND status = 'submitted') as submitted_evaluations
      FROM competitions c
    `;

    const params: any[] = [];
    if (statusFilter && ['Upcoming', 'Active', 'Completed'].includes(statusFilter)) {
      query += ` WHERE c.status = ?`;
      params.push(statusFilter);
    }

    query += ` ORDER BY 
      CASE c.status 
        WHEN 'Active' THEN 1 
        WHEN 'Upcoming' THEN 2 
        WHEN 'Completed' THEN 3 
      END, 
      c.id DESC`;

    const competitions = db.prepare(query).all(...params);

    return NextResponse.json({ competitions });
  } catch (error: any) {
    console.error('Competitions GET error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to fetch competitions' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const {
      name,
      description,
      event_date,
      venue,
      status = 'Upcoming',
      max_teams = 10,
      max_judges = 5,
      init_default_criteria = true,
    } = body;

    if (!name || !event_date || !venue) {
      return NextResponse.json(
        { error: 'Competition name, event date, and venue are required.' },
        { status: 400 }
      );
    }

    const validStatus = ['Upcoming', 'Active', 'Completed'].includes(status) ? status : 'Upcoming';
    const now = new Date().toISOString();
    const db = getDatabase();

    const insertResult = db
      .prepare(`
        INSERT INTO competitions (name, description, event_date, venue, status, max_teams, max_judges, is_results_published, is_finalized, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
      `)
      .run(
        String(name).trim(),
        description ? String(description).trim() : '',
        event_date,
        String(venue).trim(),
        validStatus,
        Number(max_teams) || 10,
        Number(max_judges) || 5,
        now,
        now
      );

    const newCompId = Number(insertResult.lastInsertRowid);

    // Optionally add standard default criteria if requested
    if (init_default_criteria) {
      const defaultCriteria = [
        { name: 'Innovation & Originality', desc: 'Novelty of idea and creative thinking', max: 20, order: 1 },
        { name: 'Technical Implementation', desc: 'Architecture, engineering quality and robustness', max: 20, order: 2 },
        { name: 'Presentation & Pitch', desc: 'Clarity, slide deck and demo delivery', max: 15, order: 3 },
        { name: 'Problem Solving Impact', desc: 'Real-world utility and practical significance', max: 15, order: 4 },
        { name: 'Practical Applicability', desc: 'Feasibility to scale and cost viability', max: 15, order: 5 },
        { name: 'Teamwork & Execution', desc: 'Team collaboration and stage presence', max: 15, order: 6 },
      ];

      const insertCrit = db.prepare(`
        INSERT INTO judging_criteria (competition_id, name, description, max_marks, order_index, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const crit of defaultCriteria) {
        insertCrit.run(newCompId, crit.name, crit.desc, crit.max, crit.order, now);
      }
    }

    logActivity(
      user.id,
      user.full_name,
      'COMPETITION_CREATED',
      `Created competition: "${name}" (${validStatus})`,
      newCompId
    );

    return NextResponse.json({
      success: true,
      competitionId: newCompId,
      message: 'Competition created successfully',
    });
  } catch (error: any) {
    console.error('Competitions POST error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to create competition' }, { status: 500 });
  }
}
