-- ==============================================================================
-- COMPETITION JUDGE: SMART EVALUATION SYSTEM
-- Relational Database Schema & Row-Level Security (RLS) Policies
-- Compatible with Supabase PostgreSQL & Standard PostgreSQL
-- ==============================================================================

-- Enable UUID extension if needed
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. USERS TABLE
CREATE TABLE IF NOT EXISTS public.users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'judge')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. COMPETITIONS TABLE
CREATE TABLE IF NOT EXISTS public.competitions (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    event_date DATE NOT NULL,
    venue VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Upcoming' CHECK (status IN ('Upcoming', 'Active', 'Completed')),
    max_teams INTEGER NOT NULL DEFAULT 10,
    max_judges INTEGER NOT NULL DEFAULT 5,
    is_results_published BOOLEAN NOT NULL DEFAULT FALSE,
    is_finalized BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. TEAMS TABLE
CREATE TABLE IF NOT EXISTS public.teams (
    id BIGSERIAL PRIMARY KEY,
    competition_id BIGINT NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    reg_number VARCHAR(50) NOT NULL,
    description TEXT,
    contact_email VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. JUDGES TABLE
CREATE TABLE IF NOT EXISTS public.judges (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    bio TEXT,
    organization VARCHAR(255),
    phone VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. COMPETITION_JUDGES JUNCTION TABLE
CREATE TABLE IF NOT EXISTS public.competition_judges (
    id BIGSERIAL PRIMARY KEY,
    competition_id BIGINT NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
    judge_id BIGINT NOT NULL REFERENCES public.judges(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_comp_judge UNIQUE (competition_id, judge_id)
);

-- 6. JUDGING_CRITERIA TABLE
CREATE TABLE IF NOT EXISTS public.judging_criteria (
    id BIGSERIAL PRIMARY KEY,
    competition_id BIGINT NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    max_marks NUMERIC(5,2) NOT NULL CHECK (max_marks > 0),
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. EVALUATIONS TABLE
CREATE TABLE IF NOT EXISTS public.evaluations (
    id BIGSERIAL PRIMARY KEY,
    competition_id BIGINT NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
    team_id BIGINT NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
    judge_id BIGINT NOT NULL REFERENCES public.judges(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted')),
    feedback TEXT,
    total_score NUMERIC(6,2) NOT NULL DEFAULT 0,
    submitted_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_comp_team_judge UNIQUE (competition_id, team_id, judge_id)
);

-- 8. EVALUATION_SCORES TABLE
CREATE TABLE IF NOT EXISTS public.evaluation_scores (
    id BIGSERIAL PRIMARY KEY,
    evaluation_id BIGINT NOT NULL REFERENCES public.evaluations(id) ON DELETE CASCADE,
    criterion_id BIGINT NOT NULL REFERENCES public.judging_criteria(id) ON DELETE CASCADE,
    score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (score >= 0),
    CONSTRAINT uq_eval_criterion UNIQUE (evaluation_id, criterion_id)
);

-- 9. TEAM_MEMBERS TABLE
CREATE TABLE IF NOT EXISTS public.team_members (
    id BIGSERIAL PRIMARY KEY,
    team_id BIGINT NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    role VARCHAR(100),
    email VARCHAR(255),
    phone VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. ACTIVITY_LOGS TABLE
CREATE TABLE IF NOT EXISTS public.activity_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES public.users(id) ON DELETE SET NULL,
    user_name VARCHAR(150) NOT NULL,
    action VARCHAR(100) NOT NULL,
    details TEXT,
    competition_id BIGINT REFERENCES public.competitions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- INDEXES FOR MAXIMUM QUERY PERFORMANCE
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_teams_competition ON public.teams(competition_id);
CREATE INDEX IF NOT EXISTS idx_comp_judges_comp ON public.competition_judges(competition_id);
CREATE INDEX IF NOT EXISTS idx_comp_judges_judge ON public.competition_judges(judge_id);
CREATE INDEX IF NOT EXISTS idx_criteria_comp ON public.judging_criteria(competition_id);
CREATE INDEX IF NOT EXISTS idx_eval_lookup ON public.evaluations(competition_id, team_id, judge_id);
CREATE INDEX IF NOT EXISTS idx_eval_scores_eval ON public.evaluation_scores(evaluation_id);
CREATE INDEX IF NOT EXISTS idx_team_members_team ON public.team_members(team_id);
CREATE INDEX IF NOT EXISTS idx_activity_comp ON public.activity_logs(competition_id);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.judges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_judges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.judging_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- 1. Competitions: Viewable by anyone if published/completed, otherwise admins and assigned judges
CREATE POLICY "Public can view published competitions" ON public.competitions
    FOR SELECT USING (is_results_published = TRUE OR status = 'Completed');

-- 2. Teams: Viewable if competition is viewable
CREATE POLICY "Public can view teams for published competitions" ON public.teams
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.competitions c 
            WHERE c.id = teams.competition_id AND (c.is_results_published = TRUE OR c.status = 'Completed')
        )
    );

-- 3. Evaluations: Judges can only view & edit their own evaluations; Admins can view all
CREATE POLICY "Judges can view only own evaluations" ON public.evaluations
    FOR SELECT USING (
        judge_id IN (SELECT id FROM public.judges WHERE user_id = auth.uid()::bigint)
    );

CREATE POLICY "Judges can insert and update their own draft evaluations" ON public.evaluations
    FOR ALL USING (
        judge_id IN (SELECT id FROM public.judges WHERE user_id = auth.uid()::bigint)
        AND status = 'draft'
    );

-- 4. Evaluation scores: Judges only access scores for their evaluations
CREATE POLICY "Judges can manage scores for own evaluations" ON public.evaluation_scores
    FOR ALL USING (
        evaluation_id IN (
            SELECT id FROM public.evaluations 
            WHERE judge_id IN (SELECT id FROM public.judges WHERE user_id = auth.uid()::bigint)
        )
    );

-- ==============================================================================
-- INITIAL SEED DATA (OPTIONAL / TESTING)
-- Default passwords:
-- Admin: admin / admin123
-- Judges: judge_sarah, judge_michael, judge_priya / judge123
-- ==============================================================================

-- Admin user (sha256 hash of admin123 with competition_judge salt)
INSERT INTO public.users (username, email, password_hash, full_name, role, is_active)
VALUES ('admin', 'admin@competitionjudge.com', 'a6b328198f62f83196f30e6209d020d911b3393be6651cf152ea3ccfa5776092', 'Chief Admin Officer', 'admin', TRUE)
ON CONFLICT (username) DO NOTHING;

-- Judges users
INSERT INTO public.users (username, email, password_hash, full_name, role, is_active)
VALUES 
    ('judge_sarah', 'sarah.jenkins@evaluations.org', '716a5efdf79bb945d8b8e0e6435b6d5f7c32bf14fc1450a80e1a16616a9eec4b', 'Dr. Sarah Jenkins', 'judge', TRUE),
    ('judge_michael', 'm.chen@evaluations.org', '716a5efdf79bb945d8b8e0e6435b6d5f7c32bf14fc1450a80e1a16616a9eec4b', 'Prof. Michael Chen', 'judge', TRUE),
    ('judge_priya', 'priya.sharma@evaluations.org', '716a5efdf79bb945d8b8e0e6435b6d5f7c32bf14fc1450a80e1a16616a9eec4b', 'Dr. Priya Sharma', 'judge', TRUE)
ON CONFLICT (username) DO NOTHING;

-- Judge Profiles
INSERT INTO public.judges (user_id, bio, organization, phone)
SELECT id, 'Senior AI & Robotics Research Director with 15+ years of experience.', 'National Institute of Tech', '+1 (555) 345-6789'
FROM public.users WHERE username = 'judge_sarah'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.judges (user_id, bio, organization, phone)
SELECT id, 'Principal Software Architect specializing in cloud infrastructure.', 'Vertex Cloud Systems', '+1 (555) 456-7890'
FROM public.users WHERE username = 'judge_michael'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.judges (user_id, bio, organization, phone)
SELECT id, 'Director of Innovation & Venture Partner.', 'Horizon Innovations Lab', '+1 (555) 567-8901'
FROM public.users WHERE username = 'judge_priya'
ON CONFLICT (user_id) DO NOTHING;

