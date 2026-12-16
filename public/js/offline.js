// ===== OFFLINE =====
// When the server can't be reached (no connection, or the API is down) the
// game no longer logs the player out: it shows this screen instead. From here
// a classic run can be played with the last loadout seen online; nothing is
// sent, so the run is not saved, ranked or paid (otherwise it would be an easy
// way to cheat). The installed app can open this screen with no connection at
// all, because the service worker keeps the page and its files (sw.js).
const OfflineUI = (() => {
  const KIT_KEY = 'gs_offline_kit';
  let listening = false;

  // Called with /game/profile data on every online classic start.
  function remember(data) {
    try {
      localStorage.setItem(KIT_KEY, JSON.stringify({
        abilities: data.abilities || [],
        skin: data.equipped_skin || 'default',
        best: data.max_score || 0
      }));
    } catch (e) { /* storage full or blocked: offline runs start bare */ }
  }

  function kit() {
    try { return JSON.parse(localStorage.getItem(KIT_KEY)) || null; } catch (e) { return null; }
  }

  function open() {
    if (typeof Music !== 'undefined') Music.play('menu');
    showScreen('offline');
    const k = kit();
    document.getElementById('offline-kit').textContent = k
      ? 'Userai le abilità e l\'aura della tua ultima partita online.'
      : 'Giocherai con la nave base, senza abilità.';
    if (!listening) {
      listening = true;
      // back online: reload to sign in again with fresh data
      window.addEventListener('online', () => {
        if (document.getElementById('screen-offline').classList.contains('active')) location.reload();
      });
    }
  }

  function play() {
    const k = kit() || { abilities: [], skin: 'default', best: 0 };
    const skin = SKINS[k.skin] ? k.skin : 'default';
    showScreen('game');
    startGame(buildLoadoutSlots(k.abilities), k.abilities, getEquippedSkinBoosts(skin), SKINS[skin]?.color || null,
      getEquippedSkinTrail(skin), getEquippedSkinStripes(skin), getSkinVisual(skin), { bestScore: k.best, offline: true });
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('offline-play')?.addEventListener('click', play);
    document.getElementById('offline-retry')?.addEventListener('click', () => location.reload());
  });

  return { remember, open, play };
})();
window.OfflineUI = OfflineUI;
