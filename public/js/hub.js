// HUB navigation (Dec 2026 HUD patch): the five sections BASE / SHOP /
// HANGAR / CLASSIFICA / PASS live in one bar, at the bottom on phones and as
// a rail on the left on wide screens. It shows on the sections (BASE has its
// own slabs) and follows showScreen(). Also fills the BASE extras: pilot avatar
// (the equipped aura) and the lines under CAMPAGNA / SFIDA DEL GIORNO.
(function () {
  const nav = document.getElementById('app-nav');
  if (!nav) return;

  // screen id → section
  const SECTION = {
    menu: 'menu', crates: 'shop', collection: 'hangar', skins: 'hangar',
    leaderboard: 'leaderboard', pass: 'pass', missions: 'pass', advent: 'pass', streak: 'pass'
  };
  const OPEN = {
    menu: () => showMainMenu(),
    shop: () => showCrateShop(),
    hangar: () => showCollection(),
    leaderboard: () => showLeaderboard(),
    pass: () => showSeasonPass()
  };
  const ACT = {
    profile: () => showProfile(),
    news: () => openPatchNotes(),
    settings: () => openSettings(),
    quit: () => quitGame()
  };

  // A page may close only a window it opened (or an installed app window), so
  // try that first and otherwise stop everything behind a goodbye screen.
  window.quitGame = quitGame;
  function quitGame() {
    if (window.Fullscreen) Fullscreen.exit();
    if (typeof Music !== 'undefined') Music.stop();
    const screen = document.getElementById('quit-screen');
    try { window.close(); } catch (e) {}
    setTimeout(() => {
      if (window.closed || !screen) return;
      screen.classList.remove('hidden');
      document.getElementById('quit-back').focus();
    }, 250);
  }
  const quitBack = document.getElementById('quit-back');
  if (quitBack) quitBack.addEventListener('click', () => {
    document.getElementById('quit-screen').classList.add('hidden');
    if (typeof Music !== 'undefined') Music.play('menu');
  });

  nav.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = btn.dataset.nav;
      if (btn.classList.contains('is-on') && s !== 'menu') return;
      if (typeof playTone === 'function') playTone(990, 'square', 0.04, 0.08);
      OPEN[s] && OPEN[s]();
    });
  });
  // the BASE slabs
  for (const [id, go] of [['home-shop', OPEN.shop], ['home-hangar', OPEN.hangar], ['home-board', OPEN.leaderboard], ['home-quit', quitGame]]) {
    document.getElementById(id)?.addEventListener('click', go);
  }
  nav.querySelectorAll('[data-nav-act]').forEach(btn => {
    btn.addEventListener('click', () => ACT[btn.dataset.navAct] && ACT[btn.dataset.navAct]());
  });

  function sync(name) {
    const section = SECTION[name];
    // BASE has its own slabs and tabs: the bar only belongs to the sections
    const bar = !!section && section !== 'menu';
    nav.classList.toggle('hidden', !bar);
    document.body.classList.toggle('has-nav', bar);
    nav.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('is-on', b.dataset.nav === section));
    if (name === 'menu') { paintAvatar(); refreshTiles(); }
  }

  const origShow = window.showScreen;
  window.showScreen = function (name) {
    const r = origShow.apply(this, arguments);
    sync(name);
    return r;
  };

  // ── BASE extras ───────────────────────────────────────────────────────────
  let avatarSkin = null;
  function paintAvatar() {
    const d = typeof _profileData !== 'undefined' ? _profileData : null;
    const el = document.getElementById('menu-avatar');
    if (d && typeof PilotStyle !== 'undefined') PilotStyle.paintMenu(d);
    if (!d || !el || typeof ShipRenderer === 'undefined') return;
    const skin = d.equipped_skin || 'default';
    if (skin === avatarSkin) return;
    try {
      el.innerHTML = `<img alt="" src="${ShipRenderer.previewURL(getSkinVisual(skin), 96)}">`;
      if (typeof PilotStyle !== 'undefined') PilotStyle.paintMenu(d);
      avatarSkin = skin;
    } catch (e) {}
  }

  let dailyTimer = 0;
  async function refreshTiles() {
    if (typeof RaidUI !== 'undefined') RaidUI.refreshTile().catch(() => {});
    const camp = document.getElementById('base-campaign-sub');
    const daily = document.getElementById('base-daily-sub');
    try {
      const res = await apiFetch('/game/campaign');
      if (res.success && camp) {
        let got = 0, max = 0, chapter = 1;
        (res.data.chapters || []).forEach((ch, i) => {
          const levels = ch.levels || [];
          if (!levels.some(l => l.unlocked)) return;
          chapter = i + 1;
          levels.forEach(l => { got += l.stars || 0; max += 3; });
        });
        camp.textContent = `Capitolo ${chapter}, ${got} stelle su ${max}`;
      }
    } catch (e) {}
    try {
      const res = await apiFetch('/game/daily');
      if (res.success && daily) {
        const me = res.data.me;
        const end = Date.now() + (res.data.msLeft || 0);
        const done = me && me.finished ? `Oggi sei #${me.rank}` : me && me.started ? 'Giocata' : 'Pronta';
        const tick = () => {
          const left = Math.max(0, end - Date.now());
          const h = Math.floor(left / 3600000), m = Math.floor(left / 60000) % 60, s = Math.floor(left / 1000) % 60;
          const t = [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
          daily.textContent = `${done}, scade tra ${t}`;
          document.getElementById('btn-base-daily')?.classList.toggle('is-ready', !(me && me.started));
        };
        clearInterval(dailyTimer);
        tick();
        dailyTimer = setInterval(() => {
          if (!document.getElementById('screen-menu').classList.contains('active')) { clearInterval(dailyTimer); return; }
          tick();
        }, 1000);
      }
    } catch (e) {}
  }

  if (typeof window.updateCurrency === 'function') {
    const origCur = window.updateCurrency;
    window.updateCurrency = async function () {
      const r = await origCur.apply(this, arguments);
      paintAvatar();
      return r;
    };
  }
  // the rail's NOVITÀ link mirrors the "unread" mark of the footer link
  const newsSrc = document.getElementById('btn-topbar-news');
  const newsDst = nav.querySelector('[data-nav-act="news"]');
  if (newsSrc && newsDst) {
    const mirror = () => newsDst.classList.toggle('has-news', newsSrc.classList.contains('has-news'));
    new MutationObserver(mirror).observe(newsSrc, { attributes: true, attributeFilter: ['class'] });
    mirror();
  }

  const active = document.querySelector('.screen.active');
  if (active) sync(active.id.replace('screen-', ''));
})();
