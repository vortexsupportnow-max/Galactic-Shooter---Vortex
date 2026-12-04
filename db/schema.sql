-- ============================================================
-- Galactic Shooter – Supabase (PostgreSQL) database
--
-- ONE SCRIPT FOR EVERYTHING. Paste the whole file into
-- Supabase → SQL Editor → New query and click Run.
--
--   • Idempotent: safe to run again after every update, on a new or an
--     existing project. It never deletes player data.
--   • Ends with the database locked down: only the backend's service-role
--     key can read or write. The public anon key gets nothing.
--
-- REQUIREMENT: the server must use SUPABASE_SERVICE_ROLE_KEY (Vercel env).
-- If /api/health then reports database "denied", the server is still on the
-- anon key: set SUPABASE_SERVICE_ROLE_KEY and redeploy.
--
-- This file replaces the old schema.sql + schema_roles.sql + schema_rls.sql.
-- ============================================================


-- ── 1. Tables ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS users (
  id                  BIGSERIAL PRIMARY KEY,
  nickname            TEXT UNIQUE NOT NULL,
  password_hash       TEXT NOT NULL,
  coins               INTEGER NOT NULL DEFAULT 0,
  gems                INTEGER NOT NULL DEFAULT 0,
  games_played        INTEGER NOT NULL DEFAULT 0,
  max_score           INTEGER NOT NULL DEFAULT 0,
  max_wave            INTEGER NOT NULL DEFAULT 0,
  last_wheel_spin_at  TIMESTAMPTZ,
  free_mystery_crates INTEGER NOT NULL DEFAULT 0,
  free_void_crates    INTEGER NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Columns added after the first release (no-ops when already present)
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_wheel_spin_at  TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS free_mystery_crates INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS free_void_crates    INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS equipped_skin       TEXT NOT NULL DEFAULT 'default';
ALTER TABLE users ADD COLUMN IF NOT EXISTS free_skin_crates    INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_current      INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_last_claim   DATE;
-- 'player' (default) or 'developer'; see the role helpers in section 3
ALTER TABLE users ADD COLUMN IF NOT EXISTS role                TEXT NOT NULL DEFAULT 'player';
-- bcrypt hash of the recovery code. Accounts have no email, so this is the only
-- self-service way back in. NULL for old accounts: issued at their next login.
ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_hash       TEXT;
-- Sessions: every login token carries this number. Bumping it (password change,
-- recovery, "esci da tutti i dispositivi") invalidates all older tokens at once.
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version       INTEGER NOT NULL DEFAULT 0;
-- Per-account login lockout (on top of the per-IP rate limit)
ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_logins       INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until        TIMESTAMPTZ;
-- Which version of the terms/privacy notice the player accepted, and when
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version       TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at   TIMESTAMPTZ;
-- The one run in progress: issued at game start, consumed by save-score
ALTER TABLE users ADD COLUMN IF NOT EXISTS run_id              TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS run_started_at      TIMESTAMPTZ;
-- WELCOME 2027 season: extra wheel spins, ability upgrade tokens, profile
-- badges, one-off event gifts and the 14-day season streak
ALTER TABLE users ADD COLUMN IF NOT EXISTS bonus_wheel_spins        INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS upgrade_tokens           INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS badges                   TEXT[]  NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS event_claims             TEXT[]  NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS season_streak            INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS season_streak_last       DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS season_streak_life_used  BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS season_streak_cycles     INTEGER NOT NULL DEFAULT 0;
-- Campaign progress (lib/campaign.js): { "stars": { "<levelId>": 1..3 } }
ALTER TABLE users ADD COLUMN IF NOT EXISTS campaign                 JSONB   NOT NULL DEFAULT '{}';

-- Every table below hangs off users with ON DELETE CASCADE, so deleting an
-- account removes all of the player's data in one statement.

CREATE TABLE IF NOT EXISTS user_abilities (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ability_id TEXT NOT NULL,
  level      INTEGER NOT NULL DEFAULT 1,
  UNIQUE(user_id, ability_id)
);

CREATE TABLE IF NOT EXISTS scores (
  id             BIGSERIAL PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nickname       TEXT NOT NULL,
  score          INTEGER NOT NULL,
  wave           INTEGER NOT NULL,
  enemies_killed INTEGER NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS achievements (
  id             BIGSERIAL PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  unlocked_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS user_skins (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skin_id    TEXT NOT NULL,
  UNIQUE(user_id, skin_id)
);

-- Season pass progress (pulsar earned, tiers claimed)
CREATE TABLE IF NOT EXISTS user_season_pass (
  id            BIGSERIAL PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  season_id     TEXT NOT NULL DEFAULT 'winter_2027',
  pulsar        INTEGER NOT NULL DEFAULT 0,
  claimed_tiers TEXT[] NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, season_id)
);

ALTER TABLE user_season_pass ALTER COLUMN season_id SET DEFAULT 'winter_2027';
-- Advent calendar boxes opened (1–19)
ALTER TABLE user_season_pass ADD COLUMN IF NOT EXISTS advent_opened INTEGER[] NOT NULL DEFAULT '{}';

-- Per-user progress on each season mission
CREATE TABLE IF NOT EXISTS user_mission_progress (
  id             BIGSERIAL PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mission_id     TEXT NOT NULL,
  progress       INTEGER NOT NULL DEFAULT 0,
  completed      BOOLEAN NOT NULL DEFAULT false,
  reward_claimed BOOLEAN NOT NULL DEFAULT false,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, mission_id)
);

CREATE TABLE IF NOT EXISTS boss_rush_scores (
  id              BIGSERIAL PRIMARY KEY,
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nickname        TEXT NOT NULL,
  bosses_defeated INTEGER NOT NULL DEFAULT 0,
  total_time_ms   BIGINT NOT NULL DEFAULT 0,
  score           INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS boss_rush_stats (
  id                  BIGSERIAL PRIMARY KEY,
  user_id             BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
  total_bosses_killed INTEGER NOT NULL DEFAULT 0,
  total_runs          INTEGER NOT NULL DEFAULT 0,
  no_ability_runs     INTEGER NOT NULL DEFAULT 0,
  no_hit_phase2_count INTEGER NOT NULL DEFAULT 0,
  fastest_boss_streak INTEGER NOT NULL DEFAULT 0,
  boss_kill_counts    JSONB NOT NULL DEFAULT '{}',
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ── 2. Indexes ──────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_users_nickname ON users(nickname);
-- Nicknames are the login identity and appear on the leaderboard: without this,
-- "Player" and "player" would be two accounts and impersonation would be trivial.
-- (If this fails, existing rows already collide: rename them, then re-run.)
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_nickname_lower ON users(LOWER(nickname));
CREATE INDEX IF NOT EXISTS idx_users_role                     ON users(role);
CREATE INDEX IF NOT EXISTS idx_scores_user_id                 ON scores(user_id);
CREATE INDEX IF NOT EXISTS idx_scores_score_desc              ON scores(score DESC);
CREATE INDEX IF NOT EXISTS idx_scores_wave_desc               ON scores(wave DESC);
CREATE INDEX IF NOT EXISTS idx_scores_created_at              ON scores(created_at);
CREATE INDEX IF NOT EXISTS idx_user_abilities_user_id         ON user_abilities(user_id);
CREATE INDEX IF NOT EXISTS idx_achievements_user_id           ON achievements(user_id);
CREATE INDEX IF NOT EXISTS idx_user_skins_user_id             ON user_skins(user_id);
CREATE INDEX IF NOT EXISTS idx_user_season_pass_user_id       ON user_season_pass(user_id);
CREATE INDEX IF NOT EXISTS idx_user_mission_progress_user_id  ON user_mission_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_boss_rush_scores_user_id       ON boss_rush_scores(user_id);
CREATE INDEX IF NOT EXISTS idx_boss_rush_scores_bosses_desc   ON boss_rush_scores(bosses_defeated DESC);
CREATE INDEX IF NOT EXISTS idx_boss_rush_stats_user_id        ON boss_rush_stats(user_id);


-- ── 3. Functions ────────────────────────────────────────────

-- Leaderboard: best score entry per user, ordered by score DESC
CREATE OR REPLACE FUNCTION get_score_leaderboard(filter_date TIMESTAMPTZ DEFAULT NULL)
RETURNS TABLE(
  nickname       TEXT,
  score          INTEGER,
  wave           INTEGER,
  enemies_killed INTEGER,
  created_at     TIMESTAMPTZ,
  user_id        BIGINT
) LANGUAGE sql STABLE AS $$
  SELECT nickname, score, wave, enemies_killed, created_at, user_id
  FROM (
    SELECT DISTINCT ON (s.user_id)
      s.nickname, s.score, s.wave, s.enemies_killed, s.created_at, s.user_id
    FROM scores s
    WHERE (filter_date IS NULL OR s.created_at >= filter_date)
    ORDER BY s.user_id, s.score DESC
  ) best
  ORDER BY score DESC
  LIMIT 100;
$$;

-- Leaderboard: best wave entry per user, ordered by wave DESC
CREATE OR REPLACE FUNCTION get_wave_leaderboard(filter_date TIMESTAMPTZ DEFAULT NULL)
RETURNS TABLE(
  nickname       TEXT,
  wave           INTEGER,
  score          INTEGER,
  enemies_killed INTEGER,
  created_at     TIMESTAMPTZ,
  user_id        BIGINT
) LANGUAGE sql STABLE AS $$
  SELECT nickname, wave, score, enemies_killed, created_at, user_id
  FROM (
    SELECT DISTINCT ON (s.user_id)
      s.nickname, s.wave, s.score, s.enemies_killed, s.created_at, s.user_id
    FROM scores s
    WHERE (filter_date IS NULL OR s.created_at >= filter_date)
    ORDER BY s.user_id, s.wave DESC
  ) best
  ORDER BY wave DESC
  LIMIT 100;
$$;

-- Leaderboard: best boss rush run per user (most bosses, then fastest time)
CREATE OR REPLACE FUNCTION get_boss_rush_leaderboard()
RETURNS TABLE(
  nickname        TEXT,
  bosses_defeated INTEGER,
  total_time_ms   BIGINT,
  score           INTEGER,
  created_at      TIMESTAMPTZ,
  user_id         BIGINT
) LANGUAGE sql STABLE AS $$
  SELECT nickname, bosses_defeated, total_time_ms, score, created_at, user_id
  FROM (
    SELECT DISTINCT ON (s.user_id)
      s.nickname, s.bosses_defeated, s.total_time_ms, s.score, s.created_at, s.user_id
    FROM boss_rush_scores s
    ORDER BY s.user_id, s.bosses_defeated DESC, s.total_time_ms ASC
  ) best
  ORDER BY bosses_defeated DESC, total_time_ms ASC
  LIMIT 100;
$$;

-- Idempotent achievement unlock
CREATE OR REPLACE FUNCTION unlock_achievement(p_user_id BIGINT, p_achievement_id TEXT)
RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO achievements (user_id, achievement_id)
  VALUES (p_user_id, p_achievement_id)
  ON CONFLICT (user_id, achievement_id) DO NOTHING;
$$;

-- Keep only the top `p_keep` scores per user. Called by the backend after every
-- game save, so each player's row count in `scores` stays capped.
CREATE OR REPLACE FUNCTION trim_user_scores(p_user_id BIGINT, p_keep INTEGER DEFAULT 10)
RETURNS VOID LANGUAGE sql AS $$
  DELETE FROM scores
  WHERE user_id = p_user_id
    AND id IN (
      SELECT id
      FROM (
        SELECT id, ROW_NUMBER() OVER (ORDER BY score DESC) AS rn
        FROM scores
        WHERE user_id = p_user_id
      ) ranked
      WHERE rn > p_keep
    );
$$;

-- Maintenance (run by hand or via pg_cron, not by the backend): delete score
-- rows older than `older_than_days`, always keeping each user's all-time best.
-- Returns the number of rows deleted.  Usage: SELECT cleanup_old_scores(60);
CREATE OR REPLACE FUNCTION cleanup_old_scores(older_than_days INTEGER DEFAULT 60)
RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  WITH protected AS (
    SELECT DISTINCT ON (user_id) id
    FROM scores
    ORDER BY user_id, score DESC
  )
  DELETE FROM scores
  WHERE created_at < NOW() - (older_than_days || ' days')::INTERVAL
    AND id NOT IN (SELECT id FROM protected);
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

-- Role management, for the SQL Editor only (never reachable over the API, see
-- section 4).  Usage: SELECT promote_to_developer('Nickname');
CREATE OR REPLACE FUNCTION set_user_role(p_user_id BIGINT, p_role TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF p_role NOT IN ('player', 'developer') THEN
    RAISE EXCEPTION 'Invalid role: %. Must be "player" or "developer".', p_role;
  END IF;
  UPDATE users SET role = p_role WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User with id % not found.', p_user_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION promote_to_developer(p_nickname TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  UPDATE users SET role = 'developer' WHERE nickname = p_nickname;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User "%" not found.', p_nickname;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION demote_to_player(p_nickname TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  UPDATE users SET role = 'player' WHERE nickname = p_nickname;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User "%" not found.', p_nickname;
  END IF;
END;
$$;


-- ── 4. Lockdown: only the backend (service_role) gets in ────
-- The Supabase anon key is public by design. Without this section, anyone with
-- the project URL + anon key could bypass the API, read password hashes, edit
-- balances and call promote_to_developer() on themselves.
-- RLS on with no policies = anon/authenticated denied; service_role bypasses RLS.

-- Policies from older versions of this script that let everyone in
DROP POLICY IF EXISTS "backend_all" ON users;
DROP POLICY IF EXISTS "backend_all" ON user_abilities;
DROP POLICY IF EXISTS "backend_all" ON scores;
DROP POLICY IF EXISTS "backend_all" ON achievements;
DROP POLICY IF EXISTS "backend_all" ON user_skins;
DROP POLICY IF EXISTS "backend_all" ON user_season_pass;
DROP POLICY IF EXISTS "backend_all" ON user_mission_progress;
DROP POLICY IF EXISTS "backend_all" ON boss_rush_scores;
DROP POLICY IF EXISTS "backend_all" ON boss_rush_stats;

ALTER TABLE users                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_abilities        ENABLE ROW LEVEL SECURITY;
ALTER TABLE scores                ENABLE ROW LEVEL SECURITY;
ALTER TABLE achievements          ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_skins            ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_season_pass      ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_mission_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE boss_rush_scores      ENABLE ROW LEVEL SECURITY;
ALTER TABLE boss_rush_stats       ENABLE ROW LEVEL SECURITY;

-- Also for the table owner, so nothing slips through via ownership
ALTER TABLE users                 FORCE ROW LEVEL SECURITY;
ALTER TABLE user_abilities        FORCE ROW LEVEL SECURITY;
ALTER TABLE scores                FORCE ROW LEVEL SECURITY;
ALTER TABLE achievements          FORCE ROW LEVEL SECURITY;
ALTER TABLE user_skins            FORCE ROW LEVEL SECURITY;
ALTER TABLE user_season_pass      FORCE ROW LEVEL SECURITY;
ALTER TABLE user_mission_progress FORCE ROW LEVEL SECURITY;
ALTER TABLE boss_rush_scores      FORCE ROW LEVEL SECURITY;
ALTER TABLE boss_rush_stats       FORCE ROW LEVEL SECURITY;

-- No direct table access for the public API roles (defence in depth)
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;

-- PostgREST exposes every function in `public` as an RPC. PUBLIC is included on
-- purpose: Postgres grants EXECUTE to PUBLIC on every new function and anon
-- inherits it, so without this the next function you add would be callable.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated, PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;

-- Role management: SQL Editor only, not even the backend can call it
REVOKE ALL ON FUNCTION set_user_role(BIGINT, TEXT)  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION promote_to_developer(TEXT)   FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION demote_to_player(TEXT)       FROM PUBLIC, anon, authenticated, service_role;

-- The five RPCs the backend calls
GRANT EXECUTE ON FUNCTION get_score_leaderboard(TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION get_wave_leaderboard(TIMESTAMPTZ)  TO service_role;
GRANT EXECUTE ON FUNCTION get_boss_rush_leaderboard()        TO service_role;
GRANT EXECUTE ON FUNCTION unlock_achievement(BIGINT, TEXT)   TO service_role;
GRANT EXECUTE ON FUNCTION trim_user_scores(BIGINT, INTEGER)  TO service_role;


-- ── 5. Check (run separately after the script) ──────────────
-- Every table should show rls_enabled = true and policies = 0:
--
--   SELECT c.relname AS table_name,
--          c.relrowsecurity AS rls_enabled,
--          (SELECT count(*) FROM pg_policies p
--             WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies
--   FROM pg_class c
--   JOIN pg_namespace n ON n.oid = c.relnamespace
--   WHERE n.nspname = 'public' AND c.relkind = 'r'
--   ORDER BY c.relname;
