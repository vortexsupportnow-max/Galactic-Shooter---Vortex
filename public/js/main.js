// ===== MAIN ENTRY POINT =====

function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => {
    s.classList.remove('active');
    s.style.display = '';
  });
  const screen = document.getElementById(`screen-${name}`);
  if (screen) {
    screen.style.display = 'flex';
    screen.classList.add('active');
  }

  if (name === 'game') Fullscreen.onGameStart();

  // Stop game when leaving game screen
  if (name !== 'game') {
    if (typeof Music !== 'undefined') { Music.play('menu'); Music.setDuck(1); }
    if (gameInstance) gameInstance.stop();
    if (typeof campaignInstance !== 'undefined' && campaignInstance) campaignInstance.stop();
    if (typeof dailyInstance !== 'undefined' && dailyInstance) dailyInstance.stop();
  }
}

// ===== FULL SCREEN (PC) =====
// The whole page goes full screen (browser bars and taskbar hidden); the
// playfield stays portrait in the middle with the side HUD panels.
// - Settings "Schermo intero quando inizi una partita" (on by default):
//   starting a run asks for it, and so does the first key/click of the run
//   if the browser refused because the click was too long ago.
// - ESC is the pause key: on Chrome/Edge the Keyboard Lock API keeps it for
//   the game (hold ESC to leave full screen); everywhere, leaving full screen
//   during a run pauses it.
const Fullscreen = (() => {
  const doc = document.documentElement;
  const supported = () => !!(document.fullscreenEnabled && doc.requestFullscreen) && !(typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE);
  const active = () => !!document.fullscreenElement;
  let wantThisRun = false;
  let leftOnPurpose = false;

  async function enter() {
    if (!supported() || active()) return;
    try {
      await doc.requestFullscreen({ navigationUI: 'hide' });
      if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {});
    } catch (e) { /* needs a user gesture: retried on the next key/click */ }
  }
  function exit() {
    if (!active()) return;
    leftOnPurpose = true;
    document.exitFullscreen().catch(() => {});
  }
  function toggle() { active() ? exit() : (leftOnPurpose = false, enter()); }

  function runningGame() {
    const g = [typeof gameInstance !== 'undefined' && gameInstance, typeof campaignInstance !== 'undefined' && campaignInstance,
      typeof dailyInstance !== 'undefined' && dailyInstance]
      .find(x => x && x.gs && !x.gs.gameOver);
    return g || null;
  }

  function onGameStart() {
    if (!supported()) return;
    wantThisRun = window.gameSettings && window.gameSettings.fullscreen !== false && !leftOnPurpose;
    if (wantThisRun) enter();
  }

  function retry() {
    if (wantThisRun && !active() && document.getElementById('screen-game').classList.contains('active')) enter();
  }

  function syncButton() {
    const btn = document.getElementById('btn-fullscreen');
    if (!btn) return;
    btn.classList.toggle('hidden', !supported());
    btn.classList.toggle('is-on', active());
    btn.querySelector('.fs-txt').textContent = active() ? 'ESCI (TIENI ESC)' : 'SCHERMO INTERO';
  }

  document.addEventListener('fullscreenchange', () => {
    syncButton();
    if (!active()) {
      if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock();
      wantThisRun = false;          // the player left: don't pull them back in this run
      const g = runningGame();
      if (g && !g.gs.paused && !g.gs.perkChoice) g._pauseToggle();
    }
  });
  document.addEventListener('keydown', retry);
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#btn-fullscreen')) retry(); });
  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-fullscreen');
    if (btn) btn.addEventListener('click', e => { e.stopPropagation(); toggle(); btn.blur(); });
    syncButton();
  });

  return { supported, active, enter, exit, toggle, onGameStart };
})();
window.Fullscreen = Fullscreen;

