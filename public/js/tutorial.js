// ===== TUTORIAL =====
// What a brand-new pilot meets on the very first sign-in, in three parts:
//   1. a training flight (TutorialGame): move, shoot, dodge, four creatures,
//      weapon cores, abilities, Overdrive. Nobody dies, nothing is saved;
//   2. the welcome gift (POST /game/claim-tutorial-reward, once per account);
//   3. a guided tour on the real screens (Tour): open the first crate with the
//      gems of the gift, equip the ability, how stars and mastery raise it.
// Every part can be skipped; Settings → RIVEDI IL TUTORIAL starts it again
// (no second gift: the server decides).

const TUT_TOUCH = () => typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE;
const TUT_ABILITY = 'missile_salvo';     // lent for the ability lesson

// One lesson: text (touch / PC), goal, enter() sets it up, update() says when
// it is done; t.count of t.total is shown next to the goal (`kills`: by kills).
const TUTORIAL_LESSONS = [
  {
    title: 'Muovi la nave',
    touch: 'Trascina il dito dove vuoi sullo schermo: la nave lo segue.',
    pc: 'Usa WASD o le frecce. Con SHIFT vai piano e sei più preciso.',
    goal: 'Raggiungi i tre segnali',
    enter(g, t) { t.beacons = [{ x: 110, y: 430 }, { x: 370, y: 370 }, { x: 240, y: 560 }]; t.total = 3; },
    update(g, t) {
      const p = g.gs.player, b = t.beacons[0];
      if (b && Math.hypot(b.x - p.x, b.y - p.y) < 34) {
        t.beacons.shift(); t.count++;
        g.gs.particles.emit(b.x, b.y, 18, '#ffffff', { speed: 4, decay: 0.04 });
        Sounds.powerup();
      }
      return !t.beacons.length;
    }
  },
  {
    title: 'Spari da solo',
    text: 'I tuoi colpi verdi partono sempre da soli. Tu pensa a stare sotto il bersaglio.',
    goal: 'Abbatti cinque creature', kills: true,
    enter(g, t) {
      t.total = 5;
      [[90, 310], [165, 275], [240, 260], [315, 275], [390, 310]].forEach(([x, y], i) =>
        g.gs.enemies.push(new Enemy('basic', x, -30 - i * 22, 1, { slot: { x, y }, entryDelay: 900 + i * 140 })));
    },
    update(g, t) { return t.count >= 5; }
  },
  {
    title: 'Schiva i colpi',
    text: 'I colpi rossi fanno male, ma conta solo il punto al centro della nave. Passa nei buchi con piccoli movimenti. Qui le tue armi sono spente.',
    goal: 'Schiva tre raffiche',
    enter(g, t) {
      t.total = 3; t.wait = 3200; t.volley = 0; t.holdFire = true; t.hitbox = true;
      const e = new Enemy('medium', 240, -30, 1, { slot: { x: 240, y: 280 }, entryDelay: 600 });
      g.gs.enemies.push(e); t.target = e;
    },
    update(g, t, dt) {
      const gs = g.gs, p = gs.player, e = t.target;
      t.wait -= dt;
      if (t.wait > 0) return false;
      if (t.volley && !t.hit) { t.count++; Sounds.powerup(); }
      t.hit = false;
      if (t.count >= 3 || t.volley >= 8) { gs.enemies = []; return true; }   // nobody gets stuck here
      t.volley++; t.wait = 3000;
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      for (const off of [-0.6, -0.36, -0.12, 0.12, 0.36, 0.6]) {
        gs.bullets.push(new Bullet(e.x, e.y + 12, Math.cos(a + off) * 3, Math.sin(a + off) * 3, 10, 'enemy', {}));
      }
      return false;
    }
  },
  {
    title: 'Kamikaze', creature: 'kamikaze',
    text: 'Si ferma, gira su se stesso e poi si lancia contro di te. Aspetta lo scatto e spostati di lato.',
    goal: 'Evitane o abbattine due', kills: true,
    enter(g, t) { t.total = 2; [130, 350].forEach((x, i) => g.later(2400 + i * 2600, () => g.creature('kamikaze', x, 270))); },
    update: (g, t) => g.lessonOver(t)
  },
  {
    title: 'Cecchino', creature: 'sniper',
    text: 'La linea che ti segue è la sua mira. Quando smette di seguirti sta per sparare: esci dalla linea, poi colpiscilo.',
    goal: 'Abbatti il cecchino', kills: true,
    enter(g, t) { t.total = 1; g.later(2400, () => g.creature('sniper', 240, 275)); },
    update: (g, t) => g.lessonOver(t)
  },
  {
    title: 'Divisore', creature: 'splitter',
    text: 'Quando lo distruggi si spezza in due pezzi più veloci. Resta sotto e finisci anche quelli.',
    goal: 'Abbatti lui e i suoi pezzi', kills: true,
    enter(g, t) { t.total = 3; g.later(2200, () => g.creature('splitter', 240)); },
    update: (g, t) => g.lessonOver(t)
  },
  {
    title: 'Potenzia l\'arma',
    text: 'Le creature lasciano cadere i nuclei P. Raccogline abbastanza e l\'arma sale di livello, fino al 6. Se perdi una vita scende di uno.',
    goal: 'Raccogli il nucleo P',
    enter(g, t) { t.total = 1; t.core = 1600; },
    update(g, t, dt) {
      const gs = g.gs, p = gs.player;
      if (p.weaponLevel > t.weapon) { t.count = 1; return true; }
      t.core -= dt;
      if (t.core <= 0 && !gs.pickups.some(k => k.kind === 'core')) {
        p.cores = p.coresForNext - 1;                       // this one levels it up
        gs.pickups.push(new Pickup('core', Math.max(60, Math.min(420, 480 - p.x)), 230));
        t.core = 1200;
      }
      return false;
    }
  },
  {
    title: 'Usa un\'abilità', mark: 'ability',
    touch: 'Ti presto Missile Salvo. Tocca il primo tasto in basso: poi si ricarica e la puoi riusare. In partita ne porti tre.',
    pc: 'Ti presto Missile Salvo. Premi Q: poi si ricarica e la puoi riusare. In partita ne porti tre, su Q, E e R.',
    goal: 'Lancia Missile Salvo',
    enter(g, t) {
      t.total = 1;
      g.gs.abilitySlots[0] = g._makeSlot({ ...ABILITIES[TUT_ABILITY], level: 5 });
      g.squad(1400);
      t.used = g.gs.abilitiesUsed;
    },
    update(g, t, dt) {
      if (!t.count && g.gs.abilitiesUsed > t.used) { t.count = 1; t.after = 2600; }
      if (!t.count) { if (!g.gs.enemies.length) g.squad(0); return false; }
      return (t.after -= dt) <= 0;
    }
  },
  {
    title: 'Overdrive', mark: 'od',
    touch: 'Abbattere creature e sfiorare i colpi carica il tubo Overdrive in basso. Quando è pieno toccalo: sei secondi di fuoco potenziato e punti doppi.',
    pc: 'Abbattere creature e sfiorare i colpi carica l\'Overdrive. Quando è pieno premi SPAZIO: sei secondi di fuoco potenziato e punti doppi.',
    goal: 'Attiva l\'Overdrive',
    enter(g, t) { t.total = 1; g.gs.od = 100; g.squad(600); },
    update(g, t, dt) {
      if (!t.count && g.gs.odTimer > 0) { t.count = 1; t.after = 4200; g.squad(0); }
      if (!t.count) { g.gs.od = 100; if (!g.gs.enemies.length) g.squad(0); return false; }
      return (t.after -= dt) <= 0;
    }
  }
];

