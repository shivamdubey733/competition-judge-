# COMPETITION JUDGE – Smart Evaluation System

A full-stack, enterprise-grade web application engineered for organizations, universities, hackathon organizers, and evaluation committees to conduct multi-judge competitions with independent blind scoring, automated real-time rankings, podium visualizations, and governance controls.

---

## 🌟 Key Highlights & Capabilities

- **Role-Based Access Control (RBAC):** Dedicated, secure dashboards and navigation for **Admins** and **Judges**, plus an open **Public Results Portal**.
- **Blind & Confidential Judging:** Independent evaluators enter marks for assigned competitions without seeing peer evaluations, ensuring unbiased scoring.
- **Dynamic Judging Rubrics:** Administrators configure custom evaluation criteria with custom maximum marks per competition. Total maximum scores calculate automatically.
- **Live Spreadsheet-Style Evaluation:** Judges enter scores directly in an intuitive table with real-time numeric validation against maximum marks, auto-summed row totals, and qualitative feedback fields.
- **Draft & Final Submission States:** Judges can incrementally save progress as drafts and formally submit evaluations. Submissions are locked with cryptographic session protection and can only be reopened by an administrator.
- **Automated Score Aggregation & Ranking:** Final scores sum automatically across all submitted judges ($Final = \sum Judge_i$). Handles ties with equal ranks and flags provisional rankings if evaluations are still pending.
- **Results & Podium Dashboard:** Features an Olympic-style animated podium (1st Gold, 2nd Silver, 3rd Bronze) with celebratory confetti, full leaderboard breakdowns, and 1-click export to **PDF**, **Excel (.xlsx)**, and **Print**.
- **Administrator Governance & Audit Trail:** Admins can finalize/lock competitions, publish/unpublish results to the public, reopen evaluations with logged reasons, and inspect complete activity logs.

---

## 🏗️ Architecture & Technology Stack

