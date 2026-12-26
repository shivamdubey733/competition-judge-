import { NextResponse } from 'next/server';
import { COLLECTIONS, getDb, JudgeDoc, logActivity, UserDoc } from '@/lib/db';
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

    const db = getDb();
    const cleanIdent = String(identifier).trim().toLowerCase();

    // Look up user by username or email
    let snap = await db
      .collection(COLLECTIONS.USERS)
      .where('username', '==', cleanIdent)
      .limit(1)
      .get();

    if (snap.empty) {
      snap = await db
        .collection(COLLECTIONS.USERS)
        .where('email', '==', cleanIdent)
        .limit(1)
        .get();
    }

    if (snap.empty) {
      return NextResponse.json(
        { error: 'Invalid username/email or password' },
        { status: 401 }
      );
    }

    const user = snap.docs[0].data() as UserDoc;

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
      const judgeSnap = await db
        .collection(COLLECTIONS.JUDGES)
        .where('user_id', '==', user.id)
        .limit(1)
        .get();
      if (!judgeSnap.empty) {
        const judgeRow = judgeSnap.docs[0].data() as JudgeDoc;
        judgeId = judgeRow.id;
        organization = judgeRow.organization || null;
        bio = judgeRow.bio || null;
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

    await logActivity(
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