class TutorialGame extends GalacticGame {
  // Resolves 'done' (all lessons), 'skip' or 'left' (another screen opened)
  play(look) {
    const lo = look || {};
    return new Promise(resolve => {
      this._resolve = resolve;
      // offline: no run id is asked and nothing is ever sent
      this.start([null, null, null], [], null, lo.color || null, lo.trail || null, lo.stripes || null, lo.visual || null, { offline: true });
    });
  }

  _end(outcome) {
    const r = this._resolve;
    this._resolve = null;
    this._mark(null);
    TutorialPanel.hide();
    super.stop();
    if (r) r(outcome);
  }
  stop() { if (this._resolve) this._end('left'); else super.stop(); }

  // The base engine calls this once, from start()
  _spawnWave() {
    const gs = this.gs;
    gs.halted = true;                    // no wave flow: the lessons drive the run
    gs.waveAnnounce = 0;
    gs.waveName = 'Addestramento';
    gs.powerScale = gs.threatScale = 1;
    gs.coreChance = 0;
    this.lesson = -1;
    this._nextLesson();
  }

  _nextLesson() {
    const gs = this.gs, p = gs.player;
    this.lesson++;
    const L = TUTORIAL_LESSONS[this.lesson];
    if (!L) { this._end('done'); return; }
    gs.enemies = []; gs.spawnQueue = []; gs.boosters = [];
    for (const b of gs.bullets) if (b.owner === 'enemy') b.dead = true;
    p.hp = p.maxHp;
    this.t = { count: 0, total: 1, spawned: 0, weapon: p.weaponLevel, doneIn: 0 };
    L.enter(this, this.t);
    this._mark(L.mark);
    TutorialPanel.lesson(L, this.lesson, TUTORIAL_LESSONS.length);
  }

