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
-- Last login / app start. Existing rows get NOW() when the column is added, so
-- the 24-month inactivity purge (lib/inactivity.js) starts counting from then.
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at             TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE INDEX IF NOT EXISTS idx_users_last_seen_at ON users(last_seen_at);
-- Guest accounts ("GIOCA SUBITO", no nickname/password chosen yet): left out of
-- every public leaderboard, deleted after 30 days unused, turned into a normal
-- account by POST /auth/claim-guest (same row, so progress is kept).
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_guest                 BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_users_is_guest ON users(is_guest) WHERE is_guest;
-- The last saved classic run, so "batti il mio record" can share it later
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_run                 JSONB;
-- "Scheda pilota": cosmetic title / frame / emblem (lib/profileStyle.js)
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_style            JSONB NOT NULL DEFAULT '{}'::jsonb;
-- Suspended by the admin (routes/admin.js): no login, signed out everywhere
ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_at                TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_reason            TEXT;
-- Renamed by the admin: the name before (lower case) still signs in and is
-- reserved for nobody else; rename_pending = show the new name once
-- per-user operation lock (user_try_lock / user_unlock)
ALTER TABLE users ADD COLUMN IF NOT EXISTS op_lock                  TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS op_lock_until            TIMESTAMPTZ;
-- 3 saved sets (aura + Q/E/R), POST /game/loadouts
ALTER TABLE users ADD COLUMN IF NOT EXISTS loadouts                 JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS old_nickname             TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS rename_pending           BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_old_nickname ON users(old_nickname) WHERE old_nickname IS NOT NULL;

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

-- STELLE + MAESTRIA (lib/mastery.js). level = stars + mastery (what the game
-- reads). stars/mastery stay NULL on rows saved before the update: the server
-- splits the old level on the next read/write (the cap depends on rarity,
-- which only the code knows), so re-running this script never touches them.
ALTER TABLE user_abilities ADD COLUMN IF NOT EXISTS stars       INTEGER;
ALTER TABLE user_abilities ADD COLUMN IF NOT EXISTS mastery     INTEGER;
ALTER TABLE user_abilities ADD COLUMN IF NOT EXISTS fragments   INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_abilities ADD COLUMN IF NOT EXISTS mastery_xp  INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_skins     ADD COLUMN IF NOT EXISTS stars       INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_skins     ADD COLUMN IF NOT EXISTS fragments   INTEGER NOT NULL DEFAULT 0;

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

-- Sfida del giorno (lib/daily.js): one row per player per Italian day.
-- Created when the ranked attempt starts (score NULL), filled when it ends.
CREATE TABLE IF NOT EXISTS daily_runs (
  id             BIGSERIAL PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day            TEXT NOT NULL,
  nickname       TEXT NOT NULL,
  run_id         TEXT,
  started_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  score          INTEGER,
  wave           INTEGER NOT NULL DEFAULT 0,
  kills          INTEGER NOT NULL DEFAULT 0,
  finished_at    TIMESTAMPTZ,
  reward_claimed BOOLEAN NOT NULL DEFAULT false,
  UNIQUE(user_id, day)
);

