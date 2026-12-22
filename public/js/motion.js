// ===== MOTION =====
// The opening (sunrise on the Moon, the wordmark falls into place exactly where
// the home keeps it), the take-off when a run starts, and the small reactions of
// the interface. Everything else is CSS (css/motion.css).

const calmMotion = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

// Resolves when the opening is over; the next showScreen() hides it, so the
// Moon and the wordmark never blink between the opening and the home.
function showIntro() {
  return new Promise(resolve => {
    const el = document.getElementById('screen-intro');
    if (!el || calmMotion()) { resolve(); return; }
    el.querySelectorAll('.intro-mark path').forEach((p, i) => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');   // keeps the letter's own transform
      p.replaceWith(g); g.append(p); g.style.setProperty('--i', i);
    });
    el.style.display = 'flex';
    el.classList.add('active', 'is-playing');
    MenuBackdrop.play('sunrise', 3300);
    let done = false;
    const finish = skipped => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      if (skipped) MenuBackdrop.stop();
      el.classList.add('is-over');
      resolve();
    };
    const onKey = e => { if (!e.repeat) finish(true); };
    const timer = setTimeout(finish, 3700);
    el.addEventListener('click', () => finish(true), { once: true });
    document.addEventListener('keydown', onKey);
  });
}

// GIOCA: the slabs leave, the ship takes off from the Moon, the run begins.
// The profile is fetched meanwhile; ui.js waits for `homeLaunch` before starting.
window.homeLaunch = null;
function launchFromHome() {
  const home = document.getElementById('screen-menu');
  if (calmMotion() || !home.classList.contains('active')) { window.homeLaunch = null; return; }
  home.classList.add('is-leaving');
  MenuBackdrop.play('launch', 680);
  try { playTone(90, 'sawtooth', 0.5, 0.06); setTimeout(() => playTone(180, 'sawtooth', 0.35, 0.05), 140); } catch (e) {}
  window.homeLaunch = new Promise(r => setTimeout(r, 660));
}

(function () {
  // Screens: remember which way the player moves along the bar, so the new page
  // comes in from that side
  const ORDER = ['menu', 'crates', 'collection', 'skins', 'leaderboard', 'pass', 'missions', 'advent', 'streak'];
  let from = 'menu';
  const show = window.showScreen;
  window.showScreen = function (name) {
    const a = ORDER.indexOf(from), b = ORDER.indexOf(name);
    document.documentElement.style.setProperty('--dir', a >= 0 && b >= 0 && b < a ? -1 : 1);
    from = name;
    document.getElementById('screen-menu').classList.remove('is-leaving');
    const r = show.apply(this, arguments);
    const on = document.querySelector('#app-nav .is-on');
    if (on) document.getElementById('app-nav').style.setProperty('--at', [...on.parentNode.querySelectorAll('.app-nav-btn')].indexOf(on));
    return r;
  };

  // Money: the number jumps when it changes
  const seen = new WeakMap();
  const bump = new MutationObserver(list => list.forEach(m => {
    const el = (m.target.nodeType === 3 ? m.target.parentNode : m.target), now = el && el.textContent;
    if (!el || seen.get(el) === now) return;
    const first = !seen.has(el);
    seen.set(el, now);
    if (first || calmMotion() || !el.animate) return;
    el.animate([{ transform: 'translateY(-0.35em)', color: '#d8bb7c' }, { transform: 'none', color: '#d8bb7c', offset: 0.45 }, {}], { duration: 520, easing: 'cubic-bezier(.2,1.6,.4,1)' });
  }));
  document.querySelectorAll('.home-cur > span, .header-currency span').forEach(el => bump.observe(el, { childList: true, characterData: true, subtree: true }));
})();
