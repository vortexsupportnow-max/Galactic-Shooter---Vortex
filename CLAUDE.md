# Galactic Shooter – Vortex

Browser space shooter (HTML5 Canvas + WebGL, vanilla JS, no framework/bundler for the client) with a Node/Express API on Vercel and Supabase (Postgres). UI text is Italian; code and comments are English.

## Commands
- `npm test` — Jest, server routes + local DB (must stay green)
- `npm run local:rich` — play on http://localhost:3000 with a JSON-file DB (no Supabase); `local:reset` wipes it
- `npm run build:sandbox` — regenerate `public/sandbox.html`, `public/sandbox/*` and `sandbox-site/index.html` (one self-contained file, deployed as its own static Vercel project with Root Directory `sandbox-site`). **Re-run after changing `routes/`, `db/localDb.js`, `sandbox/` or any client file; the output is committed**
- `node --check public/js/<file>.js` — quick syntax check (no build step for the client)

## Layout
- `server.js`, `routes/{auth,game,leaderboard}.js`, `config.js`, `middleware/` — API. `routes/game.js` holds crates, wheel, skins, season pass, missions, Boss Rush, **anti-cheat** (`validateRunStats`: score/kill limits per wave, extra run stats only feed achievements)
- `lib/season.js` — the current season's data and rules (WELCOME 2027 · Winter Season, id `winter_2027`, 14 Dec 2026 – 31 Jan 2027 Italian time): 70 missions, 30 pass tiers (part 2 = tiers 16–30, claimable from 28 Dec), 19-box advent calendar (3-day grace), 14-day season streak with one spare life (classic 30-day streak is paused meanwhile and resumes after), New Year gift (31 Dec–1 Jan; client: menu chip/overlay, 24 h countdown, fireworks in `arcade_menu.js`, in-game "BUON 2027!" banner). Client gates on `seasonNow()`/`isWinterSeason()`/`isWinterPart2()` in `utils.js` (`?winter=1|0` forces). `routes/game.js` applies it through `grantRewards` (coins/gems/crate/spins/tokens/ability/skin/badge). Clock: `SEASON_NOW=...` for local runs, `?season=YYYY-MM-DD` in the sandbox, tests set `S.clock.now`
- `lib/campaign.js` — the campaign "LUNAR MISSION" (owner's story: Base Lunare Selene, Comandante Irina Sol, mechanic Ottavio "Bullone" Ferri, bounty hunter Kira Nyx, antagonist La Voce): chapters of hand-made levels (steps of the normal wave generator at difficulty `d`, `x` wave size, `stream` reinforcements, forced `special`, `boss`), objectives clear/boss/kills/parts/survive, stars (1 done · 2 no life lost · 3 also within `par`), one-time rewards, dialogue. Served by `GET /game/campaign`; `POST /game/campaign/complete` checks unlock order, run id + real time (`levelMinMs`), kills/parts. Progress in `users.campaign` JSONB. Levels were timed with the bot (normal ~2–3 min for a human, finale ~4)
- `db/database.js` (Supabase or local), `db/localDb.js` (supabase-js-compatible in-memory/JSON/localStorage store), `db/schema.sql` (single idempotent script: tables, functions, RLS lockdown; re-run it in the Supabase SQL Editor after schema changes)
- `sandbox/` — the real routes bundled for the browser (esbuild shims), no login, everything unlocked
- `public/js/` — client, loaded in this order by `index.html`:
  `utils` (apiFetch, sounds, settings, particles) → `assets` (ability icons) → `visuals` (FX glow, SpaceBackground, ShipRenderer, SpriteForge, EnemySprites, `gameFont()`) → `postfx` (WebGL renderer factory `createSpaceRenderer`, game instance `PostFX`) → `backdrop` (menu WebGL background) → `abilities` → `skins` (+ `SKIN_VISUALS`) → `entities` (Bullet, Player, Enemy, Pickup, classic Boss, cosmic bosses, Explosion) → `bosses` (6 mega bosses) → `perks` (after-boss Upgrades) → `boosters` (power-up drops) → `hud` → `game` (GalacticGame) → `boss_rush` → `campaign` (CampaignGame extends GalacticGame + map/briefing/dialogue/result UI, pixel portraits) → `auth`, `ui`, `season_pass`, `arcade_menu` (main menu attract mode, keyboard nav, top-5), `main`

## How the game works (key decisions, don't undo without asking)
- Logical playfield 480×700; scene drawn at 2× (1.5× on touch devices). With WebGL the 2D scene goes to an offscreen canvas and `PostFX.present` composites shader background + bloom + shockwaves; `?nogl` or no WebGL → pure 2D fallback. "Effetti ridotti" (`gameSettings.lowfx`) disables heavy passes; every loop (game, menu attract, menu backdrop, Boss Rush) is capped at 60 fps via `createFrameLimiter` (utils.js) so 90/120 Hz phones don't overheat; adaptive quality steps down after ~3 s under ~40 fps: lower scene resolution → + reduced effects → native 1× resolution (per session, saved settings untouched).
- Scoring: chain multiplier (×10 max), graze, medal chain, Overdrive ×2, perfect-wave and boss time bonus. Coins on save = waves/kills based (not raw score).
- Weapon levels 1–6 from P cores; 3 equipped abilities recharge (Q/E/R); extra owned abilities drop rarely into single-use bonus slot F; power-ups (`boosters.js`) act on pickup; after each boss pick 1 of 3 Upgrades (`perks.js`).
- Bosses: wave 5 = classic or 2 gentle mega bosses; from wave 10 a no-repeat bag of 11 (5 cosmic + 6 mega); from 28 Dec (`isWinterPart2()`) the festive `BossMidnightClock` (`festive_clock`) joins the bag and is drawn first until met. Multi-part bosses implement `hitTest/damagePart/affectPlayer`. Boss HP `1250*(wave/5)^1.25 * hpScale` (~15–30 s fights, longer late). Threat scales with the wave: enemy damage `enemyThreatMult` (+3%/wave from 8), boss cadence/bullet speed, FURIA phase (<30% HP or >40 s), escort packs from wave 10. Balance is measured with a headless bot (human-like reaction/noise) driving `GalacticGame._update`; owner wants bosses hard (2026-12-03).
- Touch: drag anywhere (relative), tap HUD slots / Overdrive bar. Gamepad supported.
- Every sprite is drawn flat at 4× then lit by `SpriteForge.forge` (bevel, metal, rim); light direction matches the planets.
- Main menu is an arcade cabinet (Press Start 2P, CRT overlay, attract-mode canvas, HI-SCORE/top 5); styles scoped to `#screen-menu.arcade`, keep its element IDs (ui.js/season_pass.js use them).
- Every other screen, overlay and dialog uses the same arcade language ("ARCADE UI" block at the end of `style.css`, owner's request 2026-12-03): Press Start 2P, square 2px frames with a dark outer ring, flat dark panels (no glass), red labels, yellow titles/active tabs, cyan hover, yellow push button for `.btn-primary`, one CRT scanline layer on `#app::after` (hidden in game). SVG icon sprite in `index.html` (`<svg class="i"><use href="#i-..."/></svg>`); canvas text uses `gameFont(px)`.

## Conventions
- Keep it dependency-free on the client; no new CDN scripts (server CSP is `script-src 'self'`).
- Server changes: add/adjust Jest tests; never loosen anti-cheat without reason.
- Test gameplay changes in the sandbox or `local:rich`; Playwright is handy for screenshots/simulations.
- Commit messages: imperative subject + short body. Work on branch `claude/galactic-shooter-resume-1kyy0t` (PR #29, the big overhaul, is merged into main).

## Status / next ideas
- Supabase free tier: kept awake by Vercel cron `/api/health` (vercel.json) + GitHub Action (needs repo variable `SITE_URL`).
- Open: real-phone playtest feedback (performance, drag sensitivity `1.2` in `_setupDrag`), audio overhaul (still simple oscillator beeps), cosmic bosses still flat-drawn (not forged), Firebase migration was postponed (staying on Supabase).
