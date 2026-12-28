import { cookies } from 'next/headers';
import crypto from 'node:crypto';
import { COLLECTIONS, getDb, JudgeDoc, UserDoc } from './db';

const SESSION_COOKIE_NAME = 'competition_judge_session';

function getSecretKey(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    console.warn(
      'WARNING: SESSION_SECRET is not set or too short. Set a strong 32+ char SESSION_SECRET in production.'
    );
  }
  return secret || 'competition-judge-dev-secret-change-in-production-2026';
}

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: 'admin' | 'judge';
  is_super_admin?: boolean;
  judge_id?: number | null;
  organization?: string | null;
  bio?: string | null;
  is_active: number;
}

export function signPayload(payload: object): string {
  const jsonStr = JSON.stringify(payload);
  const base64Payload = Buffer.from(jsonStr).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSecretKey())
    .update(base64Payload)
    .digest('base64url');
  return `${base64Payload}.${signature}`;
}

export function verifyAndDecodeToken(token: string): AuthUser | null {
  try {
    const [base64Payload, signature] = token.split('.');
    if (!base64Payload || !signature) return null;

    const expectedSignature = crypto
      .createHmac('sha256', getSecretKey())
      .update(base64Payload)
      .digest('base64url');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSignature);
    if (sigBuf.length !== expBuf.length) return null;

    if (!crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const jsonStr = Buffer.from(base64Payload, 'base64url').toString('utf8');
    return JSON.parse(jsonStr) as AuthUser;
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const decoded = verifyAndDecodeToken(token);
  if (!decoded || !decoded.id) return null;

  // Verify user still exists and is active in Firestore
  const db = getDb();
  const userSnap = await db.collection(COLLECTIONS.USERS).doc(String(decoded.id)).get();
  if (!userSnap.exists) return null;

  const userRow = userSnap.data() as UserDoc;
  if (!userRow.is_active) return null;

  let judge_id: number | null = null;
  let organization: string | null = null;
  let bio: string | null = null;

  if (userRow.role === 'judge') {
    const judgeSnap = await db
      .collection(COLLECTIONS.JUDGES)
      .where('user_id', '==', userRow.id)
      .limit(1)
      .get();
    if (!judgeSnap.empty) {
      const judgeRow = judgeSnap.docs[0].data() as JudgeDoc;
      judge_id = judgeRow.id;
      organization = judgeRow.organization || null;
      bio = judgeRow.bio || null;
    }
  }

  return {
    id: userRow.id,
    username: userRow.username,
    email: userRow.email,
    full_name: userRow.full_name,
    role: userRow.role,
    is_super_admin: userRow.role === 'admin' && (userRow.id === 1 || Boolean(userRow.is_super_admin)),
    judge_id,
    organization,
    bio,
    is_active: userRow.is_active,
  };
}

export function setSessionCookie(user: AuthUser) {
  const token = signPayload(user);
  cookies().set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

export function clearSessionCookie() {
  cookies().set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}
