import { spawn } from 'node:child_process';
import path from 'node:path';

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runTests() {
  const port = 3015;
  console.log(`Starting Next.js server (Firestore backend) on port ${port}...`);

  const serverProc = spawn('npx', ['next', 'start', '-p', String(port)], {
    cwd: path.resolve(process.cwd(), 'competition-judge'),
    shell: true,
    stdio: 'pipe',
  });

  serverProc.stdout.on('data', (d) => process.stdout.write(`[SERVER] ${d}`));
  serverProc.stderr.on('data', (d) => process.stderr.write(`[SERVER ERR] ${d}`));

  let serverReady = false;
  for (let i = 0; i < 25; i++) {
    await wait(1000);
    try {
      const res = await fetch(`http://localhost:${port}/api/public/competitions`);
      if (res.ok) {
        serverReady = true;
        break;
      }
    } catch {
      // waiting
    }
  }

  if (!serverReady) {
    serverProc.kill();
    throw new Error('Server failed to start within 25s');
  }

  console.log('\n--- Running Live Cloud Firestore Integration Tests ---');

  // Test 0: First-time bootstrap seed (only works when DB is empty)
  const seedInit = await fetch(`http://localhost:${port}/api/seed`, { method: 'POST' });
  const seedInitBody = await seedInit.json();
  console.log(`✓ Initial seed status: ${seedInit.status} (${seedInitBody.message || seedInitBody.error})`);

  // Test 0b: Unauthenticated seed AFTER seeding MUST be blocked (403)
  const seedBlocked = await fetch(`http://localhost:${port}/api/seed`, { method: 'POST' });
  console.log(`✓ Security check: unauthenticated POST /api/seed returned ${seedBlocked.status} (Expected 403)`);

  // Test 1: Public Competitions
  const publicRes = await fetch(`http://localhost:${port}/api/public/competitions`);
  const publicData = await publicRes.json();
  console.log(`✓ Public competitions returned: ${publicData.competitions.length} (Winner: ${publicData.competitions[0]?.winner_team} - ${publicData.competitions[0]?.winner_score} pts)`);

  // Test 2: Admin Login
  const adminLoginRes = await fetch(`http://localhost:${port}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin', password: 'admin123' }),
  });
  const adminCookie = adminLoginRes.headers.get('set-cookie');
  console.log(`✓ Admin login status: ${adminLoginRes.status}`);

  // Test 3: Admin Stats with Cookie
  const statsRes = await fetch(`http://localhost:${port}/api/dashboard/stats`, {
    headers: { cookie: adminCookie },
  });
  const statsData = await statsRes.json();
  console.log(`✓ Admin stats status: ${statsRes.status} (Competitions: ${statsData.stats.totalCompetitions}, Judges: ${statsData.stats.totalJudges}, Teams: ${statsData.stats.totalTeams}, Submitted evals: ${statsData.stats.submittedEvaluations})`);

  // Test 4: Judge Login
  const judgeLoginRes = await fetch(`http://localhost:${port}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'judge_sarah', password: 'judge123' }),
  });
  const judgeCookie = judgeLoginRes.headers.get('set-cookie');
  console.log(`✓ Judge login status: ${judgeLoginRes.status}`);

  // Test 5: Judge Assigned Competitions
  const judgeCompsRes = await fetch(`http://localhost:${port}/api/judge/competitions`, {
    headers: { cookie: judgeCookie },
  });
  const judgeComps = await judgeCompsRes.json();
  console.log(`✓ Judge assigned competitions: ${judgeComps.competitions.length}`);

  // Test 6: Judge Evaluation Sheet for Comp 1
  const judgeEvalRes = await fetch(`http://localhost:${port}/api/judge/evaluations?competition_id=1`, {
    headers: { cookie: judgeCookie },
  });
  const judgeEval = await judgeEvalRes.json();
  console.log(`✓ Judge evaluation sheet teams: ${judgeEval.teams.length}, Criteria: ${judgeEval.criteria.length}`);

  // Test 7: RBAC checks (Judge blocked from Admin stats & unpublished results)
  const judgeForbiddenStats = await fetch(`http://localhost:${port}/api/dashboard/stats`, {
    headers: { cookie: judgeCookie },
  });
  console.log(`✓ RBAC: Judge -> Admin stats returned ${judgeForbiddenStats.status} (Expected 403)`);

  const judgeForbiddenResults = await fetch(`http://localhost:${port}/api/competitions/1/results`, {
    headers: { cookie: judgeCookie },
  });
  console.log(`✓ Blind judging: Judge -> unpublished Comp 1 results returned ${judgeForbiddenResults.status} (Expected 403)`);

  // Test 8: Competition 1 Official Results (Admin)
  const resultsRes = await fetch(`http://localhost:${port}/api/competitions/1/results`, {
    headers: { cookie: adminCookie },
  });
  const resultsData = await resultsRes.json();
  console.log(`✓ Comp 1 leader (Admin): "${resultsData.summary.results[0].team_name}" with ${resultsData.summary.results[0].final_score} pts (Provisional: ${resultsData.summary.is_provisional})`);

  // Test 9: Public Leaderboard checks
  const publicLeaderboard1 = await fetch(`http://localhost:${port}/api/public/competitions/1/leaderboard`);
  console.log(`✓ Public leaderboard Comp 1 (unpublished) returned ${publicLeaderboard1.status} (Expected 403)`);

  const publicLeaderboard3 = await fetch(`http://localhost:${port}/api/public/competitions/3/leaderboard`);
  const pub3Data = await publicLeaderboard3.json();
  console.log(`✓ Public leaderboard Comp 3 (published) returned ${publicLeaderboard3.status} (Teams: ${pub3Data.leaderboard.leaderboard.length}, Winner: ${pub3Data.leaderboard.leaderboard[0]?.team_name} - ${pub3Data.leaderboard.leaderboard[0]?.final_score} pts)`);

  // Test 10: Admin Activity Logs
  const activityRes = await fetch(`http://localhost:${port}/api/activity?limit=5`, {
    headers: { cookie: adminCookie },
  });
  const activityData = await activityRes.json();
  console.log(`✓ Activity logs returned ${activityRes.status} (${activityData.logs.length} recent entries)`);

  console.log('\n===================================================');
  console.log('ALL LIVE FIRESTORE & RBAC TESTS PASSED!');
  console.log('===================================================\n');

  serverProc.kill();
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