  later(ms, make) {
    this.t.pending = (this.t.pending || 0) + 1;
    this.gs.spawnQueue.push({ t: ms, make: () => { this.t.pending--; return make(); } });
  }
  creature(type, x, holdY) {
    const e = new Enemy(type, x, -30, 1);
    if (holdY) e.targetY = holdY;        // below the instruction panel
    return e;
  }
  squad(delay) {
    [[80, 330], [144, 292], [208, 270], [272, 270], [336, 292], [400, 330]].forEach(([x, y], i) =>
      this.gs.enemies.push(new Enemy('basic', x, -30 - i * 16, 1, { slot: { x, y }, entryDelay: delay + i * 90 })));
  }
  lessonOver(t) { return !t.pending && !this.gs.enemies.length; }

  _killEnemy(enemy, index) {
    super._killEnemy(enemy, index);
    if (TUTORIAL_LESSONS[this.lesson].kills) this.t.count++;
    this.gs.boosters = [];               // no surprises while learning
  }

  _onPlayerHit(x, y) {
    super._onPlayerHit(x, y);
    this.t.hit = true;
  }

  // Training: the hull is refilled, no life is ever lost
  _playerDeath() {
    const gs = this.gs, p = gs.player;
    p.hp = p.maxHp;
    p.invulnTimer = 2000;
    for (const b of gs.bullets) if (b.owner === 'enemy') b.dead = true;
    gs.floaters.add(240, 420, 'IN PARTITA QUI PERDI UNA VITA', '#ffffff', 7, 1800);
    Sounds.die();
  }
  _onGameOver() {}
  _scheduleDives() {}

  async _onSurrenderClick() {
    const gs = this.gs;
    if (!gs) return;
    if (await arcadeConfirm('Vuoi saltare l\'addestramento? Lo ritrovi nelle impostazioni.', 'SALTA') && this.gs === gs) this._end('skip');
  }

  _update(dt, now) {
    const gs = this.gs, t = this.t;
    const p = gs.player;
    if (t.holdFire) p.lastShot = now;     // the gun stays quiet while dodging
    super._update(dt, now);
    if (this.gs !== gs) return;
    if (t.doneIn > 0) {
      t.doneIn -= dt;
      if (t.doneIn <= 0) this._nextLesson();
      return;
    }
    const L = TUTORIAL_LESSONS[this.lesson];
    if (L.update(this, t, dt)) {
      t.count = Math.max(t.count, L.creature ? t.total : 0);
      t.doneIn = 1100;
      t.beacons = null;
      this._mark(null);
      Sounds.levelup();
    }
    TutorialPanel.status(Math.min(t.count, t.total), t.total, t.doneIn > 0);
  }

