// HUB navigation: GIOCA / HANGAR / NEGOZIO / CLASSIFICA (owner, 1 Jan 2027), in
// one bar at the bottom on phones and as a rail on the left on wide screens,
// where OPZIONI joins them (on phones it is an icon at the top of the home). It follows showScreen(). Also fills the lines of Storia, Sfida del giorno and Raid.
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
      if (s === 'menu') HomeView.set('play');
      options.classList.add('hidden');
      if (s === section) return;
      if (typeof playTone === 'function') playTone(990, 'square', 0.04, 0.08);
      OPEN[s] && OPEN[s]();
    });
  });
  nav.querySelectorAll('[data-nav-act]').forEach(btn => {
    btn.addEventListener('click', () => ACT[btn.dataset.navAct] && ACT[btn.dataset.navAct]());
  });

  // Opzioni lies over the section it was opened from: on a PC beside the rail
  const options = document.getElementById('settings-overlay');
  let section = '';
  function mark() {
    const open = !options.classList.contains('hidden');
    document.body.classList.toggle('opt-open', open);
    nav.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('is-on', !open && b.dataset.nav === section));
    nav.querySelector('[data-nav-act="settings"]').classList.toggle('is-on', open);
  }
  new MutationObserver(mark).observe(options, { attributes: true, attributeFilter: ['class'] });

  function sync(name) {
    section = SECTION[name];
    nav.classList.toggle('hidden', !section);
    document.body.classList.toggle('has-nav', !!section);
    nav.classList.toggle('no-mark', !['menu', 'hangar', 'shop', 'leaderboard'].includes(section));   // no entry of its own on phones
    mark();
    if (name === 'menu') refreshStory();
    if (name === 'leaderboard') refreshModes();
  }

  const origShow = window.showScreen;
  window.showScreen = function (name) {
    const r = origShow.apply(this, arguments);
    sync(name);
    return r;
  };

  // ── Home extras ──────────────────────────────────────────────────────────
  let dailyTimer = 0;
  async function refreshStory() {
    const camp = document.getElementById('base-campaign-sub');
    try {
      const res = await apiFetch('/game/campaign');
      if (res.success && camp) {
        let chapter = 1;
        (res.data.chapters || []).forEach((ch, i) => { if ((ch.levels || []).some(l => l.unlocked)) chapter = i + 1; });
        camp.textContent = `Capitolo ${chapter}`;
      }
    } catch (e) {}
  }

  // SFIDA DEL GIORNO and RAID, on top of the leaderboard
  async function refreshModes() {
    if (typeof RaidUI !== 'undefined') RaidUI.refreshTile().catch(() => {});
    const daily = document.getElementById('base-daily-sub');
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
          if (!document.getElementById('screen-leaderboard').classList.contains('active')) { clearInterval(dailyTimer); return; }
          tick();
        }, 1000);
      }
    } catch (e) {}
  }

  // the rail's NOVITÀ link mirrors the "unread" mark of the one in Opzioni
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
