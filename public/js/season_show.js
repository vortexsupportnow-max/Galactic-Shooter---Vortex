// ===== SEASON PRESENTATION =====
// Full-screen reveal of the current season, told like stories: the title, one
// page per prize (auras fly their real ship, abilities show their icon) and a
// last page with everything together. A tap goes on, SALTA jumps to the end.
// The data is SEASON_INTRO in season_pass.js.

const RARITY_TEXT = { common: '#f3ecdf', rare: '#9fdcf0', epic: '#d2b3f2', legendary: '#f2c14e' };   // readable over the Moon
const SeasonShow = (function () {
  const $ = id => document.getElementById(id);
  const PAGE_MS = 3200;
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  let cfg = null, page = 0, pageAt = 0, raf = 0, cv = null, ctx = null, S = 1, W = 0, H = 0, wired = false;

  const prize = it => {
    const def = it.skin ? SKINS[it.skin] : ABILITIES[it.ability];
    return { ...it, name: def.name, rarity: def.rarity };
  };
  const last = () => cfg.items.length + 1;
  const day = iso => { const d = new Date(Date.parse(iso) + 3600000); return `${d.getUTCDate()} ${['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'][d.getUTCMonth()]}`; };
  const words = t => t.split(' ').map((w, i) => `<span class="show-word" style="--i:${i}"><span>${escapeHtml(w)}</span></span>`).join(' ');

  function render() {
    const text = $('season-show-text'), end = page === last();
    document.querySelectorAll('#season-show-steps i').forEach((el, i) => { el.className = i < page ? 'is-done' : i === page ? 'is-on' : ''; });
    $('season-show-end').classList.toggle('hidden', !end);
    $('season-intro-skip').classList.toggle('hidden', end);
    text.className = `season-show-text ${page === 0 ? 'is-title' : end ? 'is-end' : ''}`;
    if (page === 0) {
      text.innerHTML = `<h2>${words(cfg.title.charAt(0) + cfg.title.slice(1).toLowerCase())}</h2><p>Stagione ${cfg.number}${cfg.start ? `, dal ${day(cfg.start)} al ${day(cfg.end)}` : ''}</p>`;
    } else if (end) {
      text.innerHTML = `<h2>${words('Tutto questo, giocando')}</h2><ul>${cfg.items.map((it, i) => {
        const p = prize(it);
        const src = p.skin ? ShipRenderer.previewURL(getSkinVisual(p.skin), 128) : GameAssets.abilityIconURL(p.ability, p.rarity);
        return `<li style="--i:${i}"><img alt="" class="${p.skin ? 'is-ship' : ''}" src="${src}"><b>${p.name}</b><span>${p.where}</span></li>`;
      }).join('')}</ul>`;
    } else {
      const p = prize(cfg.items[page - 1]);
      text.innerHTML = `<p class="show-where">${p.where}</p><h2>${words(p.name)}</h2><p>${p.desc}</p><p class="show-rar" style="color:${RARITY_TEXT[p.rarity] || '#f3ecdf'}">${p.skin ? 'Aura' : 'Abilità'} ${rarityLabel(p.rarity).toLowerCase()}</p>`;
    }
    if (page) { try { playTone(page === last() ? 660 : 392 + page * 40, 'triangle', 0.16, 0.08); } catch (e) {} }
  }

  function go(to) {
    page = Math.min(last(), to);
    pageAt = performance.now();
    render();
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - (frame.last || 0) < 15) return;
    frame.last = now;
    const portrait = innerWidth / innerHeight < 0.9;
    const s = portrait ? innerWidth / 200 : innerHeight / 330, D = Math.min(3, Math.max(1, Math.round(s * Math.min(2, devicePixelRatio || 1))));
    const w = Math.ceil(innerWidth / s), h = Math.ceil(innerHeight / s);
    if (w !== W || h !== H || s !== S || cv.width !== w * D) { W = w; H = h; S = s; cv.width = W * D; cv.height = H * D; cv.style.width = `${W * S}px`; cv.style.height = `${H * S}px`; }
    ctx.setTransform(D, 0, 0, D, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#050609'; ctx.fillRect(0, 0, W, H);
    const t = calm() ? 9999 : now - pageAt, k = 1 - Math.pow(1 - Math.min(1, t / 700), 3);

    // the Moon drifts from page to page, always lit from the upper left
    const at = p => (p === 0 ? [0.5, portrait ? 1.02 : 1.30] : p === last() ? [0.5, 1.75] : [p % 2 ? 0.95 : 0.12, 1.18]);
    const a = at(Math.max(0, page - 1)), b = at(page);
    SpriteBook.draw(ctx, 'globe', 0, W * (a[0] + (b[0] - a[0]) * k), H * (a[1] + (b[1] - a[1]) * k) + 130);
    if (page && page < last()) { ctx.fillStyle = 'rgba(5,6,9,0.55)'; ctx.fillRect(0, 0, W, H); }
    MenuShow.draw(ctx, W, H, now);

    if (page && page < last()) {
      const p = prize(cfg.items[page - 1]);
      const x = Math.round(portrait ? W / 2 : W * 0.70), y0 = portrait ? H * 0.35 : H * 0.48, y = Math.round(y0 + (1 - k) * H * 0.5 + (calm() ? 0 : Math.sin(now / 700) * 3));
      const z = portrait ? 2 : 3;
      ctx.save(); ctx.translate(x, y); ctx.scale(z, z);
      if (p.skin) ShipRenderer.draw(ctx, 0, 0, getSkinVisual(p.skin), { time: now, thrust: 1.2 });
      else { const im = GameAssets.drawAbilityIcon(p.ability, p.rarity), q = portrait ? 48 : 40; ctx.drawImage(im, -q / 2, -q / 2, q, q); }
      ctx.restore();
    }
    if (page < last() && !calm() && t > PAGE_MS) go(page + 1);
  }

  function key(e) {
    if (e.key === 'Escape') { page === last() ? $('season-intro-close').click() : go(last()); return; }
    if (['Enter', ' ', 'ArrowRight', 'ArrowDown'].includes(e.key) && page < last()) { e.preventDefault(); go(page + 1); }
    else if (e.key === 'ArrowLeft' && page) go(page - 1);
  }

  function open(config) {
    cfg = config;
    const el = $('season-intro-overlay');
    cv = $('season-show-canvas'); ctx = cv.getContext('2d');
    $('season-show-steps').innerHTML = '<i></i>'.repeat(last() + 1);
    if (!wired) {
      wired = true;
      el.addEventListener('click', e => { if (!e.target.closest('button') && page < last()) go(page + 1); });
      $('season-intro-skip').addEventListener('click', () => go(last()));
    }
    el.classList.remove('hidden');
    document.addEventListener('keydown', key);
    cancelAnimationFrame(raf);
    go(0);
    raf = requestAnimationFrame(frame);
    setTimeout(() => { try { Sounds.levelup(); } catch (e) {} }, 350);
  }

  function close() {
    cancelAnimationFrame(raf);
    document.removeEventListener('keydown', key);
    $('season-intro-overlay').classList.add('hidden');
  }

  return { open, close };
})();