  // Which control the lesson is about: it pulses on the canvas HUD or, on wide
  // PC screens, in the side panel (CSS)
  _mark(what) {
    this._marked = what || null;
    document.body.classList.toggle('tut-ability', what === 'ability');
    document.body.classList.toggle('tut-od', what === 'od');
  }

  _drawWorldExtras(ctx, now) {
    const t = this.t;
    if (!t) return;
    if (t.hitbox) this.gs.player.showHitbox = true;
    const b = t.beacons && t.beacons[0];
    if (!b) return;
    const r = 24 + Math.sin(now * 0.006) * 4;
    ctx.save();
    ctx.translate(Math.round(b.x), Math.round(b.y));
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(r - 10, -r, 10, 3); ctx.fillRect(r - 3, -r, 3, 10); }
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  }

  _renderAnnouncements(ctx, gs, now) {
    super._renderAnnouncements(ctx, gs, now);
    if (!this._marked || document.body.classList.contains('hud-wide')) return;
    const H = hudSlotLayout(this.padB), a = 0.5 + Math.sin(now * 0.008) * 0.5;
    const b = this._marked === 'ability' ? H.bays[0] : H.od, w = b.s || b.w, h = b.s || b.h, x = b.x + w / 2, o = 3 + Math.round(a * 3);
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = '#ffffff'; ctx.lineWidth = 3; ctx.globalAlpha = 0.4 + a * 0.6;
    ctx.strokeRect(b.x - o, b.y - o, w + o * 2, h + o * 2);
    // an arrow dropping onto it
    const ay = H.top - 26 + a * 8;
    ctx.beginPath(); ctx.moveTo(x - 13, ay); ctx.lineTo(x + 13, ay); ctx.lineTo(x, ay + 15); ctx.fill();
    ctx.restore();
  }
}
let tutorialInstance = null;

// ── Instruction panel over the training flight ───────────────────────────────
const TutorialPanel = (() => {
  const $ = id => document.getElementById(id);
  let shown = '';

  function place() {
    const box = $('tutor-panel'), cv = $('gameCanvas');
    if (!box || box.classList.contains('hidden')) return;
    const r = cv.getBoundingClientRect(), w = box.parentElement.getBoundingClientRect();
    // just under the score, whether it sits on the playfield or in its own band
    const g = tutorialInstance, T = g ? g.padT : 0, k = r.height / (700 + T + (g ? g.padB : 0));
    const width = Math.min(r.width - 12, 820);
    box.style.width = `${width}px`;
    box.style.left = `${r.left - w.left + (r.width - width) / 2}px`;
    box.style.fontSize = `${Math.max(14, Math.min(30, width / 25))}px`;
    box.style.top = `${r.top - w.top + (T + (document.body.classList.contains('hud-wide') ? 10 : T ? 8 : 52)) * k}px`;
  }

  function lesson(L, i, n) {
    const box = $('tutor-panel');
    box.classList.remove('hidden', 'is-done');
    $('tutor-step').textContent = `${i + 1} di ${n}`;
    $('tutor-title').textContent = L.title;
    $('tutor-text').textContent = L.text || (TUT_TOUCH() ? L.touch : L.pc);
    $('tutor-goal-text').textContent = L.goal;
    const face = $('tutor-face');
    if (L.creature) {
      const e = new Enemy(L.creature, 24, 24, 1);
      e.festive = false;
      face.width = face.height = 48;
      const c = face.getContext('2d');
      c.clearRect(0, 0, 48, 48);
      try { e.draw(c); } catch (err) {}
    } else drawPortrait(face, 'irina');
    shown = '';
    place();
  }
  function status(count, total, done) {
    const key = `${count}/${total}/${done}`;
    if (key === shown) return;
    shown = key;
    $('tutor-count').textContent = total > 1 ? `${count}/${total}` : '';
    $('tutor-panel').classList.toggle('is-done', done);
  }
  function hide() { const b = $('tutor-panel'); if (b) b.classList.add('hidden'); }
  window.addEventListener('resize', () => setTimeout(place, 60));
  return { lesson, status, hide, place };
})();