// ===== INSTALLABLE APP (PWA) =====
// public/manifest.webmanifest + public/sw.js. Android/desktop Chrome offer an
// install prompt we keep for the INSTALLA L'APP button (Settings); iPhone has
// no prompt, so the button explains Share → Add to Home Screen.
const AppInstall = (() => {
  let deferred = null;
  const standalone = () => window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const available = () => !standalone() && (!!deferred || isIOS());

  function sync() {
    const show = available();
    const btn = document.getElementById('btn-install-app');
    if (btn) btn.classList.toggle('hidden', !show);
    const t = document.getElementById('settings-app-title');
    if (t) t.classList.toggle('hidden', !show);
  }

  async function install() {
    if (deferred) {
      deferred.prompt();
      const { outcome } = await deferred.userChoice.catch(() => ({ outcome: 'dismissed' }));
      if (outcome === 'accepted') deferred = null;
      sync();
      return;
    }
    if (isIOS()) {
      arcadeAlert('Per installare il gioco su iPhone/iPad:\n1. Apri questa pagina con Safari\n2. Tocca il pulsante Condividi (il quadrato con la freccia)\n3. Scegli "Aggiungi alla schermata Home"');
    }
  }

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; sync(); });
  window.addEventListener('appinstalled', () => { deferred = null; sync(); });
  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-install-app');
    if (btn) btn.addEventListener('click', install);
    sync();
  });

  // The sandbox is a single offline file: no service worker there
  if ('serviceWorker' in navigator && !window.SandboxServer && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
  return { available, install, standalone };
})();
window.AppInstall = AppInstall;

// ===== INTRO ANIMATION =====
function showIntro() {
  return new Promise(resolve => {
    const introEl = document.getElementById('screen-intro');
    if (!introEl) { resolve(); return; }

    // Populate intro starfield
    initStarField('introStars');

    // Make sure intro is visible
    introEl.style.display = 'flex';
    introEl.classList.add('active');

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      introEl.classList.add('intro-exit');
      setTimeout(() => {
        introEl.style.display = 'none';
        introEl.classList.remove('active', 'intro-exit');
        resolve();
      }, 600);
    };

    // Auto-advance after 3.5 seconds
    const timer = setTimeout(finish, 3500);

    // Skip on tap/click
    introEl.addEventListener('click', () => { clearTimeout(timer); finish(); }, { once: true });
  });
}

// The section screens are laid out for a small window: on a big monitor their
// content grows with it (css/orbita.css reads --z)
function fitScreens() {
  const w = window.innerWidth, h = window.innerHeight;
  const z = w < 900 ? 1 : Math.max(1, Math.min(2.6, w / 1180, h / 640));
  document.documentElement.style.setProperty('--z', z.toFixed(3));
}
fitScreens();
window.addEventListener('resize', fitScreens);

async function init() {
  // Init all handlers
  initAuthHandlers();
  initMenuHandlers();
  initModeSelectHandlers();
  initSlotSelectHandlers();
  initCrateHandlers();
  initLeaderboardHandlers();
  initCollectionHandlers();
  initSkinHandlers();
  initSkinFilterHandlers();
  initSettingsHandlers();
  initTutorialHandlers();
  initWheelHandlers();
  initAbilityInfoHandlers();
  initPassHandlers();
  initPatchNotesHandlers();
  initStreakHandlers();
  initAccountSecurityHandlers();

  // Init login starfield
  initStarField('loginStars');

  // Sprites are unpacked and the canvas fonts loaded before anything is drawn
  await Promise.race([
    Promise.all([SpriteBook.ready, ...['800 20px "Sofia Sans Extra Condensed"', '400 12px B612', '700 12px B612'].map(f => document.fonts.load(f))]).catch(() => {}),
    new Promise(r => setTimeout(r, 4000))
  ]);

  // Show intro animation first
  await showIntro();

  // Check existing token
  const token = getToken();
  if (token) {
    const res = await apiFetch('/auth/me');
    if (res.success) {
      window.lastAuthMe = { at: Date.now(), data: res.data }; // reused by the terms check
      setNickname(res.data.nickname);
      setGuest(!!res.data.guest);
      // a guest's token is the account: the server renews it on every start
      if (res.data.token) setToken(res.data.token);
      if (typeof showRenameNotice === 'function') await showRenameNotice(res.data.renamedTo);
      afterSignIn();
      return;
    } else if ((res.offline || res.unavailable) && typeof OfflineUI !== 'undefined') {
      // no connection or the server is down: keep the account (a guest would
      // lose it for good) and offer a run that isn't saved
      OfflineUI.open();
      return;
    } else {
      clearToken(); // invalid session, deleted or suspended account
    }
  }

  if (navigator.onLine === false && typeof OfflineUI !== 'undefined') { OfflineUI.open(); return; }
  showLoginScreen();
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
