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
    const g = [typeof gameInstance !== 'undefined' && gameInstance, typeof campaignInstance !== 'undefined' && campaignInstance]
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

  // Show intro animation first
  await showIntro();

  // Check existing token
  const token = getToken();
  if (token) {
    const res = await apiFetch('/auth/me');
    if (res.success) {
      setNickname(res.data.nickname);
      showMainMenu();
      runWelcomeFlow();
      return;
    } else {
      clearToken();
    }
  }

  showLoginScreen();
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
