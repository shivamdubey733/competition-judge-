import { NextResponse } from 'next/server';
import { getDatabase, logActivity } from '@/lib/db';
import { verifyPassword } from '@/lib/auth-crypto';
import { setSessionCookie } from '@/lib/session';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identifier = body.identifier || body.username || body.email;
    const password = body.password;

    if (!identifier || !password) {
      return NextResponse.json(
        { error: 'Username or email and password are required' },
        { status: 400 }
      );
    }

    const db = getDatabase();
    const cleanIdent = String(identifier).trim().toLowerCase();

    // Query user by username or email
    const user = db
      .prepare(`
        SELECT id, username, email, password_hash, full_name, role, is_active 
        FROM users 
        WHERE LOWER(username) = ? OR LOWER(email) = ?
      `)
      .get(cleanIdent, cleanIdent) as {
        id: number;
        username: string;
        email: string;
        password_hash: string;
        full_name: string;
        role: 'admin' | 'judge';
        is_active: number;
      } | undefined;

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid username/email or password' },
        { status: 401 }
      );
    }

    if (!user.is_active) {
      return NextResponse.json(
        { error: 'This account has been deactivated. Please contact the administrator.' },
        { status: 403 }
      );
    }

    const isValid = verifyPassword(password, user.password_hash);
    if (!isValid) {
      return NextResponse.json(
        { error: 'Invalid username/email or password' },
        { status: 401 }
      );
    }

    let judgeId: number | null = null;
    let organization: string | null = null;
    let bio: string | null = null;

    if (user.role === 'judge') {
      const judgeRow = db
        .prepare('SELECT id, organization, bio FROM judges WHERE user_id = ?')
        .get(user.id) as { id: number; organization: string; bio: string } | undefined;
      if (judgeRow) {
        judgeId = judgeRow.id;
        organization = judgeRow.organization;
        bio = judgeRow.bio;
      }
    }

    const authUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      judge_id: judgeId,
      organization,
      bio,
      is_active: user.is_active,
    };

    setSessionCookie(authUser);

    logActivity(
      user.id,
      user.full_name,
      'USER_LOGIN',
      `Logged in successfully as ${user.role.toUpperCase()}`
    );

    return NextResponse.json({
      success: true,
      user: authUser,
    });
  } catch (error: any) {
    console.error('Login error:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error during login' },
      { status: 500 }
    );
  }
}
