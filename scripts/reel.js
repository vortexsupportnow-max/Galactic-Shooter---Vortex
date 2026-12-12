#!/usr/bin/env node
'use strict';

// REEL DELLA SFIDA: a vertical 1080×1920 video for Instagram Reels / TikTok
// made from the real game. A bot plays the challenge of the day in the
// sandbox build (frame by frame, so the footage is smooth whatever the
// machine), then ffmpeg cuts the best bits and adds the cards:
//   0–3 s   hook (challenge number, today's modifiers, "riesci a finirla?")
//   …       gameplay: the opening wave, then the last boss the bot beat
//   last 6 s end card: the day's top 5 (if a board URL answers) + call to action
//
//   npm run reel                       today's challenge → reels/sfida-<n>.mp4
//   npm run reel -- --day 2026-12-13   another day (tomorrow's, to post at midnight)
//   npm run reel -- --board https://galactic-shooter-vortex.vercel.app
//                                      put that site's top 5 of the day on the end card
//   npm run reel -- --seed 7           another bot run (different footage)
// Needs: `npm run build:sandbox` done, Playwright's Chromium, ffmpeg on PATH.
// The video has no sound on purpose: add a trending sound in the app when
// posting (it is what the algorithms push).

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const flag = name => args.includes(`--${name}`);

const DAY = opt('day', null);                 // 'YYYY-MM-DD' (Italian day)
const BOARD = opt('board', null);             // site to read the public board from
const BOT_SEED = Number(opt('seed', 1)) || 1;
const OUT_DIR = path.resolve(opt('out', path.join(ROOT, 'reels')));
const SITE = opt('site', 'galactic-shooter-vortex.vercel.app');
const MAX_GAME_S = Number(opt('max', 260));   // stop the bot run after this
const FPS = 30;
const KEEP = flag('keep');                    // keep the raw footage + cards

let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Serve Playwright: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

function run(cmd, argv, { input } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { stdio: [input ? 'pipe' : 'ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', d => { err += d; if (err.length > 20000) err = err.slice(-20000); });
    p.on('error', reject);
    p.on('close', code => (code === 0 ? resolve() : reject(new Error(`${cmd} failed (${code}):\n${err.slice(-3000)}`))));
    if (input) input(p.stdin);
  });
}

