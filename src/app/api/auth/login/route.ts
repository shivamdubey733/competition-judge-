import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { COLLECTIONS, getDb, JudgeDoc, logActivity, UserDoc } from '@/lib/db';
import { verifyPassword } from '@/lib/auth-crypto';
import { setSessionCookie } from '@/lib/session';
import {
  hashOtpCode,
  isEmailConfigured,
  maskEmail,
  sendAdminOtpEmail,
} from '@/lib/mailer';

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes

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

    // ADMIN 2FA: require 6-digit email OTP before creating session cookie
    if (user.role === 'admin') {
      if (!isEmailConfigured()) {
        return NextResponse.json(
          {
            error:
              'Admin 2FA email is not configured yet. Please add SMTP_EMAIL and SMTP_APP_PASSWORD in your environment variables.',
          },
          { status: 503 }
        );
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const challengeId = crypto.randomUUID();
      const now = Date.now();

      await db.collection(COLLECTIONS.ADMIN_OTPS).doc(challengeId).set({
        challenge_id: challengeId,
        user_id: user.id,
        email: user.email,
        otp_hash: hashOtpCode(challengeId, code),
        attempts: 0,
        expires_at: now + OTP_TTL_MS,
        last_sent_at: now,
        created_at: new Date(now).toISOString(),
      });

      await sendAdminOtpEmail(user.email, code, user.full_name);

      await logActivity(
        user.id,
        user.full_name,
        'ADMIN_OTP_SENT',
        `Sent 6-digit verification code to ${maskEmail(user.email)}`
      );

      return NextResponse.json({
        success: true,
        requiresOtp: true,
        challengeId,
        maskedEmail: maskEmail(user.email),
        message: `A 6-digit verification code was sent to ${maskEmail(user.email)}`,
      });
    }

    // JUDGE: direct login for fast live competition judging
    let judgeId: number | null = null;
    let organization: string | null = null;
    let bio: string | null = null;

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
      requiresOtp: false,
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
