import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, getApp, cert, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

function initFirebaseAdmin(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim().replace(/^["']|["'],?$/g, '');
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;
  const privateKey = rawPrivateKey
    ?.trim()
    .replace(/^["']|["'],?$/g, '')
    .replace(/\\\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n');

  // 1. Prefer explicit env vars (best for Vercel / cloud hosting)
  if (projectId && clientEmail && privateKey) {
    return initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });
  }

  // 2. Fallback to local service account JSON file
  const saPathEnv = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './firebase-service-account.json';
  const resolvedPath = path.isAbsolute(saPathEnv)
    ? saPathEnv
    : path.resolve(process.cwd(), saPathEnv);

  if (fs.existsSync(resolvedPath)) {
    const serviceAccount = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
    return initializeApp({
      credential: cert(serviceAccount),
    });
  }

  throw new Error(
    `Firebase Admin credentials missing. Place your service account JSON at "${resolvedPath}" ` +
      'or set FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY in .env.local.'
  );
}

export function getAdminDb(): Firestore {
  const app = initFirebaseAdmin();
  return getFirestore(app);
}