// ── 1. Gameplay: bot run of the day, piped frame by frame into ffmpeg ───────
async function recordGameplay(browser, rawPath) {
  const sandbox = path.join(ROOT, 'sandbox-site', 'index.html');
  if (!fs.existsSync(sandbox)) throw new Error('sandbox-site/index.html missing: run npm run build:sandbox');
  // a phone-like window, so the HUD stays on the canvas (no PC side panels)
  const ctx = await browser.newContext({ viewport: { width: 540, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.warn('[page]', e.message));
  if (DAY) {
    // shift the clock so the sandbox serves that day's challenge (noon in Rome)
    const target = Date.parse(`${DAY}T11:00:00Z`);
    await page.addInitScript(t => {
      const shift = t - Date.now();
      const RealDate = Date;
      // eslint-disable-next-line no-global-assign
      Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [RealDate.now() + shift])); } static now() { return RealDate.now() + shift; } };
    }, target);
  }
  await page.goto(`file://${sandbox}?nogl`);
  await page.waitForFunction(() => typeof DailyGame === 'function' && typeof apiFetch === 'function', null, { timeout: 30000 });
  await page.waitForTimeout(1500);

  const info = await page.evaluate(async ({ botSeed }) => {
    const res = await apiFetch('/game/daily');
    if (!res.success) throw new Error(res.error || 'no daily');
    const ch = res.data;
    // keep the run off the board: practice, but count everything
    const g = new DailyGame();
    showScreen('game');
    if (window.Fullscreen) window.Fullscreen.onGameStart = () => {};
    const prof = await apiFetch('/game/profile');
    const skin = prof.success ? (prof.data.equipped_skin || 'default') : 'default';
    const visual = typeof getSkinVisual === 'function' ? getSkinVisual(skin) : null;
    g.startDaily(ch, false, { visual });
    g.ranked = true;   // no "PROVA" tag on the HUD (nothing is sent: no run id)
    // take over the loop: virtual clock, fixed steps
    cancelAnimationFrame(g.animId);
    g._boundLoop = () => {};
    let vt = performance.now();
    const realNow = performance.now.bind(performance);
    performance.now = () => vt;
    window.__reel = { g, vt: () => vt, events: [], frames: 0 };

    // bot: picks the safest column near the action, fires abilities on cooldown
    let s = botSeed >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    let hold = 0, tx = 240, ty = 600, lastWave = 0, boss = false, lives = null, abilityAt = 0;
    const ev = (type, extra) => window.__reel.events.push({ type, f: window.__reel.frames, ...extra });

    function brain(gs) {
      const p = gs.player;
      if (--hold <= 0) {
        hold = 6 + Math.floor(rnd() * 6);
        // aim: under the lowest-hp nearby enemy or the boss, with a little noise
        let aimX = 240;
        const target = gs.boss || gs.enemies.filter(e => e.y > 0).sort((a, b) => b.y - a.y)[0];
        if (target) aimX = target.x + (rnd() - 0.5) * 40;
        let best = -1e9;
        for (let cx = 30; cx <= 450; cx += 15) {
          for (const cy of [560, 610, 650]) {
            let danger = 0;
            for (const b of gs.bullets) {
              if (b.owner !== 'enemy' || b.dead) continue;
              for (let t = 0; t <= 36; t += 6) {
                const bx = b.x + (b.vx || 0) * t, by = b.y + (b.vy || 0) * t;
                const d2 = (bx - cx) ** 2 + (by - cy) ** 2;
                if (d2 < 2600) danger += (2600 - d2) / (1 + t * 0.15);
              }
            }
            for (const e of gs.enemies) {
              const d2 = (e.x - cx) ** 2 + (e.y - cy) ** 2;
              if (d2 < 6400) danger += (6400 - d2) * 0.6;
            }
            const score = -danger - Math.abs(cx - aimX) * 2.2 - Math.abs(cx - p.x) * 0.6 - Math.abs(cy - p.y) * 0.4;
            if (score > best) { best = score; tx = cx; ty = cy; }
          }
        }
      }
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      const k = d > 4 ? Math.min(1, d / 40) : 0;
      p.joystickVX = d ? (dx / d) * k : 0;
      p.joystickVY = d ? (dy / d) * k : 0;
      // abilities every few seconds, overdrive when full
      if (vt - abilityAt > 2500 && (gs.boss || gs.enemies.length > 6)) {
        abilityAt = vt;
        g._useAbility(Math.floor(rnd() * 3));
      }
      if (typeof g._activateOverdrive === 'function' && (gs.boss || gs.enemies.length > 8)) g._activateOverdrive();
    }

    window.__reel.step = () => {
      const gs = g.gs;
      for (let sub = 0; sub < 2; sub++) {
        vt += 1000 / 60;
        if (!gs || gs.gameOver) break;
        if (gs.perkChoice) {
          if (vt - gs.perkChoice.shownAt > 900) { g._choosePerk(Math.floor(rnd() * gs.perkChoice.options.length)); ev('perk'); }
          g.background.update(1000 / 60); gs.particles.update(1000 / 60); gs.floaters.update(1000 / 60);
          continue;
        }
        if (gs.paused) gs.paused = false;
        brain(gs);
        g._update(1000 / 60, vt);
        if (gs.wave !== lastWave) { lastWave = gs.wave; ev('wave', { wave: gs.wave }); }
        if (!!gs.boss !== boss) { boss = !!gs.boss; ev(boss ? 'boss' : 'bossDown', { wave: gs.wave }); }
        if (lives != null && gs.player.lives < lives) ev('life');
        lives = gs.player.lives;
      }
      g._render(vt);
      window.__reel.frames++;
      const done = !gs || gs.gameOver || (gs.daily && gs.daily.done && gs.daily.endTimer < 600);
      return { done, url: g.canvas.toDataURL('image/jpeg', 0.9), wave: gs ? gs.wave : 0, score: gs ? Math.floor(gs.score) : 0 };
    };
    void realNow;
    return { day: ch.day, number: ch.number, modifiers: ch.modifiers, waves: ch.waves, w: g.canvas.width, h: g.canvas.height };
  }, { botSeed: BOT_SEED });

  console.log(`Sfida #${info.number} (${info.day}): ${info.modifiers.map(m => m.name).join(' + ')} · canvas ${info.w}×${info.h}`);

  let last = null;
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', rawPath], {
    input: async stdin => {
      const maxFrames = MAX_GAME_S * FPS;
      for (let f = 0; f < maxFrames; f++) {
        last = await page.evaluate(() => window.__reel.step());
        const buf = Buffer.from(last.url.slice(last.url.indexOf(',') + 1), 'base64');
        if (!stdin.write(buf)) await new Promise(r => stdin.once('drain', r));
        if (f % (FPS * 10) === 0) process.stdout.write(`  ${Math.round(f / FPS)} s · wave ${last.wave} · ${last.score}\n`);
        if (last.done) break;
      }
      stdin.end();
    }
  });
  const events = await page.evaluate(() => window.__reel.events);
  const frames = await page.evaluate(() => window.__reel.frames);
  await ctx.close();
  return { ...info, events, frames, final: { wave: last.wave, score: last.score } };
}