-- Share links ("batti il mio record"): /?sfida=<code>. kind 'classic' = beat a
-- score in a normal run; 'daily' = replay that day's seeded Sfida del giorno.
CREATE TABLE IF NOT EXISTS challenges (
  code        TEXT PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nickname    TEXT NOT NULL,
  kind        TEXT NOT NULL,
  day         TEXT,
  score       INTEGER NOT NULL,
  wave        INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Everyone who played a challenge (best score kept); run_id = attempt in progress
CREATE TABLE IF NOT EXISTS challenge_entries (
  id          BIGSERIAL PRIMARY KEY,
  code        TEXT NOT NULL REFERENCES challenges(code) ON DELETE CASCADE,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nickname    TEXT NOT NULL,
  score       INTEGER,
  wave        INTEGER NOT NULL DEFAULT 0,
  run_id      TEXT,
  started_at  TIMESTAMPTZ,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(code, user_id)
);

-- RAID LUNARE (lib/raid.js): one community boss a week (Monday–Sunday, Italian
-- time). HP is fixed when the week's row is created, from the active players.
CREATE TABLE IF NOT EXISTS raid_weeks (
  week         TEXT PRIMARY KEY,
  boss_id      TEXT NOT NULL,
  hp           BIGINT NOT NULL,
  damage       BIGINT NOT NULL DEFAULT 0,
  players      INTEGER NOT NULL DEFAULT 0,
  defeated_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Each player's week: damage dealt, attempts used today, the attempt in progress
CREATE TABLE IF NOT EXISTS raid_hits (
  id              BIGSERIAL PRIMARY KEY,
  week            TEXT NOT NULL,
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nickname        TEXT NOT NULL,
  damage          BIGINT NOT NULL DEFAULT 0,
  attempts        INTEGER NOT NULL DEFAULT 0,
  day             TEXT,
  day_attempts    INTEGER NOT NULL DEFAULT 0,
  run_id          TEXT,
  run_started_at  TIMESTAMPTZ,
  reward_claimed  BOOLEAN NOT NULL DEFAULT false,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(week, user_id)
);

-- What the admin did (routes/admin.js): who, what, to whom, when
CREATE TABLE IF NOT EXISTS admin_log (
  id          BIGSERIAL PRIMARY KEY,
  admin_id    BIGINT NOT NULL,
  action      TEXT NOT NULL,
  target_id   BIGINT,
  detail      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
CREATE INDEX IF NOT EXISTS idx_daily_runs_day_score           ON daily_runs(day, score DESC);
CREATE INDEX IF NOT EXISTS idx_challenges_user_id             ON challenges(user_id);
CREATE INDEX IF NOT EXISTS idx_challenge_entries_code_score   ON challenge_entries(code, score DESC);
CREATE INDEX IF NOT EXISTS idx_challenge_entries_user_id      ON challenge_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_raid_hits_week_damage          ON raid_hits(week, damage DESC);
CREATE INDEX IF NOT EXISTS idx_raid_hits_user_id              ON raid_hits(user_id);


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
    JOIN users u ON u.id = s.user_id AND NOT u.is_guest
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
    JOIN users u ON u.id = s.user_id AND NOT u.is_guest
    WHERE (filter_date IS NULL OR s.created_at >= filter_date)
    ORDER BY s.user_id, s.wave DESC
  ) best
  ORDER BY wave DESC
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
-- Sfida del giorno: the day's finished runs, best first (earlier finish wins a tie)
CREATE OR REPLACE FUNCTION daily_board(p_day TEXT)
RETURNS TABLE(nickname TEXT, score INTEGER, wave INTEGER, user_id BIGINT)
LANGUAGE sql STABLE AS $$
  SELECT d.nickname, d.score, d.wave, d.user_id
  FROM daily_runs d
  WHERE d.day = p_day AND d.score IS NOT NULL AND d.finished_at IS NOT NULL
  ORDER BY d.score DESC, d.finished_at ASC
  LIMIT 50;
$$;

-- Position of a finished run in its day, and how many finished that day
CREATE OR REPLACE FUNCTION daily_rank(p_day TEXT, p_score INTEGER, p_finished_at TIMESTAMPTZ)
RETURNS TABLE(rank INTEGER, total INTEGER)
LANGUAGE sql STABLE AS $$
  SELECT
    (COUNT(*) FILTER (WHERE d.score > p_score OR (d.score = p_score AND d.finished_at < p_finished_at)) + 1)::INTEGER,
    COUNT(*)::INTEGER
  FROM daily_runs d
  WHERE d.day = p_day AND d.score IS NOT NULL AND d.finished_at IS NOT NULL;
$$;

-- RAID LUNARE: adds an attempt's damage to the week in one statement (no lost
-- updates between server instances) and stamps the moment the boss falls.
CREATE OR REPLACE FUNCTION raid_add_damage(p_week TEXT, p_damage BIGINT)
RETURNS TABLE(damage BIGINT, hp BIGINT, defeated_at TIMESTAMPTZ)
LANGUAGE sql AS $$
  UPDATE raid_weeks r
  SET damage = r.damage + GREATEST(p_damage, 0),
      defeated_at = CASE WHEN r.defeated_at IS NULL AND r.damage + GREATEST(p_damage, 0) >= r.hp
                         THEN NOW() ELSE r.defeated_at END
  WHERE r.week = p_week
  RETURNING r.damage, r.hp, r.defeated_at;
$$;

-- Players with a login/app start since p_since (guests left out): sizes the boss
CREATE OR REPLACE FUNCTION raid_active_players(p_since TIMESTAMPTZ)
RETURNS INTEGER LANGUAGE sql STABLE AS $$
  SELECT COUNT(*)::INTEGER FROM users WHERE last_seen_at >= p_since AND NOT is_guest;
$$;

-- RAID LUNARE: the week's damage dealers, guests left out
CREATE OR REPLACE FUNCTION raid_board(p_week TEXT)
RETURNS TABLE(nickname TEXT, damage BIGINT, user_id BIGINT)
LANGUAGE sql STABLE AS $$
  SELECT h.nickname, h.damage, h.user_id
  FROM raid_hits h JOIN users u ON u.id = h.user_id AND NOT u.is_guest
  WHERE h.week = p_week AND h.damage > 0
  ORDER BY h.damage DESC, h.updated_at ASC
  LIMIT 50;
$$;

-- ADMIN panel (routes/admin.js): headline numbers and a nickname search
CREATE OR REPLACE FUNCTION admin_stats(p_day TEXT)
RETURNS TABLE(players BIGINT, guests BIGINT, active_day BIGINT, active_week BIGINT,
              banned BIGINT, runs_day BIGINT, daily_day BIGINT)
LANGUAGE sql STABLE AS $$
  SELECT
    (SELECT COUNT(*) FROM users WHERE NOT is_guest),
    (SELECT COUNT(*) FROM users WHERE is_guest),
    (SELECT COUNT(*) FROM users WHERE last_seen_at > NOW() - INTERVAL '1 day'),
    (SELECT COUNT(*) FROM users WHERE last_seen_at > NOW() - INTERVAL '7 days'),
    (SELECT COUNT(*) FROM users WHERE banned_at IS NOT NULL),
    (SELECT COUNT(*) FROM scores WHERE created_at > NOW() - INTERVAL '1 day'),
    (SELECT COUNT(*) FROM daily_runs WHERE day = p_day);
$$;

CREATE OR REPLACE FUNCTION admin_find(p_query TEXT)
RETURNS TABLE(id BIGINT, nickname TEXT, is_guest BOOLEAN, created_at TIMESTAMPTZ, last_seen_at TIMESTAMPTZ,
              games_played INTEGER, max_score INTEGER, max_wave INTEGER, banned_at TIMESTAMPTZ, banned_reason TEXT)
LANGUAGE sql STABLE AS $$
  SELECT u.id, u.nickname, u.is_guest, u.created_at, u.last_seen_at,
         u.games_played, u.max_score, u.max_wave, u.banned_at, u.banned_reason
  FROM users u
  WHERE u.nickname ILIKE '%' || replace(replace(replace(p_query, '\', '\\'), '%', '\%'), '_', '\_') || '%'
  ORDER BY (lower(u.nickname) = lower(p_query)) DESC, u.last_seen_at DESC
  LIMIT 20;
$$;

-- Per-user lock shared by every server instance (middleware/userLock.js):
-- every route that spends or grants currency takes it, so two requests of
-- the same player never read-modify-write the balance at the same time.
-- A random token marks the holder; it expires by itself after p_ms.
CREATE OR REPLACE FUNCTION user_try_lock(p_user_id BIGINT, p_token TEXT, p_ms INTEGER)
RETURNS BOOLEAN LANGUAGE sql AS $$
  WITH got AS (
    UPDATE users SET op_lock = p_token, op_lock_until = now() + make_interval(secs => p_ms / 1000.0)
    WHERE id = p_user_id AND (op_lock_until IS NULL OR op_lock_until < now())
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM got);
$$;

CREATE OR REPLACE FUNCTION user_unlock(p_user_id BIGINT, p_token TEXT)
RETURNS VOID LANGUAGE sql AS $$
  UPDATE users SET op_lock = NULL, op_lock_until = NULL WHERE id = p_user_id AND op_lock = p_token;
$$;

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

ALTER TABLE users                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_abilities        ENABLE ROW LEVEL SECURITY;
ALTER TABLE scores                ENABLE ROW LEVEL SECURITY;
ALTER TABLE achievements          ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_skins            ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_season_pass      ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_mission_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_runs            ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenges            ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_entries     ENABLE ROW LEVEL SECURITY;
ALTER TABLE raid_weeks            ENABLE ROW LEVEL SECURITY;
ALTER TABLE raid_hits             ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_log             ENABLE ROW LEVEL SECURITY;

-- Also for the table owner, so nothing slips through via ownership
ALTER TABLE users                 FORCE ROW LEVEL SECURITY;
ALTER TABLE user_abilities        FORCE ROW LEVEL SECURITY;
ALTER TABLE scores                FORCE ROW LEVEL SECURITY;
ALTER TABLE achievements          FORCE ROW LEVEL SECURITY;
ALTER TABLE user_skins            FORCE ROW LEVEL SECURITY;
ALTER TABLE user_season_pass      FORCE ROW LEVEL SECURITY;
ALTER TABLE user_mission_progress FORCE ROW LEVEL SECURITY;
ALTER TABLE daily_runs            FORCE ROW LEVEL SECURITY;
ALTER TABLE challenges            FORCE ROW LEVEL SECURITY;
ALTER TABLE challenge_entries     FORCE ROW LEVEL SECURITY;
ALTER TABLE raid_weeks            FORCE ROW LEVEL SECURITY;
ALTER TABLE raid_hits             FORCE ROW LEVEL SECURITY;
ALTER TABLE admin_log             FORCE ROW LEVEL SECURITY;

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

-- The RPCs the backend calls
GRANT EXECUTE ON FUNCTION get_score_leaderboard(TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION get_wave_leaderboard(TIMESTAMPTZ)  TO service_role;
GRANT EXECUTE ON FUNCTION unlock_achievement(BIGINT, TEXT)   TO service_role;
GRANT EXECUTE ON FUNCTION trim_user_scores(BIGINT, INTEGER)  TO service_role;
GRANT EXECUTE ON FUNCTION daily_board(TEXT)                  TO service_role;
GRANT EXECUTE ON FUNCTION daily_rank(TEXT, INTEGER, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION raid_add_damage(TEXT, BIGINT)      TO service_role;
GRANT EXECUTE ON FUNCTION raid_active_players(TIMESTAMPTZ)   TO service_role;
GRANT EXECUTE ON FUNCTION raid_board(TEXT)                   TO service_role;
GRANT EXECUTE ON FUNCTION admin_stats(TEXT)                  TO service_role;
GRANT EXECUTE ON FUNCTION admin_find(TEXT)                   TO service_role;
GRANT EXECUTE ON FUNCTION user_try_lock(BIGINT, TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION user_unlock(BIGINT, TEXT)            TO service_role;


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
