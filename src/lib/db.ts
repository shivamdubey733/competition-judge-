import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { hashPassword } from './auth-crypto';

// Ensure data directory exists
const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'competition_judge.db');

// Singleton database instance
let dbInstance: DatabaseSync | null = null;

export function getDatabase(): DatabaseSync {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(dbPath);
    // Enable foreign key constraints and WAL mode for reliability
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    initDatabaseSchema(dbInstance);
  }
  return dbInstance;
}

function initDatabaseSchema(db: DatabaseSync) {
  db.exec(`
    -- 1. Users table
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'judge')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 2. Competitions table
    CREATE TABLE IF NOT EXISTS competitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      event_date TEXT NOT NULL,
      venue TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Upcoming', 'Active', 'Completed')) DEFAULT 'Upcoming',
      max_teams INTEGER NOT NULL DEFAULT 10,
      max_judges INTEGER NOT NULL DEFAULT 5,
      is_results_published INTEGER NOT NULL DEFAULT 0,
      is_finalized INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 3. Teams table
    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      competition_id INTEGER NOT NULL REFERENCES competitions(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      reg_number TEXT NOT NULL,
      description TEXT,
      contact_email TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 4. Judges table
    CREATE TABLE IF NOT EXISTS judges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      bio TEXT,
      organization TEXT,
      phone TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 5. Competition Judges junction table
    CREATE TABLE IF NOT EXISTS competition_judges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      competition_id INTEGER NOT NULL REFERENCES competitions(id) ON DELETE CASCADE,
      judge_id INTEGER NOT NULL REFERENCES judges(id) ON DELETE CASCADE,
      assigned_at TEXT NOT NULL,
      UNIQUE(competition_id, judge_id)
    );

    -- 6. Judging Criteria table
    CREATE TABLE IF NOT EXISTS judging_criteria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      competition_id INTEGER NOT NULL REFERENCES competitions(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      max_marks REAL NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    -- 7. Evaluations table
    CREATE TABLE IF NOT EXISTS evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      competition_id INTEGER NOT NULL REFERENCES competitions(id) ON DELETE CASCADE,
      team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      judge_id INTEGER NOT NULL REFERENCES judges(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('draft', 'submitted')) DEFAULT 'draft',
      feedback TEXT,
      total_score REAL NOT NULL DEFAULT 0,
      submitted_at TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(competition_id, team_id, judge_id)
    );

    -- 8. Evaluation Scores table
    CREATE TABLE IF NOT EXISTS evaluation_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
      criterion_id INTEGER NOT NULL REFERENCES judging_criteria(id) ON DELETE CASCADE,
      score REAL NOT NULL DEFAULT 0,
      UNIQUE(evaluation_id, criterion_id)
    );

    -- 9. Team Members table
    CREATE TABLE IF NOT EXISTS team_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      role TEXT,
      email TEXT,
      phone TEXT,
      created_at TEXT NOT NULL
    );

    -- 10. Activity Logs table
    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT,
      competition_id INTEGER REFERENCES competitions(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );
  `);

  // Check if initial seed is required
  const usersCountRow = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (usersCountRow.count === 0) {
    seedDatabase(db);
  }
}

