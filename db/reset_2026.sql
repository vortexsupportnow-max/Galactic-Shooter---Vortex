-- =============================================================================
-- RELAUNCH RESET · 11 December 2026 (brought forward from 14 Dec) ("Pixels Invaders Shooter – Lunar Mission")
-- =============================================================================
-- ONE-SHOT, DESTRUCTIVE. NOT part of schema.sql and never run automatically.
--
-- What it does:
--   * keeps every account (nickname, password, recovery code, role, terms,
--     sessions) and wipes all progress: currencies, crates, abilities, auras,
--     scores and leaderboards, achievements, pass, missions, streaks, campaign
--     and claimed gifts;
--   * drops the leftover Boss Rush tables and function;
--   * gives every existing account the PIONIERE badge. The PIONIERE pack
--     itself (and the welcome pack for everyone) is claimed in game from
--     11 Dec, see EVENT_GIFTS in lib/season.js.
--
-- How to run (owner):
--   1. Supabase → Database → Backups: make sure a fresh backup exists
--      (or export with pg_dump) BEFORE running this.
--   2. Run db/schema.sql first (adds users.campaign).
--   3. Paste this whole file into the SQL Editor and run it once.
--      A second run stops with "reset_2026 already applied" and changes nothing.
-- =============================================================================

BEGIN;

-- Marker table so the reset can never run twice
CREATE TABLE IF NOT EXISTS maintenance_log (
  id     TEXT PRIMARY KEY,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note   TEXT
);
ALTER TABLE maintenance_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON maintenance_log FROM anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM maintenance_log WHERE id = 'reset_2026') THEN
    RAISE EXCEPTION 'reset_2026 already applied';
  END IF;
END $$;

-- ── Progress tables ─────────────────────────────────────────────────────────
DELETE FROM user_abilities;
DELETE FROM user_skins;
DELETE FROM achievements;
DELETE FROM scores;
DELETE FROM user_season_pass;
DELETE FROM user_mission_progress;
DELETE FROM daily_runs;

-- ── Boss Rush is gone ───────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS get_boss_rush_leaderboard();
DROP TABLE IF EXISTS boss_rush_scores;
DROP TABLE IF EXISTS boss_rush_stats;

-- ── Accounts: keep identity, wipe progress, add PIONIERE ───────────────────
UPDATE users SET
  coins                   = 0,
  gems                    = 0,
  games_played            = 0,
  max_score               = 0,
  max_wave                = 0,
  last_wheel_spin_at      = NULL,
  free_mystery_crates     = 0,
  free_void_crates        = 0,
  free_skin_crates        = 0,
  equipped_skin           = 'default',
  streak_current          = 0,
  streak_last_claim       = NULL,
  run_id                  = NULL,
  run_started_at          = NULL,
  bonus_wheel_spins       = 0,
  upgrade_tokens          = 0,
  badges                  = ARRAY['pioneer']::TEXT[],
  event_claims            = '{}',
  season_streak           = 0,
  season_streak_last      = NULL,
  season_streak_life_used = false,
  season_streak_cycles    = 0,
  campaign                = '{}'::JSONB;

INSERT INTO maintenance_log (id, note)
VALUES ('reset_2026', 'Relaunch reset: progress wiped, PIONIERE badge to ' || (SELECT COUNT(*) FROM users) || ' accounts');

COMMIT;

-- Check: every count below should be 0 except users / pioneers
SELECT
  (SELECT COUNT(*) FROM users)                                  AS users,
  (SELECT COUNT(*) FROM users WHERE 'pioneer' = ANY(badges))    AS pioneers,
  (SELECT COUNT(*) FROM user_abilities)                         AS abilities,
  (SELECT COUNT(*) FROM user_skins)                             AS skins,
  (SELECT COUNT(*) FROM scores)                                 AS scores,
  (SELECT COUNT(*) FROM achievements)                           AS achievements,
  (SELECT COUNT(*) FROM user_season_pass)                       AS pass,
  (SELECT COUNT(*) FROM user_mission_progress)                  AS missions;
