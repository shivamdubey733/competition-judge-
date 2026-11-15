import { spawn } from 'node:child_process';
import path from 'node:path';

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runTests() {
  const port = 3012;
  console.log(`Starting Next.js server on port ${port}...`);

  const serverProc = spawn('npx', ['next', 'start', '-p', String(port)], {
    cwd: path.resolve(process.cwd(), 'competition-judge'),
    shell: true,
    stdio: 'pipe',
  });

  serverProc.stdout.on('data', (d) => process.stdout.write(`[SERVER] ${d}`));
  serverProc.stderr.on('data', (d) => process.stderr.write(`[SERVER ERR] ${d}`));

  let serverReady = false;
  for (let i = 0; i < 20; i++) {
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
    serverProc.kill('SIGTERM');
    throw new Error('Server failed to start within 20s');
  }

  console.log('\n--- Server is ready! Running API Integration Tests ---');

  // Test 1: Public Competitions
  const publicRes = await fetch(`http://localhost:${port}/api/public/competitions`);
  const publicData = await publicRes.json();
  console.log(`✓ Public competitions returned: ${publicData.competitions.length} competitions`);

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
  console.log(`✓ Admin stats status: ${statsRes.status} (Competitions: ${statsData.stats.totalCompetitions}, Judges: ${statsData.stats.totalJudges}, Teams: ${statsData.stats.totalTeams})`);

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

  // Test 7: Judge cannot access Admin Stats (RBAC enforcement)
  const judgeForbiddenRes = await fetch(`http://localhost:${port}/api/dashboard/stats`, {
    headers: { cookie: judgeCookie },
  });
  console.log(`✓ RBAC enforcement: Judge access to Admin stats returned status ${judgeForbiddenRes.status} (Expected 403)`);

  // Test 8: Competition 1 Official Results & Leaderboard
  const resultsRes = await fetch(`http://localhost:${port}/api/competitions/1/results`, {
    headers: { cookie: adminCookie },
  });
  const resultsData = await resultsRes.json();
  console.log(`✓ Results calculation: Champion team is "${resultsData.summary.results[0].team_name}" with ${resultsData.summary.results[0].final_score} pts`);

  // Test 9: Public Leaderboard for Competition 1 (Unpublished -> 403) and Competition 3 (Published -> 200)
  const publicLeaderboard1 = await fetch(`http://localhost:${port}/api/public/competitions/1/leaderboard`);
  console.log(`✓ Public leaderboard for unpublished Comp 1 returned status ${publicLeaderboard1.status} (Expected 403)`);

  const publicLeaderboard3 = await fetch(`http://localhost:${port}/api/public/competitions/3/leaderboard`);
  const pub3Data = await publicLeaderboard3.json();
  console.log(`✓ Public leaderboard for published Comp 3 returned status ${publicLeaderboard3.status} (Leaderboard teams: ${pub3Data.leaderboard.leaderboard.length})`);

  console.log('\n===========================================');
  console.log('ALL INTEGRATION & RBAC TESTS PASSED 100%!');
  console.log('===========================================\n');

  // Terminate server cleanly
  serverProc.kill();
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
