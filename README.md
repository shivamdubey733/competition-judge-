# COMPETITION JUDGE – Smart Evaluation System

A full-stack, responsive competition judging and scoring management platform built with **Next.js 14 (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, and **Google Cloud Firestore**.

Designed for colleges, universities, hackathon organizers, and event committees to run multi-judge competitions with **independent blind scoring**, **automatic real-time rankings**, **podium displays**, **PDF/Excel exports**, and **full administrative governance**.

---

## Features

### Admin Portal (`/admin`)
- **Dashboard Overview:** Live counts of competitions (active, upcoming, completed), registered teams, provisioned judges, submitted evaluations, and recent activity logs.
- **Competition Management (`/admin/competitions/[id]`):** Create, edit, start/close, finalize/lock, and publish/unpublish competitions.
- **Team & Roster Management:** Add/edit/remove teams with registration IDs, project descriptions, and member rosters.
- **Judge Management (`/admin/judges`):** Create judge accounts with unique usernames and generated temporary passwords, edit profiles, activate/deactivate accounts, reset passwords, and assign judges to competitions.
- **Custom Judging Criteria:** Configure unlimited weighted criteria per competition with automatic total max-mark calculation.
- **Live Scoring Matrix & Results (`/admin/competitions/[id]/results`):** View all judge scores, reopen submitted evaluations for revisions (audited), handle tied scores automatically, flag provisional rankings, and export official **PDF** / **Excel (.xlsx)** / **Print** reports.
- **Audit Trail (`/admin/activity`):** Searchable, filterable log of logins, competition changes, score submissions, and admin overrides.

### Judge Portal (`/judge`)
- **Isolated Dashboard:** Judges see only the competitions assigned to them, along with completion progress and pending counts.
- **Blind Evaluation Interface (`/judge/competitions/[id]/evaluate`):** Direct spreadsheet-style marks entry with real-time validation against max marks, live auto-totaling, optional qualitative feedback, **Save Draft**, and locked **Submit Evaluation** states.
- **Blind Judging Enforced:** Judges cannot see peer scores or unpublished leaderboards.

### Public Results Portal (`/public` & `/public/[id]`)
- Open, login-free showcase for published and completed competitions.
- Displays winners podium, final rankings, combined scores, and PDF/Excel export options without exposing judge accounts, credentials, draft scores, or private feedback.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS |
| Backend | Next.js Server Route Handlers (`/api/**`) |
| Database | Google Cloud Firestore (via `firebase-admin` v14) |
| Authentication | PBKDF2-SHA512 salted password hashes + HMAC-SHA256 signed `HttpOnly` session cookies |
| Exports & UI | `lucide-react`, `jspdf`, `jspdf-autotable`, `xlsx`, `canvas-confetti` |

---

## Firestore Collections

All data is stored in **Cloud Firestore** and accessed exclusively through authenticated server-side API routes (`firestore.rules` denies direct browser access):

1. `users` — Admin and judge accounts (salted PBKDF2-SHA512 password hashes, roles, active flag)
2. `judges` — Judge profile metadata linked to `users`
3. `competitions` — Event details, status, finalize/publish flags
4. `teams` — Registered teams per competition
5. `team_members` — Member rosters linked to `teams`
6. `judging_criteria` — Weighted rubric criteria per competition
7. `competition_judges` — Judge-to-competition assignments (unique per pair)
8. `evaluations` — Draft/submitted evaluation records (unique per competition + team + judge)
9. `evaluation_scores` — Per-criterion marks for each evaluation
10. `activity_logs` — Audit trail of administrative and judging events
11. `_counters` — Atomic auto-increment ID counters

---

## Local Setup

### 1. Clone & Install
```bash
git clone https://github.com/shivamdubey733/competition-judge-.git
cd competition-judge-
npm install
```

### 2. Configure Firebase (Free Spark Plan)
1. Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Firestore** (Standard edition, **Start in production mode** so `allow read, write: if false;` is active).
3. Register a Web app (`</>`) to get your `NEXT_PUBLIC_FIREBASE_*` config values.
4. Go to **Settings → Project settings → Service accounts** → **Generate new private key**, and save the downloaded file locally as `firebase-service-account.json` *(git-ignored — never commit it!)*.

### 3. Set Environment Variables
Copy `.env.local.example` to `.env.local` and fill in your values:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=

# Local dev: path to service account JSON (do NOT commit this file)
FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json

# Production (e.g. Vercel): paste these two fields from the JSON instead of uploading the file
# FIREBASE_CLIENT_EMAIL=
# FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
SESSION_SECRET=
COOKIE_SECURE=false

# Gmail SMTP for 6-digit Admin Email OTP (2FA)
# Create a 16-letter App Password at https://myaccount.google.com/apppasswords
SMTP_EMAIL=
SMTP_APP_PASSWORD=
```

### 4. Run Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

To initialize a fresh Firestore database with only the initial admin account (zero test competitions, judges, teams, or scores), send a `POST` request to `/api/seed` (once any user exists, `/api/seed` is locked to authenticated admins only).

Optional env vars for initial admin creation:
```env
INITIAL_ADMIN_USERNAME=admin
INITIAL_ADMIN_EMAIL=admin@competitionjudge.com
INITIAL_ADMIN_PASSWORD=your-strong-password
```

---

## Initial Admin Login

| Role | Default Username | Default Password | Route |
|---|---|---|---|
| **Admin** | `admin` | `admin123` | `/admin` |

> **Important:** Change the default admin password (or set `INITIAL_ADMIN_PASSWORD` before initializing) before handing the app over to a client. All judges, competitions, teams, and criteria are created directly from the Admin Dashboard.

---

## Deploying Online (Recommended: Vercel)

> **Note:** GitHub Pages only hosts static sites and cannot run Next.js server API routes (`/api/**`) or `firebase-admin`. Connect this GitHub repository to **Vercel** (free tier) to deploy the full-stack app:

1. Push your code to GitHub.
2. Go to [vercel.com](https://vercel.com) → **Add New Project** → import `shivamdubey733/competition-judge-`.
3. Add all environment variables from `.env.local.example` under **Project Settings → Environment Variables**:
   - All `NEXT_PUBLIC_FIREBASE_*` keys
   - `FIREBASE_CLIENT_EMAIL` (from your service account JSON)
   - `FIREBASE_PRIVATE_KEY` (keep `\n` newlines intact)
   - `SESSION_SECRET` (random 32+ byte hex string)
   - `COOKIE_SECURE=true`
4. Click **Deploy**. Every push to GitHub automatically redeploys the live site.

---

## Security Architecture

- `firestore.rules` blocks all direct client reads/writes (`allow read, write: if false;`).
- All sensitive operations run server-side through Next.js API routes verified with HMAC-SHA256 signed `HttpOnly` cookies.
- Passwords use PBKDF2-SHA512 with 100,000 iterations and unique 16-byte random salts.
- Role-based access control (RBAC) and blind judging checks run on every protected API endpoint.
- Secrets (`.env*.local` and `firebase-service-account.json`) are strictly excluded via `.gitignore`.
- `POST /api/seed` is locked to admins once the database is initialized.
