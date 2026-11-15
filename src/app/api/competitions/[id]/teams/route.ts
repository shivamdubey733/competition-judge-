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
    const teams = db.prepare(`
      SELECT * FROM teams WHERE competition_id = ? ORDER BY id ASC
    `).all(competitionId) as any[];

    // Fetch members for each team
    for (const team of teams) {
      team.members = db.prepare(`
        SELECT * FROM team_members WHERE team_id = ? ORDER BY id ASC
      `).all(team.id);
    }

    return NextResponse.json({ teams });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to fetch teams' }, { status: 500 });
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
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const body = await request.json();
    const { name, reg_number, description, contact_email, members = [] } = body;

    if (!name || !reg_number) {
      return NextResponse.json(
        { error: 'Team name and registration number are required' },
        { status: 400 }
      );
    }

    const db = getDatabase();
    const now = new Date().toISOString();

    const result = db.prepare(`
      INSERT INTO teams (competition_id, name, reg_number, description, contact_email, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      competitionId,
      String(name).trim(),
      String(reg_number).trim(),
      description ? String(description).trim() : '',
      contact_email ? String(contact_email).trim() : '',
      now,
      now
    );

    const teamId = Number(result.lastInsertRowid);

    // Insert members if any
    if (Array.isArray(members) && members.length > 0) {
      const insertMember = db.prepare(`
        INSERT INTO team_members (team_id, name, role, email, phone, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const m of members) {
        if (m.name && String(m.name).trim()) {
          insertMember.run(
            teamId,
            String(m.name).trim(),
            m.role ? String(m.role).trim() : 'Member',
            m.email ? String(m.email).trim() : '',
            m.phone ? String(m.phone).trim() : '',
            now
          );
        }
      }
    }

    logActivity(
      user.id,
      user.full_name,
      'TEAM_ADDED',
      `Added team "${name}" (${reg_number}) with ${members.length} member(s)`,
      competitionId
    );

    return NextResponse.json({
      success: true,
      teamId,
      message: 'Team added successfully',
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to add team' }, { status: 500 });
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
    const { team_id, name, reg_number, description, contact_email, members } = body;

    if (!team_id || !name || !reg_number) {
      return NextResponse.json({ error: 'Team ID, name, and registration number are required' }, { status: 400 });
    }

    const db = getDatabase();
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE teams
      SET name = ?, reg_number = ?, description = ?, contact_email = ?, updated_at = ?
      WHERE id = ? AND competition_id = ?
    `).run(
      String(name).trim(),
      String(reg_number).trim(),
      description ? String(description).trim() : '',
      contact_email ? String(contact_email).trim() : '',
      now,
      team_id,
      competitionId
    );

    // Update members if array provided
    if (Array.isArray(members)) {
      db.prepare('DELETE FROM team_members WHERE team_id = ?').run(team_id);
      const insertMember = db.prepare(`
        INSERT INTO team_members (team_id, name, role, email, phone, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const m of members) {
        if (m.name && String(m.name).trim()) {
          insertMember.run(
            team_id,
            String(m.name).trim(),
            m.role ? String(m.role).trim() : 'Member',
            m.email ? String(m.email).trim() : '',
            m.phone ? String(m.phone).trim() : '',
            now
          );
        }
      }
    }

    logActivity(
      user.id,
      user.full_name,
      'TEAM_UPDATED',
      `Updated team "${name}" (${reg_number})`,
      competitionId
    );

    return NextResponse.json({ success: true, message: 'Team updated successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to update team' }, { status: 500 });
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
    const teamId = searchParams.get('team_id');

    if (!teamId) {
      return NextResponse.json({ error: 'Team ID is required' }, { status: 400 });
    }

    const db = getDatabase();
    const team = db.prepare('SELECT name FROM teams WHERE id = ? AND competition_id = ?').get(teamId, competitionId) as { name: string } | undefined;

    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    db.prepare('DELETE FROM teams WHERE id = ? AND competition_id = ?').run(teamId, competitionId);

    logActivity(
      user.id,
      user.full_name,
      'TEAM_DELETED',
      `Deleted team "${team.name}" (ID: ${teamId})`,
      competitionId
    );

    return NextResponse.json({ success: true, message: 'Team deleted successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to delete team' }, { status: 500 });
  }
}
