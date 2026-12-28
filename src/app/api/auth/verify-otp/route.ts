import { NextResponse } from 'next/server';
import { COLLECTIONS, getDb, logActivity, UserDoc } from '@/lib/db';
import { setSessionCookie } from '@/lib/session';
import { verifyOtpHash } from '@/lib/mailer';

const MAX_ATTEMPTS = 5;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const challengeId = String(body.challengeId || '').trim();
    const code = String(body.code || '').replace(/\D/g, '');

    if (!challengeId || code.length !== 6) {
      return NextResponse.json(
        { error: 'Please enter the valid 6-digit verification code.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const otpRef = db.collection(COLLECTIONS.ADMIN_OTPS).doc(challengeId);
    const otpSnap = await otpRef.get();

    if (!otpSnap.exists) {
      return NextResponse.json(
        { error: 'Verification session expired or invalid. Please sign in again.' },
        { status: 401 }
      );
    }

    const otpData = otpSnap.data() as {
      user_id: number;
      email: string;
      otp_hash: string;
      attempts: number;
      expires_at: number;
    };

    if (Date.now() > otpData.expires_at) {
      await otpRef.delete();
      return NextResponse.json(
        { error: 'This code has expired. Please sign in again or request a new code.' },
        { status: 401 }
      );
    }

    if (otpData.attempts >= MAX_ATTEMPTS) {
      await otpRef.delete();
      return NextResponse.json(
        { error: 'Too many invalid attempts. Please sign in again to get a new code.' },
        { status: 429 }
      );
    }

    const isValid = verifyOtpHash(challengeId, code, otpData.otp_hash);
    if (!isValid) {
      const nextAttempts = (otpData.attempts || 0) + 1;
      if (nextAttempts >= MAX_ATTEMPTS) {
        await otpRef.delete();
        return NextResponse.json(
          { error: 'Too many invalid attempts. Please sign in again to get a new code.' },
          { status: 429 }
        );
      }
      await otpRef.update({ attempts: nextAttempts });
      return NextResponse.json(
        {
          error: `Incorrect code. ${MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
        },
        { status: 401 }
      );
    }

    // One-time use: delete OTP immediately after successful verification
    await otpRef.delete();

    const userSnap = await db.collection(COLLECTIONS.USERS).doc(String(otpData.user_id)).get();
    if (!userSnap.exists) {
      return NextResponse.json({ error: 'Admin account not found.' }, { status: 401 });
    }

    const user = userSnap.data() as UserDoc;
    if (!user.is_active || user.role !== 'admin') {
      return NextResponse.json({ error: 'Account is not authorized for admin login.' }, { status: 403 });
    }

    const authUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      is_super_admin: user.id === 1 || Boolean(user.is_super_admin),
      judge_id: null,
      organization: null,
      bio: null,
      is_active: user.is_active,
    };

    setSessionCookie(authUser);

    await logActivity(
      user.id,
      user.full_name,
      'USER_LOGIN',
      'Admin signed in after 6-digit email OTP verification'
    );

    return NextResponse.json({
      success: true,
      user: authUser,
    });
  } catch (error: any) {
    console.error('Verify OTP error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to verify code' },
      { status: 500 }
    );
  }
}
