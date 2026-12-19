// Phone BACK button (and the browser's back), owner's rules Dec 2026:
//  - in a run: pause (the pause menu has ARRENDITI); back again resumes;
//    on the GAME OVER screen it returns like a tap;
//  - an open popup closes first;
//  - any other screen goes back to BASE (or to its own INDIETRO target);
//  - on BASE (or the login screen) it asks, then leaves the game.
// It works by keeping one extra history entry: a back press lands on it
// (popstate), we handle it and put the entry back. To leave, we go back past it.
(function () {
  if (!window.history || !history.pushState) return;
  const GUARD = { lunabitGuard: true };
  let leaving = false;

  function arm() {
    if (leaving) return;
    try { history.pushState(GUARD, ''); } catch (e) {}
  }

  function liveRun() {
    const list = [
      typeof gameInstance !== 'undefined' ? gameInstance : null,
      typeof campaignInstance !== 'undefined' ? campaignInstance : null,
      typeof dailyInstance !== 'undefined' ? dailyInstance : null,
      typeof raidInstance !== 'undefined' ? raidInstance : null,
      typeof challengeInstance !== 'undefined' ? challengeInstance : null
    ];
    return list.find(g => g && g.gs) || null;
  }

  function activeScreen() {
    const el = document.querySelector('.screen.active');
    return el ? el.id.replace(/^screen-/, '') : '';
  }

  // Close the top-most open popup through its own close/cancel button, so its
  // handler cleans up as usual. Popups without one (a geode opening, the
  // recovery code that must be read) are left alone.
  function closePopup() {
    const alert = document.getElementById('arcade-alert');
    if (alert && !alert.classList.contains('hidden')) {
      const cancel = alert.querySelector('#arcade-alert-cancel');
      (cancel && !cancel.classList.contains('hidden') ? cancel : alert.querySelector('#arcade-alert-ok')).click();
      return true;
    }
    const open = [...document.querySelectorAll('.overlay:not(.hidden)')]
      .filter(el => getComputedStyle(el).display !== 'none');
    if (open.length) {
      const btn = open[open.length - 1].querySelector('[id$="-close"], [id$="-cancel"], [id$="-back"]');
      if (btn && !btn.disabled) btn.click();
      return true; // a popup without a close button swallows the press
    }
    const quit = document.getElementById('quit-screen');
    if (quit && !quit.classList.contains('hidden')) { document.getElementById('quit-back')?.click(); return true; }
    return false;
  }

  async function askToLeave() {
    const ok = await arcadeConfirm('Vuoi uscire dal gioco?', 'ESCI');
    if (!ok) return;
    leaving = true;
    // Back past our entry: an installed app closes, a browser tab goes back.
    try { history.back(); } catch (e) {}
    // Nothing to go back to (app opened straight here): the goodbye screen.
    setTimeout(() => {
      if (document.visibilityState === 'visible' && typeof window.quitGame === 'function') {
        leaving = false;
        window.quitGame();
        arm();
      }
    }, 400);
  }

  function handleBack() {
    const run = liveRun();
    if (run && activeScreen() === 'game') {
      const gs = run.gs;
      if (gs.gameOver) { run.canvas && run.canvas.dispatchEvent(new MouseEvent('click')); return; }
      if (closePopup()) return;
      if (!gs.perkChoice) run._pauseToggle();
      return;
    }
    if (closePopup()) return;

    const screen = activeScreen();
    if (screen === 'menu' || screen === 'login' || screen === 'intro' || screen === 'offline') {
      askToLeave();
      return;
    }
    // screens with their own INDIETRO know where they come from
    const back = document.querySelector('.screen.active .btn-back, .screen.active [id$="-back"]');
    const hub = ['crates', 'collection', 'skins', 'leaderboard', 'pass', 'missions'];
    if (back && !hub.includes(screen)) { back.click(); return; }
    if (typeof showMainMenu === 'function') showMainMenu();
  }

  window.addEventListener('popstate', () => {
    if (leaving) return;
    try { handleBack(); } finally { arm(); }
  });

  // Chrome only honours a history entry pushed after the user touched the
  // page, so arm on the first interaction (and right away, for other browsers).
  arm();
  const firstTouch = () => {
    arm();
    window.removeEventListener('pointerdown', firstTouch, true);
    window.removeEventListener('keydown', firstTouch, true);
  };
  window.addEventListener('pointerdown', firstTouch, true);
  window.addEventListener('keydown', firstTouch, true);
})();
