import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { COLLECTIONS, getDb, logActivity, UserDoc } from '@/lib/db';
import { hashOtpCode, isEmailConfigured, maskEmail, sendAdminOtpEmail } from '@/lib/mailer';

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const challengeId = String(body.challengeId || '').trim();

    if (!challengeId) {
      return NextResponse.json({ error: 'Missing verification session.' }, { status: 400 });
    }

    if (!isEmailConfigured()) {
      return NextResponse.json(
        { error: 'Email OTP service is not configured.' },
        { status: 503 }
      );
    }

    const db = getDb();
    const otpRef = db.collection(COLLECTIONS.ADMIN_OTPS).doc(challengeId);
    const otpSnap = await otpRef.get();

    if (!otpSnap.exists) {
      return NextResponse.json(
        { error: 'Verification session expired. Please sign in again.' },
        { status: 401 }
      );
    }

    const otpData = otpSnap.data() as {
      user_id: number;
      email: string;
      last_sent_at: number;
    };

    const now = Date.now();
    const elapsed = now - (otpData.last_sent_at || 0);
    if (elapsed < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      return NextResponse.json(
        { error: `Please wait ${waitSec}s before requesting a new code.` },
        { status: 429 }
      );
    }

    const userSnap = await db.collection(COLLECTIONS.USERS).doc(String(otpData.user_id)).get();
    if (!userSnap.exists) {
      return NextResponse.json({ error: 'Admin account not found.' }, { status: 401 });
    }
    const user = userSnap.data() as UserDoc;

    const newCode = String(crypto.randomInt(100000, 1000000));
    await otpRef.update({
      otp_hash: hashOtpCode(challengeId, newCode),
      attempts: 0,
      expires_at: now + OTP_TTL_MS,
      last_sent_at: now,
    });

    await sendAdminOtpEmail(user.email, newCode, user.full_name);

    await logActivity(
      user.id,
      user.full_name,
      'ADMIN_OTP_RESENT',
      `Resent 6-digit verification code to ${maskEmail(user.email)}`
    );

    return NextResponse.json({
      success: true,
      message: `A fresh 6-digit code was sent to ${maskEmail(user.email)}`,
    });
  } catch (error: any) {
    console.error('Resend OTP error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to resend code' },
      { status: 500 }
    );
  }
}
