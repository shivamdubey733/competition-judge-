import { NextResponse } from 'next/server';
import { getDatabase, logActivity } from '@/lib/db';
import { hashPassword } from '@/lib/auth-crypto';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const db = getDatabase();

    const judges = db.prepare(`
      SELECT 
        j.id as judge_id,
        u.id as user_id,
        u.username,
        u.email,
        u.full_name,
        u.is_active,
        j.bio,
        j.organization,
        j.phone,
        j.created_at,
        (SELECT COUNT(*) FROM competition_judges WHERE judge_id = j.id) as assigned_competitions_count,
        (SELECT COUNT(*) FROM evaluations WHERE judge_id = j.id AND status = 'submitted') as completed_evaluations_count
      FROM judges j
      JOIN users u ON j.user_id = u.id
      ORDER BY u.full_name ASC
    `).all();

    return NextResponse.json({ judges });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to fetch judges' }, { status: 500 });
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
      email,
      username,
      password,
      organization = '',
      bio = '',
      phone = '',
    } = body;

    if (!name || !email || !username) {
      return NextResponse.json(
        { error: 'Judge name, email, and unique username are required.' },
        { status: 400 }
      );
    }

    const tempPassword = password && String(password).trim().length >= 4 
      ? String(password).trim() 
      : 'judge' + Math.floor(1000 + Math.random() * 9000);

    const cleanUsername = String(username).trim().toLowerCase();
    const cleanEmail = String(email).trim().toLowerCase();

    const db = getDatabase();

    // Check uniqueness
    const existing = db.prepare('SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?').get(cleanUsername, cleanEmail);
    if (existing) {
      return NextResponse.json(
        { error: 'A user with this username or email address already exists.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const passwordHash = hashPassword(tempPassword);

    const userResult = db.prepare(`
      INSERT INTO users (username, email, password_hash, full_name, role, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'judge', 1, ?, ?)
    `).run(
      cleanUsername,
      cleanEmail,
      passwordHash,
      String(name).trim(),
      now,
      now
    );

    const newUserId = Number(userResult.lastInsertRowid);

    const judgeResult = db.prepare(`
      INSERT INTO judges (user_id, bio, organization, phone, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      newUserId,
      bio ? String(bio).trim() : '',
      organization ? String(organization).trim() : 'Independent Judge',
      phone ? String(phone).trim() : '',
      now,
      now
    );

    const newJudgeId = Number(judgeResult.lastInsertRowid);

    logActivity(
      user.id,
      user.full_name,
      'JUDGE_ACCOUNT_CREATED',
      `Created judge account for "${name}" (Username: ${cleanUsername}, Email: ${cleanEmail})`
    );

    return NextResponse.json({
      success: true,
      judgeId: newJudgeId,
      userId: newUserId,
      username: cleanUsername,
      tempPassword,
      message: `Judge account created successfully with temporary password: ${tempPassword}`,
    });
  } catch (error: any) {
    console.error('Create judge error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to create judge account' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const { judge_id, name, email, organization, bio, phone, is_active, new_password } = body;

    if (!judge_id) {
      return NextResponse.json({ error: 'Judge ID is required' }, { status: 400 });
    }

    const db = getDatabase();
    const judge = db.prepare('SELECT user_id FROM judges WHERE id = ?').get(judge_id) as { user_id: number } | undefined;
    if (!judge) {
      return NextResponse.json({ error: 'Judge record not found' }, { status: 404 });
    }

    const now = new Date().toISOString();

    // Update users table
    if (name || email || is_active !== undefined || new_password) {
      const currentUser = db.prepare('SELECT * FROM users WHERE id = ?').get(judge.user_id) as any;
      const updatedName = name !== undefined ? String(name).trim() : currentUser.full_name;
      const updatedEmail = email !== undefined ? String(email).trim().toLowerCase() : currentUser.email;
      const updatedActive = is_active !== undefined ? (is_active ? 1 : 0) : currentUser.is_active;
      const updatedHash = new_password && String(new_password).trim().length >= 4
        ? hashPassword(String(new_password).trim())
        : currentUser.password_hash;

      db.prepare(`
        UPDATE users
        SET full_name = ?, email = ?, is_active = ?, password_hash = ?, updated_at = ?
        WHERE id = ?
      `).run(updatedName, updatedEmail, updatedActive, updatedHash, now, judge.user_id);
    }

    // Update judges table
    if (organization !== undefined || bio !== undefined || phone !== undefined) {
      const currentJudge = db.prepare('SELECT * FROM judges WHERE id = ?').get(judge_id) as any;
      const updatedOrg = organization !== undefined ? String(organization).trim() : currentJudge.organization;
      const updatedBio = bio !== undefined ? String(bio).trim() : currentJudge.bio;
      const updatedPhone = phone !== undefined ? String(phone).trim() : currentJudge.phone;

      db.prepare(`
        UPDATE judges
        SET organization = ?, bio = ?, phone = ?, updated_at = ?
        WHERE id = ?
      `).run(updatedOrg, updatedBio, updatedPhone, now, judge_id);
    }

    logActivity(
      user.id,
      user.full_name,
      'JUDGE_ACCOUNT_UPDATED',
      `Updated judge profile (ID: ${judge_id})`
    );

    return NextResponse.json({ success: true, message: 'Judge updated successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to update judge' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const judgeId = searchParams.get('judge_id');
    if (!judgeId) {
      return NextResponse.json({ error: 'judge_id parameter is required' }, { status: 400 });
    }

    const db = getDatabase();
    const judge = db.prepare(`
      SELECT j.id, j.user_id, u.full_name, u.username
      FROM judges j
      JOIN users u ON j.user_id = u.id
      WHERE j.id = ?
    `).get(parseInt(judgeId, 10)) as { id: number; user_id: number; full_name: string; username: string } | undefined;

    if (!judge) {
      return NextResponse.json({ error: 'Judge not found' }, { status: 404 });
    }

    // Delete user will cascade to judge and assignments
    db.prepare('DELETE FROM users WHERE id = ?').run(judge.user_id);

    logActivity(
      user.id,
      user.full_name,
      'JUDGE_ACCOUNT_DELETED',
      `Deleted judge account: ${judge.full_name} (@${judge.username})`
    );

    return NextResponse.json({ success: true, message: 'Judge removed successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to delete judge' }, { status: 500 });
  }
}