// ── 2. Pick the cuts: the opening, then the last boss fight won ─────────────
function pickCuts(rec) {
  const T = f => f / FPS;
  const total = T(rec.frames);
  const cuts = [{ from: 0.6, to: Math.min(total, 6.6) }];           // wave 1 kicks off
  // the latest boss the bot actually beat (wave 10 looks better than wave 5)
  const bosses = rec.events.filter(e => e.type === 'boss');
  const beaten = bosses.filter(b => rec.events.some(e => e.type === 'bossDown' && e.f > b.f));
  const boss = beaten[beaten.length - 1] || bosses[0];
  if (boss) {
    const down = rec.events.find(e => e.type === 'bossDown' && e.f > boss.f);
    const start = T(boss.f) - 1.5;
    const end = down ? T(down.f) + 2.5 : total;
    // a long fight: its first 4 s (the entrance) and its last 9 s (the kill)
    if (end - start > 15) {
      cuts.push({ from: start, to: start + 4 });
      cuts.push({ from: end - 9, to: end });
    } else cuts.push({ from: start, to: end });
  } else {
    cuts.push({ from: Math.max(6.6, total - 12), to: total });
  }
  return cuts.filter(c => c.to - c.from > 0.5);
}

// ── 3. Cards (HTML → transparent PNG, same arcade look as the game) ─────────
async function renderCards(browser, info, board, dir) {
  const font = fs.readFileSync(path.join(ROOT, 'public', 'fonts', 'press-start-2p-latin.woff2')).toString('base64');
  const ctx = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = `
    @font-face { font-family: PS; src: url(data:font/woff2;base64,${font}) format('woff2'); }
    html, body { margin: 0; width: 1080px; height: 1920px; background: transparent; font-family: PS, monospace; color: #fff; }
    .c { position: absolute; left: 0; right: 0; text-align: center; }
    .sh { text-shadow: 6px 6px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000; }
    .y { color: #ffd23f; } .cy { color: #46f0ff; } .r { color: #ff4a4a; } .g { color: #4cff7a; } .d { color: #c9ccff; }
    .band { position: absolute; left: 0; right: 0; background: rgba(3,4,20,.86); border-top: 6px solid #000; border-bottom: 6px solid #000; }
    .box { position: absolute; left: 70px; right: 70px; background: #05061a; border: 8px solid #ffd23f; box-shadow: 0 0 0 10px #000; }
    ol { list-style: none; margin: 0; padding: 0; }
    li { display: flex; gap: 26px; padding: 20px 34px; font-size: 34px; align-items: center; }
    li:nth-child(odd) { background: #0b0e2e; }
    li .n { width: 70px; color: #ff4a4a; } li .k { flex: 1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; text-align: left; } li .s { color: #fff; }
    li:first-child .k, li:first-child .s { color: #ffd23f; }`;
  const mods = info.modifiers.map(m => esc(m.name)).join(' + ');
  const cards = {
    // permanent top band during gameplay
    top: `<div class="band" style="top:0;height:250px"></div>
      <div class="c sh y" style="top:60px;font-size:50px">SFIDA #${info.number}</div>
      <div class="c sh d" style="top:150px;font-size:28px">${mods}</div>`,
    // 0–3 s hook over the first seconds of play
    hook: `<div class="band" style="top:640px;height:560px;background:rgba(3,4,20,.78)"></div>
      <div class="c sh cy" style="top:720px;font-size:40px">STESSA SFIDA</div>
      <div class="c sh cy" style="top:790px;font-size:40px">PER TUTTI</div>
      <div class="c sh y" style="top:900px;font-size:64px">UN SOLO</div>
      <div class="c sh y" style="top:990px;font-size:64px">TENTATIVO</div>
      <div class="c sh" style="top:1100px;font-size:34px">RIESCI A FINIRLA?</div>`,
    // boss caption
    boss: `<div class="c sh r" style="top:1330px;font-size:56px">BOSS!</div>`,
    // end card
    end: (() => {
      const rows = board && board.board && board.board.length
        ? `<div class="c sh cy" style="top:520px;font-size:36px">CLASSIFICA DI OGGI</div>
           <div class="box" style="top:600px"><ol>${board.board.slice(0, 5).map(r => `<li><span class="n">${r.rank}</span><span class="k">${esc(r.nickname)}</span><span class="s">${Number(r.score).toLocaleString('it-IT')}</span></li>`).join('')}</ol></div>
           <div class="c sh d" style="top:${600 + Math.min(5, board.board.length) * 86 + 60}px;font-size:26px">${board.total} PILOTI IN GARA</div>`
        : `<div class="c sh cy" style="top:600px;font-size:40px">CLASSIFICA DI OGGI</div>
           <div class="c sh y" style="top:700px;font-size:64px">1° POSTO</div>
           <div class="c sh y" style="top:800px;font-size:64px">LIBERO</div>`;
      return `<div style="position:absolute;inset:0;background:rgba(3,4,20,.9)"></div>
        <div class="c sh y" style="top:300px;font-size:60px">SFIDA #${info.number}</div>
        <div class="c sh d" style="top:400px;font-size:28px">${mods}</div>
        ${rows}
        <div class="c sh g" style="top:1250px;font-size:44px">GIOCA GRATIS</div>
        <div class="c sh" style="top:1330px;font-size:30px">${esc(SITE.toUpperCase())}</div>
        <div class="c sh cy" style="top:1420px;font-size:28px">LINK IN BIO</div>`;
    })()
  };
  const out = {};
  for (const [name, body] of Object.entries(cards)) {
    await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`);
    await page.evaluate(() => document.fonts.ready);
    out[name] = path.join(dir, `card-${name}.png`);
    await page.screenshot({ path: out[name], omitBackground: true });
  }
  await ctx.close();
  return out;
}

// ── 4. Assemble ─────────────────────────────────────────────────────────────
async function assemble(rawPath, cuts, cards, outPath) {
  // game footage 960×1400 → 1080×1575, under the 250 px band, on a dark sky
  const parts = cuts.map((c, i) => `[0:v]trim=${c.from.toFixed(2)}:${c.to.toFixed(2)},setpts=PTS-STARTPTS[g${i}]`);
  const concat = `${cuts.map((_, i) => `[g${i}]`).join('')}concat=n=${cuts.length}:v=1:a=0[game]`;
  const play = cuts.reduce((s, c) => s + (c.to - c.from), 0);
  const END = 6;
  const total = play + END;
  // where the boss cut starts in the edited timeline
  const bossAt = cuts.length > 1 ? cuts[0].to - cuts[0].from + 1.5 : null;
  const f = [
    ...parts, concat,
    `[game]scale=1080:-2:flags=lanczos,tpad=stop_mode=clone:stop_duration=${END}[gs]`,
    `color=c=0x03041a:s=1080x1920:r=${FPS}:d=${total.toFixed(2)}[bg]`,
    '[bg][gs]overlay=0:250:shortest=1[v0]',
    `[v0][1:v]overlay=0:0:enable='lt(t,${play.toFixed(2)})'[v1]`,
    "[2:v]format=rgba,fade=t=out:st=2.6:d=0.4:alpha=1[hook]",
    "[v1][hook]overlay=0:0:enable='lt(t,3)'[v2]",
    bossAt != null ? `[v2][3:v]overlay=0:0:enable='between(t,${bossAt.toFixed(2)},${(bossAt + 1.6).toFixed(2)})'[v3]` : '[v2]null[v3]',
    `[4:v]format=rgba,fade=t=in:st=${play.toFixed(2)}:d=0.4:alpha=1[endc]`,
    `[v3][endc]overlay=0:0:enable='gte(t,${play.toFixed(2)})'[out]`
  ].join(';');
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', rawPath,
    '-loop', '1', '-i', cards.top, '-loop', '1', '-i', cards.hook, '-loop', '1', '-i', cards.boss, '-loop', '1', '-i', cards.end,
    '-filter_complex', f, '-map', '[out]', '-t', total.toFixed(2), '-r', String(FPS),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outPath]);
  return total;
}

async function fetchBoard(info) {
  if (!BOARD) return null;
  try {
    const res = await fetch(`${BOARD.replace(/\/$/, '')}/api/leaderboard/daily?day=${info.day}`);
    const json = await res.json();
    return json.success ? json.data : null;
  } catch (e) {
    console.warn('board not available:', e.message);
    return null;
  }
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'reel-'));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const raw = path.join(tmp, 'gameplay.mp4');
    console.log('Bot in volo…');
    const rec = await recordGameplay(browser, raw);
    const cuts = pickCuts(rec);
    console.log('Eventi:', rec.events.filter(e => e.type !== 'perk').map(e => `${e.type}${e.wave ? e.wave : ''}@${(e.f / FPS).toFixed(0)}s`).join(' '));
    console.log(`Fine run: wave ${rec.final.wave}, ${rec.final.score} punti · tagli ${cuts.map(c => `${c.from.toFixed(1)}–${c.to.toFixed(1)}s`).join(', ')}`);
    const board = await fetchBoard(rec);
    const cards = await renderCards(browser, rec, board, tmp);
    const out = path.join(OUT_DIR, `sfida-${rec.number}${BOT_SEED !== 1 ? `-v${BOT_SEED}` : ''}.mp4`);
    const secs = await assemble(raw, cuts, cards, out);
    console.log(`Reel pronto: ${out} (${secs.toFixed(1)} s)`);
    if (KEEP) console.log(`File intermedi: ${tmp}`);
  } finally {
    await browser.close();
    if (!KEEP) fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