// ── Guided tour: a spotlight on the real controls ────────────────────────────
const Tour = (() => {
  const $ = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let active = null;      // cancels the running step

  async function find(target, ms = 6000) {
    const until = Date.now() + ms;
    for (;;) {
      const el = typeof target === 'function' ? target() : document.querySelector(target);
      if (el && el.getBoundingClientRect().width > 0) return el;
      if (Date.now() > until) return null;
      await wait(100);
    }
  }

  // Lights up `target`. `press` = the player has to press it (or something in
  // it); otherwise AVANTI goes on. Resolves false when the tour is skipped.
  async function step(target, title, html, press, last) {
    const el = await find(target);
    if (!el) return true;                 // the screen changed shape: carry on
    el.scrollIntoView({ block: 'center' });
    const layer = $('tour');
    $('tour-title').textContent = title;
    $('tour-text').innerHTML = html;
    $('tour-next').classList.toggle('hidden', !!press);
    $('tour-next').textContent = last ? 'FATTO' : 'AVANTI';
    $('tour-skip').classList.toggle('hidden', !!last);
    drawPortrait($('tour-face'), 'irina');
    layer.classList.remove('hidden');
    layer.classList.toggle('is-press', !!press);
    return new Promise(resolve => {
      let raf = 0, over = false, tries = 4, nextTry = performance.now() + 250;
      const end = ok => {
        if (over) return; over = true;
        cancelAnimationFrame(raf);
        el.removeEventListener('click', onEl, true);
        $('tour-next').onclick = $('tour-skip').onclick = null;
        layer.classList.add('hidden');
        active = null;
        resolve(ok);
      };
      const onEl = () => setTimeout(() => end(true), 0);
      const follow = () => {
        raf = requestAnimationFrame(follow);
        if (!el.isConnected) { end(true); return; }
        const r = el.getBoundingClientRect(), pad = 6, W = innerWidth, H = innerHeight;
        // the lists fill in late and push things around: bring it back into view
        const nav = $('app-nav')?.getBoundingClientRect();
        const floor = nav && nav.width > nav.height && nav.top > 0 ? nav.top : H;
        if (tries && performance.now() > nextTry && (r.top < 0 || r.bottom > floor)) {
          tries--; nextTry = performance.now() + 250;
          el.scrollIntoView({ block: 'center' });
        }
        const x0 = Math.max(0, r.left - pad), y0 = Math.max(0, r.top - pad);
        const x1 = Math.min(W, r.right + pad), y1 = Math.min(H, r.bottom + pad);
        const put = (id, l, t, w, h) => { const s = $(id).style; s.left = `${l}px`; s.top = `${t}px`; s.width = `${Math.max(0, w)}px`; s.height = `${Math.max(0, h)}px`; };
        put('tour-t', 0, 0, W, y0); put('tour-b', 0, y1, W, H - y1);
        put('tour-l', 0, y0, x0, y1 - y0); put('tour-r', x1, y0, W - x1, y1 - y0);
        put('tour-hole', x0, y0, x1 - x0, y1 - y0);
        // the words go where there is more room
        const box = $('tour-box'), bh = box.offsetHeight, bw = box.offsetWidth;
        const below = H - y1, top = below > bh + 18 || below >= y0 ? Math.min(y1 + 14, H - bh - 10) : Math.max(10, y0 - bh - 14);
        box.style.top = `${top}px`;
        box.style.left = `${Math.max(10, Math.min(W - bw - 10, (x0 + x1) / 2 - bw / 2))}px`;
      };
      if (press) el.addEventListener('click', onEl, true);
      $('tour-next').onclick = () => end(true);
      $('tour-skip').onclick = () => end(false);
      active = () => end(false);
      follow();
    });
  }

  const profile = async () => {
    const res = await apiFetch('/game/profile');
    if (res.success) _profileData = res.data;
    return _profileData || {};
  };
  const closePopups = () => ['ability-info-overlay', 'slot-select-overlay'].forEach(id => $(id).classList.add('hidden'));

  async function firstCrate(p) {
    showCrateShop();
    document.querySelector('.crate-card[data-crate="mystery"]').click();
    await wait(400);
    const free = Number(p.free_mystery_crates || 0) > 0;
    if (!await step('#open-crate-btn', 'La tua prima cassa',
      free ? 'Le abilità si trovano nelle casse. Questa è gratis: aprila.' : 'Le abilità si trovano nelle casse. Aprine una con le 10 [[gem]] che hai appena ricevuto.', true)) return false;
    // the button is off while the crate opens and its scene plays
    await wait(300);
    const until = Date.now() + 120000;
    while (Date.now() < until && ($('open-crate-btn').disabled || document.querySelector('.lunar-stage'))) await wait(150);
    return true;
  }

  async function equip(p) {
    const id = p.abilities[0].ability_id, a = ABILITIES[id];
    const card = () => [...document.querySelectorAll('#ability-grid .ability-card:not(.locked)')]
      .find(c => c.querySelector('.ability-name')?.textContent === a.name);
    showCollection();
    await find(card);
    if (!getLoadout().includes(id)) {
      if (!await step(card, 'Monta l\'abilità', `Questo è l'Hangar. ${escapeHtml(a.name)} è tua: toccala.`, true)) return false;
      if (!await step('#ability-info-equip', 'Monta l\'abilità', 'Qui leggi cosa fa e quanto ci mette a ricaricarsi. Premi EQUIPAGGIA.', true)) return false;
      if (!await step('#slot-select-overlay .slot-buttons', 'Scegli lo slot',
        TUT_TOUCH() ? 'Sono i tre tasti che tocchi in partita. Per ora va bene il primo.' : 'Sono i tre tasti che premi in partita: Q, E e R. Per ora va bene il primo.', true)) return false;
    }
    if (!await step('#hangar-bay', 'Pronta al decollo', 'Qui vedi cosa porti in partita: tre abilità e l\'aura della nave.', false)) return false;
    return step(card, 'Potenziala',
      '<b>Stelle:</b> trova altre copie nelle casse.<br><b>Maestria:</b> usala in partita. Quando la barra è piena, confermi il livello con le monete [[coin]] da questa carta.<br>Stelle e maestria insieme fanno il livello, fino a 10.', false);
  }

  async function run() {
    let p = await profile(), ok = true;
    if (!(p.abilities || []).length && (Number(p.free_mystery_crates || 0) > 0 || (p.gems || 0) >= 10)) {
      ok = await firstCrate(p);
      if (ok) p = await profile();
    }
    if (ok && (p.abilities || []).length) ok = await equip(p);
    closePopups();
    showMainMenu();
    if (ok) HomeView.set('play');
    if (ok) await step('#btn-play .door-slab', 'Tocca a te', 'Ogni 5 wave arriva un boss. Battilo e scegli 1 upgrade su 3, che dura per tutta la partita. Buon volo, pilota!', false, true);
  }

  return { run, active: () => !!active, cancel: () => active && active() };
})();

