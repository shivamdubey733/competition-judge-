import { cookies } from 'next/headers';
import crypto from 'node:crypto';
import { getDatabase } from './db';

const SESSION_COOKIE_NAME = 'competition_judge_session';
const SECRET_KEY = process.env.SESSION_SECRET || 'competition-judge-super-secure-jwt-key-2026';

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: 'admin' | 'judge';
  judge_id?: number | null;
  organization?: string | null;
  bio?: string | null;
  is_active: number;
}

export function signPayload(payload: object): string {
  const jsonStr = JSON.stringify(payload);
  const base64Payload = Buffer.from(jsonStr).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SECRET_KEY)
    .update(base64Payload)
    .digest('base64url');
  return `${base64Payload}.${signature}`;
}

export function verifyAndDecodeToken(token: string): AuthUser | null {
  try {
    const [base64Payload, signature] = token.split('.');
    if (!base64Payload || !signature) return null;

    const expectedSignature = crypto
      .createHmac('sha256', SECRET_KEY)
      .update(base64Payload)
      .digest('base64url');

    if (
      !crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
      )
    ) {
      return null;
    }

    const jsonStr = Buffer.from(base64Payload, 'base64url').toString('utf8');
    const user = JSON.parse(jsonStr) as AuthUser;
    return user;
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const decoded = verifyAndDecodeToken(token);
  if (!decoded) return null;

  // Verify user still exists and is active in database
  const db = getDatabase();
  const userRow = db
    .prepare('SELECT id, username, email, full_name, role, is_active FROM users WHERE id = ?')
    .get(decoded.id) as {
    id: number;
    username: string;
    email: string;
    full_name: string;
    role: 'admin' | 'judge';
    is_active: number;
  } | undefined;

  if (!userRow || !userRow.is_active) {
    return null;
  }

  let judge_id = null;
  let organization = null;
  let bio = null;

  if (userRow.role === 'judge') {
    const judgeRow = db
      .prepare('SELECT id, organization, bio FROM judges WHERE user_id = ?')
      .get(userRow.id) as { id: number; organization: string; bio: string } | undefined;
    if (judgeRow) {
      judge_id = judgeRow.id;
      organization = judgeRow.organization;
      bio = judgeRow.bio;
    }
  }

  return {
    id: userRow.id,
    username: userRow.username,
    email: userRow.email,
    full_name: userRow.full_name,
    role: userRow.role,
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
