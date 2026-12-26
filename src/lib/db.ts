import { Firestore } from 'firebase-admin/firestore';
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
  ACTIVITY_LOGS: 'activity_logs',
} as const;

export interface UserDoc {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: 'admin' | 'judge';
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
  is_results_published: number;
  is_finalized: number;
  created_at: string;
  updated_at: string;
}

export interface TeamDoc {
  id: number;
  competition_id: number;
  name: string;
  reg_number: string;
  description: string;
  contact_email: string;
  created_at: string;
  updated_at: string;
}

export interface JudgeDoc {
  id: number;
  user_id: number;
  bio: string;
  organization: string;
  phone: string;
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
  const db = getDb();
  const ref = db.collection(COLLECTIONS.COUNTERS).doc(counterName);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? Number(snap.data()?.value || 0) : 0;
    const next = current + 1;
    tx.set(ref, { value: next }, { merge: true });
    return next;
  });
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
 * Seeds Firestore with realistic initial competitions, users, judges, teams,
 * judging criteria, evaluations, scores, and activity logs.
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
  const batch = db.batch();

  const setDoc = (col: string, docId: string, data: object) => {
    batch.set(db.collection(col).doc(docId), data);
  };

  // 1. Users
  const adminPass = hashPassword('admin123');
  const judgePass = hashPassword('judge123');
  const users: UserDoc[] = [
    {
      id: 1,
      username: 'admin',
      email: 'admin@competitionjudge.com',
      password_hash: adminPass,
      full_name: 'Chief Admin Officer',
      role: 'admin',
      is_active: 1,
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      username: 'judge_sarah',
      email: 'sarah.jenkins@evaluations.org',
      password_hash: judgePass,
      full_name: 'Dr. Sarah Jenkins',
      role: 'judge',
      is_active: 1,
      created_at: now,
      updated_at: now,
    },
    {
      id: 3,
      username: 'judge_michael',
      email: 'm.chen@evaluations.org',
      password_hash: judgePass,
      full_name: 'Prof. Michael Chen',
      role: 'judge',
      is_active: 1,
      created_at: now,
      updated_at: now,
    },
    {
      id: 4,
      username: 'judge_priya',
      email: 'priya.sharma@evaluations.org',
      password_hash: judgePass,
      full_name: 'Dr. Priya Sharma',
      role: 'judge',
      is_active: 1,
      created_at: now,
      updated_at: now,
    },
  ];
  for (const u of users) setDoc(COLLECTIONS.USERS, String(u.id), u);

  // 2. Judges
  const judges: JudgeDoc[] = [
    {
      id: 1,
      user_id: 2,
      bio: 'Senior AI & Robotics Research Director with 15+ years of experience in autonomous systems.',
      organization: 'National Institute of Tech',
      phone: '+1 (555) 345-6789',
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      user_id: 3,
      bio: 'Principal Software Architect specializing in cloud infrastructure and distributed systems.',
      organization: 'Vertex Cloud Systems',
      phone: '+1 (555) 456-7890',
      created_at: now,
      updated_at: now,
    },
    {
      id: 3,
      user_id: 4,
      bio: 'Director of Innovation & Venture Partner, judging international tech hackathons and startup cups.',
      organization: 'Horizon Innovations Lab',
      phone: '+1 (555) 567-8901',
      created_at: now,
      updated_at: now,
    },
  ];
  for (const j of judges) setDoc(COLLECTIONS.JUDGES, String(j.id), j);

  // 3. Competitions
  const competitions: CompetitionDoc[] = [
    {
      id: 1,
      name: 'National Collegiate AI & Innovation Summit 2026',
      description:
        'Premier annual showcase for university engineering teams to present AI-driven solutions addressing healthcare, climate, agriculture, and cyber defense.',
      event_date: '2026-11-20',
      venue: 'Innovation Hall A & Main Auditorium',
      status: 'Active',
      max_teams: 8,
      max_judges: 3,
      is_results_published: 0,
      is_finalized: 0,
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      name: 'Global Hackathon: CleanTech & Sustainability',
      description:
        'Multi-disciplinary challenge to design zero-emission urban technologies and biodegradable packaging solutions.',
      event_date: '2026-12-15',
      venue: 'EcoTech Center, Cyber City',
      status: 'Upcoming',
      max_teams: 12,
      max_judges: 4,
      is_results_published: 0,
      is_finalized: 0,
      created_at: now,
      updated_at: now,
    },
    {
      id: 3,
      name: 'Inter-University Robotics Cup 2026',
      description:
        'Autonomous rover navigation and manipulation challenge evaluated on precision, speed, and real-time obstacle avoidance.',
      event_date: '2026-10-18',
      venue: 'Robotics Arena 2',
      status: 'Completed',
      max_teams: 6,
      max_judges: 3,
      is_results_published: 1,
      is_finalized: 1,
      created_at: now,
      updated_at: now,
    },
  ];
  for (const c of competitions) setDoc(COLLECTIONS.COMPETITIONS, String(c.id), c);

  // 4. Competition Judge Assignments
  const assignments: CompetitionJudgeDoc[] = [
    { competition_id: 1, judge_id: 1, assigned_at: now },
    { competition_id: 1, judge_id: 2, assigned_at: now },
    { competition_id: 1, judge_id: 3, assigned_at: now },
    { competition_id: 3, judge_id: 1, assigned_at: now },
    { competition_id: 3, judge_id: 2, assigned_at: now },
    { competition_id: 3, judge_id: 3, assigned_at: now },
  ];
  for (const a of assignments) {
    setDoc(COLLECTIONS.COMPETITION_JUDGES, compJudgeDocId(a.competition_id, a.judge_id), a);
  }

  // 5. Criteria
  const criteria: JudgingCriterionDoc[] = [
    { id: 1, competition_id: 1, name: 'Innovation & Originality', description: 'Uniqueness of approach, novelty of concept, creative thinking', max_marks: 20, order_index: 1, created_at: now },
    { id: 2, competition_id: 1, name: 'Technical Implementation', description: 'Code architecture, stability, execution depth, technology stack', max_marks: 20, order_index: 2, created_at: now },
    { id: 3, competition_id: 1, name: 'Presentation & Pitch', description: 'Clarity of presentation, slide deck, demo flow, Q&A handling', max_marks: 15, order_index: 3, created_at: now },
    { id: 4, competition_id: 1, name: 'Problem Solving Impact', description: 'Real-world significance, market need, social or industrial impact', max_marks: 15, order_index: 4, created_at: now },
    { id: 5, competition_id: 1, name: 'Practical Applicability', description: 'Feasibility to scale, cost viability, operational sustainability', max_marks: 15, order_index: 5, created_at: now },
    { id: 6, competition_id: 1, name: 'Teamwork & Execution', description: 'Collaboration, clear roles, project management and completeness', max_marks: 15, order_index: 6, created_at: now },
    { id: 7, competition_id: 3, name: 'Rover Speed & Agility', description: 'Time to complete trial course', max_marks: 30, order_index: 1, created_at: now },
    { id: 8, competition_id: 3, name: 'Autonomous Navigation', description: 'Obstacle detection and avoidance', max_marks: 35, order_index: 2, created_at: now },
    { id: 9, competition_id: 3, name: 'Mechanical Robustness', description: 'Chassis integrity and recovery', max_marks: 35, order_index: 3, created_at: now },
  ];
  for (const cr of criteria) setDoc(COLLECTIONS.JUDGING_CRITERIA, String(cr.id), cr);

  // 6. Teams (Comp 1 + Comp 3 published showcase)
  const teams: TeamDoc[] = [
    { id: 1, competition_id: 1, name: 'Team Alpha', reg_number: 'REG-AI-001', description: 'Autonomous Solar Drone Navigation with Onboard Edge Vision', contact_email: 'team.alpha@collegiate.edu', created_at: now, updated_at: now },
    { id: 2, competition_id: 1, name: 'Team Beta', reg_number: 'REG-AI-002', description: 'MedVision: Early Pathology Detection via Multi-Modal Vision Transformers', contact_email: 'team.beta@collegiate.edu', created_at: now, updated_at: now },
    { id: 3, competition_id: 1, name: 'Team Gamma', reg_number: 'REG-AI-003', description: 'AgriSense: Hyper-Local Soil Moisture & Crop Disease AI Radar', contact_email: 'team.gamma@collegiate.edu', created_at: now, updated_at: now },
    { id: 4, competition_id: 1, name: 'Team Delta', reg_number: 'REG-AI-004', description: 'ZeroTrust-Mesh: Post-Quantum Cryptographic IoT Security', contact_email: 'team.delta@collegiate.edu', created_at: now, updated_at: now },
    { id: 5, competition_id: 3, name: 'MechaTitans', reg_number: 'ROB-2026-01', description: 'Six-wheel rocker-bogie rover with LiDAR SLAM navigation', contact_email: 'mechatitans@robotics.edu', created_at: now, updated_at: now },
    { id: 6, competition_id: 3, name: 'VectorBots', reg_number: 'ROB-2026-02', description: 'High-speed omni-wheel autonomous field mapper', contact_email: 'vectorbots@robotics.edu', created_at: now, updated_at: now },
    { id: 7, competition_id: 3, name: 'IronPulse', reg_number: 'ROB-2026-03', description: 'Carbon-frame agile rover with dual stereo depth cameras', contact_email: 'ironpulse@robotics.edu', created_at: now, updated_at: now },
  ];
  for (const t of teams) setDoc(COLLECTIONS.TEAMS, String(t.id), t);

  // 7. Team Members
  const members: TeamMemberDoc[] = [
    { id: 1, team_id: 1, name: 'Aarav Patel', role: 'Team Lead & Drone Firmware', email: 'aarav@collegiate.edu', phone: '+1 555-1111', created_at: now },
    { id: 2, team_id: 1, name: 'Jessica Vance', role: 'Computer Vision Specialist', email: 'jessica@collegiate.edu', phone: '+1 555-1112', created_at: now },
    { id: 3, team_id: 1, name: 'Liam O’Connor', role: 'Hardware Integrator', email: 'liam@collegiate.edu', phone: '+1 555-1113', created_at: now },
    { id: 4, team_id: 2, name: 'Sophia Zhang', role: 'Lead ML Engineer', email: 'sophia@collegiate.edu', phone: '+1 555-2221', created_at: now },
    { id: 5, team_id: 2, name: 'Marcus Miller', role: 'Clinical Data Pipeline', email: 'marcus@collegiate.edu', phone: '+1 555-2222', created_at: now },
    { id: 6, team_id: 3, name: 'Kabir Nair', role: 'AI Lead & Edge Compute', email: 'kabir@collegiate.edu', phone: '+1 555-3331', created_at: now },
    { id: 7, team_id: 3, name: 'Elena Rostova', role: 'Embedded Systems & Sensors', email: 'elena@collegiate.edu', phone: '+1 555-3332', created_at: now },
    { id: 8, team_id: 4, name: 'David Kim', role: 'Cryptography Specialist', email: 'david@collegiate.edu', phone: '+1 555-4441', created_at: now },
    { id: 9, team_id: 4, name: 'Nadia Al-Mansoor', role: 'Network Protocols', email: 'nadia@collegiate.edu', phone: '+1 555-4442', created_at: now },
  ];
  for (const m of members) setDoc(COLLECTIONS.TEAM_MEMBERS, String(m.id), m);

  // 8. Evaluations & Scores
  interface SeedEval {
    id: number;
    comp: number;
    team: number;
    judge: number;
    status: 'draft' | 'submitted';
    feedback: string;
    scores: Array<[number, number]>; // [criterionId, score]
  }

  const seedEvals: SeedEval[] = [
    // Competition 1 - Judge 1 (Sarah)
    { id: 1, comp: 1, team: 1, judge: 1, status: 'submitted', feedback: 'Exceptional drone flight mechanics. Impressive obstacle avoidance demo.', scores: [[1, 18], [2, 17], [3, 13], [4, 14], [5, 12], [6, 11]] },
    { id: 2, comp: 1, team: 2, judge: 1, status: 'submitted', feedback: 'Great pathology dataset curation, model needs higher validation recall.', scores: [[1, 16], [2, 15], [3, 12], [4, 13], [5, 11], [6, 11]] },
    { id: 3, comp: 1, team: 3, judge: 1, status: 'submitted', feedback: 'Outstanding prototype and clear economic viability for farmers.', scores: [[1, 19], [2, 19], [3, 14], [4, 14], [5, 13], [6, 13]] },
    { id: 4, comp: 1, team: 4, judge: 1, status: 'submitted', feedback: 'Solid cryptographic foundation, hardware benchmark tests were strong.', scores: [[1, 17], [2, 16], [3, 12], [4, 13], [5, 11], [6, 11]] },
    // Competition 1 - Judge 2 (Michael)
    { id: 5, comp: 1, team: 1, judge: 2, status: 'submitted', feedback: 'Rigorous ROS2 integration and well-structured embedded telemetry.', scores: [[1, 19], [2, 18], [3, 14], [4, 14], [5, 13], [6, 12]] },
    { id: 6, comp: 1, team: 2, judge: 2, status: 'submitted', feedback: 'Model architecture is solid, great attention to HIPAA considerations.', scores: [[1, 17], [2, 16], [3, 13], [4, 13], [5, 12], [6, 11]] },
    { id: 7, comp: 1, team: 3, judge: 2, status: 'submitted', feedback: 'Smart edge compression algorithm with low battery draw.', scores: [[1, 18], [2, 18], [3, 14], [4, 13], [5, 13], [6, 13]] },
    { id: 8, comp: 1, team: 4, judge: 2, status: 'draft', feedback: 'Reviewing latency on ARM processor before final submission.', scores: [[1, 18], [2, 17], [3, 13], [4, 14], [5, 11], [6, 11]] },
    // Competition 1 - Judge 3 (Priya)
    { id: 9, comp: 1, team: 1, judge: 3, status: 'submitted', feedback: 'Very convincing live demonstration and strong investor pitch.', scores: [[1, 18], [2, 18], [3, 14], [4, 13], [5, 13], [6, 12]] },
    { id: 10, comp: 1, team: 2, judge: 3, status: 'draft', feedback: 'Checking clinical trial partner data.', scores: [[1, 18], [2, 17], [3, 13], [4, 14], [5, 12], [6, 11]] },
    { id: 11, comp: 1, team: 3, judge: 3, status: 'submitted', feedback: 'Highest commercial viability of the competition. Outstanding work!', scores: [[1, 20], [2, 19], [3, 15], [4, 14], [5, 14], [6, 13]] },
    // Competition 3 (Published Robotics Cup — 100% evaluated!)
    { id: 12, comp: 3, team: 5, judge: 1, status: 'submitted', feedback: 'Rock-solid suspension and zero collisions.', scores: [[7, 27], [8, 33], [9, 34]] },
    { id: 13, comp: 3, team: 5, judge: 2, status: 'submitted', feedback: 'Clean LiDAR mapping stack.', scores: [[7, 26], [8, 32], [9, 33]] },
    { id: 14, comp: 3, team: 5, judge: 3, status: 'submitted', feedback: 'Clear winner in terrain recovery.', scores: [[7, 28], [8, 31], [9, 34]] },
    { id: 15, comp: 3, team: 6, judge: 1, status: 'submitted', feedback: 'Blazingly fast on straightaways.', scores: [[7, 29], [8, 28], [9, 27]] },
    { id: 16, comp: 3, team: 6, judge: 2, status: 'submitted', feedback: 'Minor wheel slip on gravel slope.', scores: [[7, 28], [8, 29], [9, 26]] },
    { id: 17, comp: 3, team: 6, judge: 3, status: 'submitted', feedback: 'Impressive speed control.', scores: [[7, 29], [8, 27], [9, 28]] },
    { id: 18, comp: 3, team: 7, judge: 1, status: 'submitted', feedback: 'Lightweight chassis, sturdy build.', scores: [[7, 24], [8, 26], [9, 30]] },
    { id: 19, comp: 3, team: 7, judge: 2, status: 'submitted', feedback: 'Stereo camera calibration held up well.', scores: [[7, 25], [8, 27], [9, 29]] },
    { id: 20, comp: 3, team: 7, judge: 3, status: 'submitted', feedback: 'Reliable performance across all laps.', scores: [[7, 23], [8, 28], [9, 30]] },
  ];

  for (const ev of seedEvals) {
    const total = ev.scores.reduce((s, [, sc]) => s + sc, 0);
    const evalDoc: EvaluationDoc = {
      id: ev.id,
      competition_id: ev.comp,
      team_id: ev.team,
      judge_id: ev.judge,
      status: ev.status,
      feedback: ev.feedback,
      total_score: total,
      submitted_at: ev.status === 'submitted' ? now : null,
      updated_at: now,
    };
    setDoc(COLLECTIONS.EVALUATIONS, evaluationDocId(ev.comp, ev.team, ev.judge), evalDoc);

    for (const [criterionId, score] of ev.scores) {
      const scoreDoc: EvaluationScoreDoc = {
        evaluation_id: ev.id,
        criterion_id: criterionId,
        score,
      };
      setDoc(COLLECTIONS.EVALUATION_SCORES, evalScoreDocId(ev.id, criterionId), scoreDoc);
    }
  }

  // 9. Activity Logs
  const logs: ActivityLogDoc[] = [
    { id: 1, user_id: 1, user_name: 'Chief Admin Officer', action: 'COMPETITION_CREATED', details: 'Created competition: National Collegiate AI & Innovation Summit 2026', competition_id: 1, created_at: now },
    { id: 2, user_id: 1, user_name: 'Chief Admin Officer', action: 'CRITERIA_CONFIGURED', details: 'Configured 6 evaluation criteria totaling 100 maximum marks', competition_id: 1, created_at: now },
    { id: 3, user_id: 1, user_name: 'Chief Admin Officer', action: 'JUDGES_ASSIGNED', details: 'Assigned Dr. Sarah Jenkins, Prof. Michael Chen, Dr. Priya Sharma', competition_id: 1, created_at: now },
    { id: 4, user_id: 2, user_name: 'Dr. Sarah Jenkins', action: 'EVALUATION_SUBMITTED', details: 'Submitted official scores for Team Alpha (85/100) and Team Gamma (92/100)', competition_id: 1, created_at: now },
    { id: 5, user_id: 3, user_name: 'Prof. Michael Chen', action: 'EVALUATION_SUBMITTED', details: 'Submitted official scores for Team Alpha (90/100) and Team Beta (82/100)', competition_id: 1, created_at: now },
    { id: 6, user_id: 4, user_name: 'Dr. Priya Sharma', action: 'EVALUATION_SUBMITTED', details: 'Submitted official scores for Team Gamma (95/100)', competition_id: 1, created_at: now },
  ];
  for (const log of logs) setDoc(COLLECTIONS.ACTIVITY_LOGS, String(log.id), log);

  // 10. Counters
  const counters: Record<string, number> = {
    [COLLECTIONS.USERS]: 4,
    [COLLECTIONS.JUDGES]: 3,
    [COLLECTIONS.COMPETITIONS]: 3,
    [COLLECTIONS.JUDGING_CRITERIA]: 9,
    [COLLECTIONS.TEAMS]: 7,
    [COLLECTIONS.TEAM_MEMBERS]: 9,
    [COLLECTIONS.EVALUATIONS]: 20,
    [COLLECTIONS.ACTIVITY_LOGS]: 6,
  };
  for (const [k, v] of Object.entries(counters)) {
    setDoc(COLLECTIONS.COUNTERS, k, { value: v });
  }

  await batch.commit();
  console.log('Firestore database seeded successfully.');
}