// ── The whole flow ───────────────────────────────────────────────────────────
const Tutorial = (() => {
  const $ = id => document.getElementById(id);
  const doneKey = () => `gs_tutorial_done_${getNickname()}`;
  const tourKey = () => `gs_tour_${getNickname()}`;      // training done, tour still to do
  const store = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} };
  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  let running = false;

  // Resolves true on the main button, false on the other
  function card({ title, html, yes, no }) {
    $('tutorial-title').textContent = title;
    $('tutorial-body').innerHTML = html;
    $('tutorial-yes').textContent = yes;
    $('tutorial-no').textContent = no || '';
    $('tutorial-no').classList.toggle('hidden', !no);
    drawPortrait($('tutorial-face'), 'irina');
    $('tutorial-overlay').classList.remove('hidden');
    return new Promise(resolve => {
      const end = v => { $('tutorial-overlay').classList.add('hidden'); resolve(v); };
      $('tutorial-yes').onclick = () => end(true);
      $('tutorial-no').onclick = () => end(false);
    });
  }

  async function claimGift() {
    const res = await apiFetch('/game/claim-tutorial-reward', { method: 'POST', body: '{}' });
    if (!res.success) return false;
    if (_profileData) {
      _profileData.achievements = _profileData.achievements || [];
      if (!_profileData.achievements.some(a => a.achievement_id === 'tutorial_done')) {
        _profileData.achievements.push({ achievement_id: 'tutorial_done', unlocked_at: new Date().toISOString() });
      }
    }
    updateCurrency();
    return true;
  }
  const GIFT = '<div class="tutorial-gift">[[coin]] 1.000 monete<br>[[gem]] 10 gemme</div>';

  async function tour() {
    await Tour.run();
    store(tourKey(), null);
  }

  async function run() {
    if (running) return;
    running = true;
    try {
      const start = await card({
        title: 'Benvenuto, pilota!',
        html: 'Sono la comandante Irina Sol, Base Lunare Selene. Prima di mandarti là fuori facciamo un volo di prova: due minuti e sai fare tutto.',
        yes: 'INIZIA', no: 'SALTA IL TUTORIAL'
      });
      let outcome = 'skip';
      if (start) {
        const skin = _profileData?.equipped_skin || 'default';
        if (!tutorialInstance) tutorialInstance = new TutorialGame();
        showScreen('game');
        tutorialInstance._resizeCanvas();
        outcome = await tutorialInstance.play({
          color: SKINS[skin]?.color || null, trail: getEquippedSkinTrail(skin),
          stripes: getEquippedSkinStripes(skin), visual: getSkinVisual(skin)
        });
        if (outcome === 'left') return;   // e.g. signed out: it starts over next time
      }
      showMainMenu();
      store(doneKey(), '1');
      const gift = await claimGift();
      if (!start) {
        if (gift) await card({ title: 'Come vuoi tu', html: `Se cambi idea trovi il tutorial nelle impostazioni. Questo è il tuo pacchetto iniziale:${GIFT}`, yes: 'GRAZIE' });
        return;
      }
      store(tourKey(), '1');
      const more = await card({
        title: outcome === 'done' ? 'Ottimo volo!' : 'Va bene così',
        html: (gift ? `Questo è il tuo pacchetto iniziale:${GIFT}` : '') + 'Adesso ti mostro come montare le abilità sulla nave e come potenziarle.',
        yes: 'ANDIAMO', no: 'FACCIO DA SOLO'
      });
      if (more) await tour(); else store(tourKey(), null);
    } finally { running = false; }
  }

  // First sign-in ever of this account? Returns true when something was shown.
  async function maybeRun() {
    if (read(tourKey())) { await tour(); return true; }    // left halfway
    if (read(doneKey())) return false;
    let p = _profileData;
    if (!p || !Array.isArray(p.achievements)) {
      const res = await apiFetch('/game/profile');
      if (!res.success) return false;                       // don't guess: ask again next time
      p = _profileData = res.data;
    }
    if (p.achievements.some(a => a.achievement_id === 'tutorial_done')) { store(doneKey(), '1'); return false; }
    await run();
    return true;
  }

  function init() {
    $('btn-tutorial')?.addEventListener('click', () => { $('settings-overlay').classList.add('hidden'); run(); });
    $('tutor-skip')?.addEventListener('click', () => { if (tutorialInstance) tutorialInstance._onSurrenderClick(); });
  }
  return { init, run, maybeRun, running: () => running };
})();