export function seedDatabase(db: DatabaseSync) {
  const now = new Date().toISOString();
  console.log('Seeding initial data for Competition Judge...');

  // 1. Create Default Admin
  const adminPass = hashPassword('admin123');
  const insertUser = db.prepare(`
    INSERT INTO users (username, email, password_hash, full_name, role, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run('admin', 'admin@competitionjudge.com', adminPass, 'Chief Admin Officer', 'admin', 1, now, now);
  const adminId = 1;

  // 2. Create Judges
  const judgePass = hashPassword('judge123');
  insertUser.run('judge_sarah', 'sarah.jenkins@evaluations.org', judgePass, 'Dr. Sarah Jenkins', 'judge', 1, now, now);
  insertUser.run('judge_michael', 'm.chen@evaluations.org', judgePass, 'Prof. Michael Chen', 'judge', 1, now, now);
  insertUser.run('judge_priya', 'priya.sharma@evaluations.org', judgePass, 'Dr. Priya Sharma', 'judge', 1, now, now);

  const insertJudge = db.prepare(`
    INSERT INTO judges (user_id, bio, organization, phone, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertJudge.run(2, 'Senior AI & Robotics Research Director with 15+ years of experience in autonomous systems.', 'National Institute of Tech', '+1 (555) 345-6789', now, now);
  insertJudge.run(3, 'Principal Software Architect specializing in cloud infrastructure and distributed systems.', 'Vertex Cloud Systems', '+1 (555) 456-7890', now, now);
  insertJudge.run(4, 'Director of Innovation & Venture Partner, judging international tech hackathons and startup cups.', 'Horizon Innovations Lab', '+1 (555) 567-8901', now, now);

  // 3. Create Competitions
  const insertComp = db.prepare(`
    INSERT INTO competitions (name, description, event_date, venue, status, max_teams, max_judges, is_results_published, is_finalized, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Active Competition: National Collegiate AI & Innovation Summit 2026
  insertComp.run(
    'National Collegiate AI & Innovation Summit 2026',
    'Premier annual showcase for university engineering teams to present AI-driven solutions addressing healthcare, climate, agriculture, and cyber defense.',
    '2026-11-20',
    'Innovation Hall A & Main Auditorium',
    'Active',
    8,
    3,
    0, // Not published yet
    0, // Not finalized yet
    now,
    now
  );
  const comp1Id = 1;

  // Upcoming Competition
  insertComp.run(
    'Global Hackathon: CleanTech & Sustainability',
    'Multi-disciplinary challenge to design zero-emission urban technologies and biodegradable packaging solutions.',
    '2026-12-15',
    'EcoTech Center, Cyber City',
    'Upcoming',
    12,
    4,
    0,
    0,
    now,
    now
  );

  // Completed Competition with Published Results
  insertComp.run(
    'Inter-University Robotics Cup 2026',
    'Autonomous rover navigation and manipulation challenge evaluated on precision, speed, and real-time obstacle avoidance.',
    '2026-10-18',
    'Robotics Arena 2',
    'Completed',
    6,
    3,
    1, // Published!
    1, // Finalized!
    now,
    now
  );
  const comp3Id = 3;

  // 4. Assign Judges to Competition 1
  const insertCompJudge = db.prepare(`
    INSERT INTO competition_judges (competition_id, judge_id, assigned_at)
    VALUES (?, ?, ?)
  `);
  insertCompJudge.run(comp1Id, 1, now); // Dr. Sarah (judge id 1)
  insertCompJudge.run(comp1Id, 2, now); // Prof. Michael (judge id 2)
  insertCompJudge.run(comp1Id, 3, now); // Dr. Priya (judge id 3)

  // Also assign to Competition 3
  insertCompJudge.run(comp3Id, 1, now);
  insertCompJudge.run(comp3Id, 2, now);
  insertCompJudge.run(comp3Id, 3, now);

  // 5. Create Judging Criteria for Competition 1 (Sum = 100)
  const insertCriterion = db.prepare(`
    INSERT INTO judging_criteria (competition_id, name, description, max_marks, order_index, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const comp1Criteria = [
    { name: 'Innovation & Originality', desc: 'Uniqueness of approach, novelty of concept, creative thinking', max: 20, order: 1 },
    { name: 'Technical Implementation', desc: 'Code architecture, stability, execution depth, technology stack', max: 20, order: 2 },
    { name: 'Presentation & Pitch', desc: 'Clarity of presentation, slide deck, demo flow, Q&A handling', max: 15, order: 3 },
    { name: 'Problem Solving Impact', desc: 'Real-world significance, market need, social or industrial impact', max: 15, order: 4 },
    { name: 'Practical Applicability', desc: 'Feasibility to scale, cost viability, operational sustainability', max: 15, order: 5 },
    { name: 'Teamwork & Execution', desc: 'Collaboration, clear roles, project management and completeness', max: 15, order: 6 },
  ];
  for (const c of comp1Criteria) {
    insertCriterion.run(comp1Id, c.name, c.desc, c.max, c.order, now);
  }

  // Criteria for Competition 3 (Completed)
  insertCriterion.run(comp3Id, 'Rover Speed & Agility', 'Time to complete trial course', 30, 1, now);
  insertCriterion.run(comp3Id, 'Autonomous Navigation', 'Obstacle detection and avoidance', 35, 2, now);
  insertCriterion.run(comp3Id, 'Mechanical Robustness', 'Chassis integrity and recovery', 35, 3, now);

  // 6. Create Teams for Competition 1
  const insertTeam = db.prepare(`
    INSERT INTO teams (competition_id, name, reg_number, description, contact_email, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertTeam.run(comp1Id, 'Team Alpha', 'REG-AI-001', 'Autonomous Solar Drone Navigation with Onboard Edge Vision', 'team.alpha@collegiate.edu', now, now);
  insertTeam.run(comp1Id, 'Team Beta', 'REG-AI-002', 'MedVision: Early Pathology Detection via Multi-Modal Vision Transformers', 'team.beta@collegiate.edu', now, now);
  insertTeam.run(comp1Id, 'Team Gamma', 'REG-AI-003', 'AgriSense: Hyper-Local Soil Moisture & Crop Disease AI Radar', 'team.gamma@collegiate.edu', now, now);
  insertTeam.run(comp1Id, 'Team Delta', 'REG-AI-004', 'ZeroTrust-Mesh: Post-Quantum Cryptographic IoT Security', 'team.delta@collegiate.edu', now, now);

  // 7. Add Team Members
  const insertMember = db.prepare(`
    INSERT INTO team_members (team_id, name, role, email, phone, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  // Team Alpha
  insertMember.run(1, 'Aarav Patel', 'Team Lead & Drone Firmware', 'aarav@collegiate.edu', '+1 555-1111', now);
  insertMember.run(1, 'Jessica Vance', 'Computer Vision Specialist', 'jessica@collegiate.edu', '+1 555-1112', now);
  insertMember.run(1, 'Liam O’Connor', 'Hardware Integrator', 'liam@collegiate.edu', '+1 555-1113', now);

  // Team Beta
  insertMember.run(2, 'Sophia Zhang', 'Lead ML Engineer', 'sophia@collegiate.edu', '+1 555-2221', now);
  insertMember.run(2, 'Marcus Miller', 'Clinical Data Pipeline', 'marcus@collegiate.edu', '+1 555-2222', now);

  // Team Gamma
  insertMember.run(3, 'Kabir Nair', 'AI Lead & Edge Compute', 'kabir@collegiate.edu', '+1 555-3331', now);
  insertMember.run(3, 'Elena Rostova', 'Embedded Systems & Sensors', 'elena@collegiate.edu', '+1 555-3332', now);

  // Team Delta
  insertMember.run(4, 'David Kim', 'Cryptography Specialist', 'david@collegiate.edu', '+1 555-4441', now);
  insertMember.run(4, 'Nadia Al-Mansoor', 'Network Protocols', 'nadia@collegiate.edu', '+1 555-4442', now);

  // 8. Create Realistic Initial Evaluations for Competition 1:
  // Judge 1 (Sarah) has evaluated Team Alpha, Beta, Gamma, Delta (submitted)
  // Judge 2 (Michael) has evaluated Team Alpha, Beta, Gamma (submitted), Delta is draft
  // Judge 3 (Priya) has evaluated Team Alpha, Gamma (submitted), Beta is draft
  // This demonstrates:
  // - Real working evaluation marks
  // - Auto totals per judge
  // - Auto grand total and rankings
  // - Handling of provisional vs final status
  const insertEval = db.prepare(`
    INSERT INTO evaluations (competition_id, team_id, judge_id, status, feedback, total_score, submitted_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertScore = db.prepare(`
    INSERT INTO evaluation_scores (evaluation_id, criterion_id, score)
    VALUES (?, ?, ?)
  `);

  // Judge 1 evaluations (Dr. Sarah)
  // Team Alpha: 18, 17, 13, 14, 12, 11 => 85
  insertEval.run(comp1Id, 1, 1, 'submitted', 'Exceptional drone flight mechanics. Impressive obstacle avoidance demo.', 85, now, now);
  const eval1_1 = 1;
  const scores1_1 = [18, 17, 13, 14, 12, 11];
  scores1_1.forEach((sc, idx) => insertScore.run(eval1_1, idx + 1, sc));

  // Team Beta: 16, 15, 12, 13, 11, 11 => 78
  insertEval.run(comp1Id, 2, 1, 'submitted', 'Great pathology dataset curation, model needs higher validation recall.', 78, now, now);
  const eval1_2 = 2;
  const scores1_2 = [16, 15, 12, 13, 11, 11];
  scores1_2.forEach((sc, idx) => insertScore.run(eval1_2, idx + 1, sc));

  // Team Gamma: 19, 19, 14, 14, 13, 13 => 92
  insertEval.run(comp1Id, 3, 1, 'submitted', 'Outstanding prototype and clear economic viability for farmers.', 92, now, now);
  const eval1_3 = 3;
  const scores1_3 = [19, 19, 14, 14, 13, 13];
  scores1_3.forEach((sc, idx) => insertScore.run(eval1_3, idx + 1, sc));

  // Team Delta: 17, 16, 12, 13, 11, 11 => 80
  insertEval.run(comp1Id, 4, 1, 'submitted', 'Solid cryptographic foundation, hardware benchmark tests were strong.', 80, now, now);
  const eval1_4 = 4;
  const scores1_4 = [17, 16, 12, 13, 11, 11];
  scores1_4.forEach((sc, idx) => insertScore.run(eval1_4, idx + 1, sc));

  // Judge 2 evaluations (Prof. Michael)
  // Team Alpha: 19, 18, 14, 14, 13, 12 => 90
  insertEval.run(comp1Id, 1, 2, 'submitted', 'Rigorous ROS2 integration and well-structured embedded telemetry.', 90, now, now);
  const eval2_1 = 5;
  [19, 18, 14, 14, 13, 12].forEach((sc, idx) => insertScore.run(eval2_1, idx + 1, sc));

  // Team Beta: 17, 16, 13, 13, 12, 11 => 82
  insertEval.run(comp1Id, 2, 2, 'submitted', 'Model architecture is solid, great attention to HIPAA considerations.', 82, now, now);
  const eval2_2 = 6;
  [17, 16, 13, 13, 12, 11].forEach((sc, idx) => insertScore.run(eval2_2, idx + 1, sc));

  // Team Gamma: 18, 18, 14, 13, 13, 13 => 89
  insertEval.run(comp1Id, 3, 2, 'submitted', 'Smart edge compression algorithm with low battery draw.', 89, now, now);
  const eval2_3 = 7;
  [18, 18, 14, 13, 13, 13].forEach((sc, idx) => insertScore.run(eval2_3, idx + 1, sc));

  // Team Delta: 18, 17, 13, 14, 11, 11 => 84 (draft)
  insertEval.run(comp1Id, 4, 2, 'draft', 'Reviewing latency on ARM processor before final submission.', 84, null, now);
  const eval2_4 = 8;
  [18, 17, 13, 14, 11, 11].forEach((sc, idx) => insertScore.run(eval2_4, idx + 1, sc));

  // Judge 3 evaluations (Dr. Priya)
  // Team Alpha: 18, 18, 14, 13, 13, 12 => 88
  insertEval.run(comp1Id, 1, 3, 'submitted', 'Very convincing live demonstration and strong investor pitch.', 88, now, now);
  const eval3_1 = 9;
  [18, 18, 14, 13, 13, 12].forEach((sc, idx) => insertScore.run(eval3_1, idx + 1, sc));

  // Team Beta: 18, 17, 13, 14, 12, 11 => 85 (draft)
  insertEval.run(comp1Id, 2, 3, 'draft', 'Checking clinical trial partner data.', 85, null, now);
  const eval3_2 = 10;
  [18, 17, 13, 14, 12, 11].forEach((sc, idx) => insertScore.run(eval3_2, idx + 1, sc));

  // Team Gamma: 20, 19, 15, 14, 14, 13 => 95
  insertEval.run(comp1Id, 3, 3, 'submitted', 'Highest commercial viability of the competition. Outstanding work!', 95, now, now);
  const eval3_3 = 11;
  [20, 19, 15, 14, 14, 13].forEach((sc, idx) => insertScore.run(eval3_3, idx + 1, sc));

  // 9. Initial Activity Logs
  const insertLog = db.prepare(`
    INSERT INTO activity_logs (user_id, user_name, action, details, competition_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertLog.run(adminId, 'Chief Admin Officer', 'COMPETITION_CREATED', 'Created competition: National Collegiate AI & Innovation Summit 2026', comp1Id, now);
  insertLog.run(adminId, 'Chief Admin Officer', 'CRITERIA_CONFIGURED', 'Configured 6 evaluation criteria totaling 100 maximum marks', comp1Id, now);
  insertLog.run(adminId, 'Chief Admin Officer', 'JUDGES_ASSIGNED', 'Assigned Dr. Sarah Jenkins, Prof. Michael Chen, Dr. Priya Sharma', comp1Id, now);
  insertLog.run(2, 'Dr. Sarah Jenkins', 'EVALUATION_SUBMITTED', 'Submitted official scores for Team Alpha (85/100) and Team Gamma (92/100)', comp1Id, now);
  insertLog.run(3, 'Prof. Michael Chen', 'EVALUATION_SUBMITTED', 'Submitted official scores for Team Alpha (90/100) and Team Beta (82/100)', comp1Id, now);
  insertLog.run(4, 'Dr. Priya Sharma', 'EVALUATION_SUBMITTED', 'Submitted official scores for Team Gamma (95/100)', comp1Id, now);

  console.log('Database seeded successfully.');
}

export function logActivity(userId: number | null, userName: string, action: string, details: string, competitionId: number | null = null) {
  try {
    const db = getDatabase();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO activity_logs (user_id, user_name, action, details, competition_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(userId, userName, action, details, competitionId, now);
  } catch (err) {
    console.error('Failed to write activity log:', err);
  }
}
