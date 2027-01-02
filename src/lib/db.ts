import { Firestore, WriteBatch } from 'firebase-admin/firestore';
import { getAdminDb } from './firebase-admin';
import { hashPassword } from './auth-crypto';

export const COLLECTIONS = {
  COUNTERS: '_counters',
  USERS: 'users',
  COMPETITIONS: 'competitions',
  TEAMS: 'teams',
  JUDGES: 'judges',
  COMPETITION_JUDGES: 'competition_judges',
  JUDGING_CRITERIA: 'judging_criteria',
  EVALUATIONS: 'evaluations',
  EVALUATION_SCORES: 'evaluation_scores',
  TEAM_MEMBERS: 'team_members',
  TEAM_PENALTIES: 'team_penalties',
  ACTIVITY_LOGS: 'activity_logs',
  ADMIN_OTPS: 'admin_otps',
} as const;

export interface UserDoc {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: 'admin' | 'judge';
  is_super_admin?: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface CompetitionDoc {
  id: number;
  name: string;
  description: string;
  event_date: string;
  venue: string;
  status: 'Upcoming' | 'Active' | 'Completed';
  max_teams: number;
  max_judges: number;
  max_members_per_team?: number;
  is_results_published: number;
  is_finalized: number;
  is_registration_open?: number;
  created_by?: number;
  created_at: string;
  updated_at: string;
}

export interface TeamDoc {
  id: number;
  competition_id: number;
  name: string;
  reg_number: string;
  college?: string;
  description: string;
  contact_email: string;
  participation_status?: 'active' | 'absent' | 'disqualified';
  status_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface TeamPenaltyDoc {
  id: number;
  competition_id: number;
  team_id: number;
  category: string;
  marks: number;
  reason: string;
  created_by: number;
  created_by_name: string;
  created_at: string;
}

export interface JudgeDoc {
  id: number;
  user_id: number;
  bio: string;
  organization: string;
  phone: string;
  created_by?: number;
  created_at: string;
  updated_at: string;
}

export interface CompetitionJudgeDoc {
  competition_id: number;
  judge_id: number;
  assigned_at: string;
}

export interface JudgingCriterionDoc {
  id: number;
  competition_id: number;
  name: string;
  description: string;
  max_marks: number;
  order_index: number;
  created_at: string;
}

export interface EvaluationDoc {
  id: number;
  competition_id: number;
  team_id: number;
  judge_id: number;
  status: 'draft' | 'submitted';
  feedback: string;
  total_score: number;
  submitted_at: string | null;
  updated_at: string;
}

export interface EvaluationScoreDoc {
  evaluation_id: number;
  criterion_id: number;
  score: number;
}

export interface TeamMemberDoc {
  id: number;
  team_id: number;
  name: string;
  role: string;
  email: string;
  phone: string;
  created_at: string;
}

export interface ActivityLogDoc {
  id: number;
  user_id: number | null;
  user_name: string;
  action: string;
  details: string;
  competition_id: number | null;
  created_at: string;
}

export function getDb(): Firestore {
  return getAdminDb();
}

/**
 * Generates an atomic auto-increment integer ID for a Firestore collection.
 */
export async function nextId(counterName: string): Promise<number> {
  const [id] = await nextIds(counterName, 1);
  return id;
}

/**
 * Reserves `count` contiguous atomic auto-increment integer IDs in a single transaction.
 */
export async function nextIds(counterName: string, count: number): Promise<number[]> {
  if (count <= 0) return [];
  const db = getDb();
  const ref = db.collection(COLLECTIONS.COUNTERS).doc(counterName);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? Number(snap.data()?.value || 0) : 0;
    const end = current + count;
    tx.set(ref, { value: end }, { merge: true });
    return Array.from({ length: count }, (_, i) => current + i + 1);
  });
}

/**
 * Stages an activity log document in an existing Firestore WriteBatch to avoid extra round-trips.
 */
export function addActivityToBatch(
  batch: WriteBatch,
  logId: number,
  userId: number | null,
  userName: string,
  action: string,
  details: string,
  competitionId: number | null = null
): void {
  const db = getDb();
  const doc: ActivityLogDoc = {
    id: logId,
    user_id: userId,
    user_name: userName,
    action,
    details,
    competition_id: competitionId,
    created_at: new Date().toISOString(),
  };
  batch.set(db.collection(COLLECTIONS.ACTIVITY_LOGS).doc(String(logId)), doc);
}

/**
 * Deletes all documents in a collection where `field === value` in chunks.
 */