| Layer | Technology | Description |
|---|---|---|
| **Frontend** | [Next.js 14 (App Router)](https://nextjs.org/) + [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) | Server and client components with reactive state |
| **Styling** | [Tailwind CSS](https://tailwindcss.com/) | Premium SaaS design (Navy Blue `#0F172A`, Slate, Emerald, Amber) |
| **Icons & Effects** | [Lucide React](https://lucide.dev/) + [canvas-confetti](https://www.npmjs.com/package/canvas-confetti) | Micro-interactions and icons |
| **Reporting & Exports** | [jsPDF](https://github.com/parallax/jsPDF) + [jspdf-autotable](https://github.com/simonbengtsson/jsPDF-AutoTable) + [SheetJS (xlsx)](https://sheetjs.com/) | Client-side branded PDF and Excel generation |
| **Local Database Engine** | Native Node.js `node:sqlite` (SQLite 3 WAL mode) | Zero-setup, instant local persistence in `data/competition_judge.db` |
| **Production Cloud Database** | [Supabase PostgreSQL](https://supabase.com/) | Complete relational schema with RLS policies in `supabase_schema.sql` |
| **Authentication** | HMAC-SHA256 Signed Session Cookies | Secure, role-verified, tamper-proof session tokens |

---

## 🗄️ Relational Database Structure

The system is built on a 10-table relational schema:

1. `users`: System users with hashed passwords, usernames, emails, and roles (`admin`, `judge`).
2. `competitions`: Competitions with dates, venues, status (`Upcoming`, `Active`, `Completed`), and publish/finalize flags.
3. `teams`: Participating teams with names, unique registration numbers, and descriptions.
4. `judges`: Evaluator profiles with affiliations, bios, and user foreign key.
5. `competition_judges`: Junction table linking assigned judges to specific competitions.
6. `judging_criteria`: Rubric definitions (name, rubric description, maximum marks, order index) per competition.
7. `evaluations`: Evaluator submissions per team/competition with status (`draft`, `submitted`), feedback, and total score.
8. `evaluation_scores`: Breakdown of marks awarded per judging criterion for each evaluation.
9. `team_members`: Roster of team members, roles, and contacts per team.
10. `activity_logs`: Immutable audit trail of administrative actions, score submissions, and status changes.

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- **Node.js**: v18.17.0 or higher (Node 22+ or 24 recommended)
- **npm** or **pnpm**

### 2. Installation
```bash
# Navigate to the project directory
cd competition-judge

# Install dependencies
npm install
```

### 3. Run the Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. The SQLite database is automatically initialized and seeded with realistic sample competitions, judges, and scorecards!

### 4. Build for Production
```bash
npm run build
npm start
```

---

## 🔑 Default Login Credentials

The application includes pre-configured seed accounts for immediate testing:

### Administrator Account
- **Username / Email:** `admin` or `admin@competitionjudge.com`
- **Password:** `admin123`
- **Dashboard:** `/admin`

### Judge Accounts
| Judge Name | Username | Email | Password |
|---|---|---|---|
| Dr. Sarah Jenkins | `judge_sarah` | `sarah.jenkins@evaluations.org` | `judge123` |
| Prof. Michael Chen | `judge_michael` | `m.chen@evaluations.org` | `judge123` |
| Dr. Priya Sharma | `judge_priya` | `priya.sharma@evaluations.org` | `judge123` |

All judge portals are accessible at `/judge`.

---

## 📖 Feature Guide & Workflows

### 1. Admin Portal (`/admin`)
- **Dashboard Overview:** Real-time statistics on total competitions, active tournaments, completed events, registered teams, provisioned judges, and an activity log feed.
- **Competition Hub (`/admin/competitions/[id]`):**
  - **Overview Tab:** Edit competition details, dates, venues, team limits, and status (`Upcoming`, `Active`, `Completed`).
  - **Teams Tab:** Manually register teams, assign team registration IDs, add member rosters, edit team details, or remove teams.
  - **Judges Panel Tab:** Assign or unassign registered judges to the competition panel with 1 click.
  - **Criteria Tab:** Add unlimited custom judging criteria (e.g., *Innovation*, *Technical Implementation*, *Presentation*), set maximum marks, and watch total max marks calculate automatically.
  - **Live Scoring Matrix Tab:** View an all-in-one matrix of all judges' scores for all teams in real time.
- **Manage Judges (`/admin/judges`):**
  - Create new judge accounts with automated secure password generation and 1-click clipboard copy.
  - Assign judges to competitions during or after creation.
  - Activate or deactivate judge accounts instantly.
  - Reset judge passwords on demand.
- **Audit Trail (`/admin/activity`):** Filter and search activity events by competition, action type, or user.

### 2. Judge Evaluation Interface (`/judge`)
- **Assigned Competitions:** Judges see only the competitions to which they have been explicitly assigned.
- **Evaluation Sheet (`/judge/competitions/[id]/evaluate`):**
  - Displays all participating teams in a responsive table.
  - Numerical inputs for each criterion with immediate validation (cannot exceed max marks).
  - Row total updates in real-time as marks are keyed in.
  - Expandable remarks/feedback field for qualitative comments.
  - **Save Draft:** Saves progress without locking scores.
  - **Submit Evaluation:** Finalizes and locks scores with a confirmation prompt.
  - Evaluators cannot see other judges' marks.
  - Scores lock upon submission; revisions require admin reopening.

### 3. Dedicated Results & Leaderboard (`/admin/competitions/[id]/results`)
- **Leaderboard:** Ranks teams from highest to lowest based on combined judge scores ($Final = \sum Judge_i$).
- **Tie Handling:** Automatically detects equal final scores and assigns equal ranks.
- **Provisional Indicator:** Clearly flags results as **PROVISIONAL** if any assigned judges have pending evaluations.
- **Winners Podium:** Celebratory 1st (Gold Trophy), 2nd (Silver Medal), and 3rd (Bronze Medal) display with confetti.
- **Exporting & Printing:**
  - **Export PDF:** Creates an official, high-resolution scorecard PDF using `jspdf` and `jspdf-autotable`.
  - **Export Excel:** Downloads a structured `.xlsx` workbook containing the leaderboard and criteria sheets.
  - **Print:** Opens a clean print-optimized view.
- **Reopen Evaluation:** Click "Reopen" on any judge's score cell to unlock their sheet for revision (logs the reason in audit trail).
- **Publish to Public:** Toggle button to make the leaderboard publicly accessible on `/public/[id]`.

### 4. Public Results Portal (`/public`)
- Open to all event attendees, students, and guests without logging in.
- Shows all published and completed competitions with winner showcases.
- Dedicated view (`/public/[id]`) showing the certified winners podium, complete leaderboard, and PDF export options.
- Strictly excludes judge personal accounts, passwords, private feedback, or administrative actions.

---

## 🗄️ Supabase PostgreSQL Deployment

To deploy this application with a cloud Supabase PostgreSQL database:

1. Create a project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase dashboard.
3. Open [`supabase_schema.sql`](file:///C:/Users/Shivam%20dubey/Downloads/SHIVAM%20DUBEY/PROJECTS/competition-judge/supabase_schema.sql) from this repository, copy its contents, and execute it in the SQL Editor.
4. Set the following environment variables in `.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SESSION_SECRET=your-random-32-byte-hex-string
```

---

## 🛡️ Security & Integrity

- **Cryptographic Signatures:** Sessions are signed with HMAC-SHA256 to prevent client-side privilege escalation.
- **Server-Side Validation:** All criteria limits and submission locks are enforced on the API layer (`/api/judge/evaluations`).
- **Role Verification:** Middleware and route helpers verify active account status before granting access.
- **Audit Logging:** Every administrative override, judge creation, evaluation submission, and reopen request is stored with timestamp and user ID.