export async function deleteWhere(
  collectionName: string,
  field: string,
  value: string | number
): Promise<number[]> {
  const db = getDb();
  const snap = await db.collection(collectionName).where(field, '==', value).get();
  if (snap.empty) return [];

  const deletedIds: number[] = [];
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = db.batch();
    for (const doc of docs.slice(i, i + 400)) {
      const id = doc.data()?.id;
      if (typeof id === 'number') deletedIds.push(id);
      batch.delete(doc.ref);
    }
    await batch.commit();
  }
  return deletedIds;
}

/**
 * Deletes all documents in a collection in chunks.
 */
async function clearCollection(collectionName: string): Promise<void> {
  const db = getDb();
  let snap = await db.collection(collectionName).limit(400).get();
  while (!snap.empty) {
    const batch = db.batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }
    await batch.commit();
    snap = await db.collection(collectionName).limit(400).get();
  }
}

export async function logActivity(
  userId: number | null,
  userName: string,
  action: string,
  details: string,
  competitionId: number | null = null
): Promise<void> {
  try {
    const db = getDb();
    const id = await nextId(COLLECTIONS.ACTIVITY_LOGS);
    const doc: ActivityLogDoc = {
      id,
      user_id: userId,
      user_name: userName,
      action,
      details,
      competition_id: competitionId,
      created_at: new Date().toISOString(),
    };
    await db.collection(COLLECTIONS.ACTIVITY_LOGS).doc(String(id)).set(doc);
  } catch (err) {
    console.error('Failed to write activity log:', err);
  }
}

export function compJudgeDocId(competitionId: number, judgeId: number): string {
  return `${competitionId}_${judgeId}`;
}

export function evaluationDocId(competitionId: number, teamId: number, judgeId: number): string {
  return `${competitionId}_${teamId}_${judgeId}`;
}

export function evalScoreDocId(evaluationId: number, criterionId: number): string {
  return `${evaluationId}_${criterionId}`;
}

/**
 * Initializes Firestore for a fresh client deployment with ONLY the initial
 * Admin account (zero test competitions, judges, teams, or evaluations).
 */
export async function seedDatabase(resetFirst = false): Promise<void> {
  const db = getDb();

  if (resetFirst) {
    for (const col of Object.values(COLLECTIONS)) {
      await clearCollection(col);
    }
  } else {
    const existingUsers = await db.collection(COLLECTIONS.USERS).limit(1).get();
    if (!existingUsers.empty) {
      return;
    }
  }

  const now = new Date().toISOString();
  const adminUsername = (process.env.INITIAL_ADMIN_USERNAME || 'admin').trim().toLowerCase();
  const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || 'admin@competitionjudge.com')
    .trim()
    .toLowerCase();
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD || 'admin123';

  const batch = db.batch();

  const adminUser: UserDoc = {
    id: 1,
    username: adminUsername,
    email: adminEmail,
    password_hash: hashPassword(adminPassword),
    full_name: 'Administrator',
    role: 'admin',
    is_super_admin: 1,
    is_active: 1,
    created_at: now,
    updated_at: now,
  };
  batch.set(db.collection(COLLECTIONS.USERS).doc('1'), adminUser);

  // Initialize clean counters
  const counters: Record<string, number> = {
    [COLLECTIONS.USERS]: 1,
    [COLLECTIONS.JUDGES]: 0,
    [COLLECTIONS.COMPETITIONS]: 0,
    [COLLECTIONS.JUDGING_CRITERIA]: 0,
    [COLLECTIONS.TEAMS]: 0,
    [COLLECTIONS.TEAM_MEMBERS]: 0,
    [COLLECTIONS.TEAM_PENALTIES]: 0,
    [COLLECTIONS.EVALUATIONS]: 0,
    [COLLECTIONS.ACTIVITY_LOGS]: 0,
  };
  for (const [k, v] of Object.entries(counters)) {
    batch.set(db.collection(COLLECTIONS.COUNTERS).doc(k), { value: v });
  }

  await batch.commit();
  console.log('Firestore initialized cleanly with admin account only.');
}

/**
 * Fetches the display name and email of the admin who created a competition.
 * Falls back to the primary Super Admin (users/1) for legacy competitions without created_by.
 */
export async function getCompetitionCreator(
  createdBy?: number
): Promise<{ name: string; email: string }> {
  const db = getDb();
  const targetId = typeof createdBy === 'number' && createdBy > 0 ? createdBy : 1;
  try {
    let snap = await db.collection(COLLECTIONS.USERS).doc(String(targetId)).get();
    if (!snap.exists && targetId !== 1) {
      snap = await db.collection(COLLECTIONS.USERS).doc('1').get();
    }
    if (snap.exists) {
      const u = snap.data() as UserDoc;
      return {
        name: u.full_name || u.username || 'Administrator',
        email: u.email || '',
      };
    }
  } catch (err) {
    console.error('Failed to look up competition creator:', err);
  }
  return { name: 'Administrator', email: '' };
}
