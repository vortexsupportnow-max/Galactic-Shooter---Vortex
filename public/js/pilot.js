// ===== SCHEDA PILOTA =====
// Light profile customization: a title, a frame colour and an emblem, picked
// from fixed lists (lib/profileStyle.js decides what is unlocked). Shown on
// the profile, on the BASE avatar and next to the nickname in the leaderboard.
const PilotStyle = (() => {
  // keep in sync with FRAMES in lib/profileStyle.js
  const FRAME_COLORS = {
    argento: '#c9d3ff', ciano: '#7ef0ff', giada: '#4fe08a', viola: '#c77dff', oro: '#f2c14e', cristallo: '#ff3fa4'
  };
  const color = style => FRAME_COLORS[style && style.frame] || FRAME_COLORS.argento;

  // small emblem in the frame colour, for leaderboard rows
  function emblemHtml(style) {
    if (!style || !style.emblem) return '';
    return `<span class="pilot-emblem" style="--fc:${color(style)}">${pxi(style.emblem)}</span>`;
  }
  function titleHtml(style) {
    return style && style.title ? `<span class="pilot-title" style="--fc:${color(style)}">${escapeHtml(style.title)}</span>` : '';
  }

  // the BASE avatar wears the frame and the emblem; the title goes under the nickname
  function paintMenu(d) {
    if (!d || !d.style) return;
    const avatar = document.getElementById('menu-avatar');
    if (avatar) {
      avatar.style.setProperty('--fc', color(d.style));
      avatar.classList.add('has-frame');
      avatar.dataset.emblem = d.style.emblem;
      let tag = avatar.querySelector('.hub-avatar-emblem');
      if (!tag) { tag = document.createElement('span'); tag.className = 'hub-avatar-emblem'; avatar.appendChild(tag); }
      tag.innerHTML = pxi(d.style.emblem);
    }
    const sub = document.getElementById('menu-title');
    const opt = (d.style_options && d.style_options.title || []).find(t => t.id === d.style.title);
    if (sub) sub.textContent = opt ? opt.label : '';
  }

  // the card at the top of the profile
  function cardHtml(d) {
    const s = d.style || {};
    const opts = d.style_options || { title: [], frame: [], emblem: [] };
    const title = (opts.title.find(t => t.id === s.title) || {}).label || '';
    let ship = '';
    try { ship = `<img alt="" src="${ShipRenderer.previewURL(getSkinVisual(d.equipped_skin || 'default'), 120)}">`; } catch (e) {}
    return `
      <div class="pilot-card" style="--fc:${color(s)}">
        <div class="pilot-card-avatar">${ship}<span class="pilot-card-emblem">${pxi(s.emblem || 'moon')}</span></div>
        <div class="pilot-card-who">
          <div class="pilot-card-kicker">SCHEDA PILOTA</div>
          <div class="pilot-card-nick" data-no-i18n>${escapeHtml(d.nickname)}</div>
          <div class="pilot-card-title">${escapeHtml(title)}</div>
          ${badgeHtml(d.badges)}
        </div>
        <button class="btn btn-ghost pilot-card-edit" id="pilot-edit" type="button">[[palette]] PERSONALIZZA</button>
      </div>
      <div class="pilot-editor hidden" id="pilot-editor"></div>`;
  }

  // inline editor under the card: three rows of choices, then SALVA
  function wire(d, onSaved) {
    const btn = document.getElementById('pilot-edit');
    const box = document.getElementById('pilot-editor');
    if (!btn || !box) return;
    const pick = { ...(d.style || {}) };
    const opts = d.style_options || { title: [], frame: [], emblem: [] };

    const chip = (key, o) => {
      const on = pick[key] === o.id;
      const lock = o.locked ? `<span class="pilot-lock">[[lock]]</span>` : '';
      const inner = key === 'frame' ? `<span class="pilot-swatch" style="background:${o.color}"></span>${o.label}`
        : key === 'emblem' ? pxi(o.id) : escapeHtml(o.label);
      return `<button type="button" class="pilot-chip pilot-chip--${key}${on ? ' is-on' : ''}${o.locked ? ' is-locked' : ''}"
        data-key="${key}" data-id="${o.id}" ${o.locked ? `data-hint="${escapeHtml(o.hint || '')}"` : ''}>${lock}${inner}</button>`;
    };
    const render = () => {
      box.innerHTML = `
        <div class="pilot-row"><div class="pilot-row-k">TITOLO</div><div class="pilot-chips">${opts.title.map(o => chip('title', o)).join('')}</div></div>
        <div class="pilot-row"><div class="pilot-row-k">CORNICE</div><div class="pilot-chips">${opts.frame.map(o => chip('frame', o)).join('')}</div></div>
        <div class="pilot-row"><div class="pilot-row-k">STEMMA</div><div class="pilot-chips">${opts.emblem.map(o => chip('emblem', o)).join('')}</div></div>
        <div class="pilot-hint" id="pilot-hint">Le scelte col lucchetto si sbloccano giocando.</div>
        <button class="btn btn-primary" id="pilot-save" type="button">SALVA</button>`;
      box.querySelectorAll('.pilot-chip').forEach(c => c.addEventListener('click', () => {
        if (c.classList.contains('is-locked')) {
          document.getElementById('pilot-hint').textContent = `[[lock]] ${c.dataset.hint || 'Ancora bloccato'}`;
          return;
        }
        pick[c.dataset.key] = c.dataset.id;
        render();
      }));
      document.getElementById('pilot-save').addEventListener('click', async e => {
        e.target.disabled = true;
        const res = await apiFetch('/game/profile-style', { method: 'POST', body: JSON.stringify(pick) });
        e.target.disabled = false;
        if (!res.success) { arcadeAlert(res.error || 'Non è stato possibile salvare'); return; }
        d.style = res.data.style;
        if (typeof onSaved === 'function') onSaved(d);
      });
    };
    btn.addEventListener('click', () => {
      const open = box.classList.toggle('hidden') === false;
      if (open) render();
    });
  }

  return { FRAME_COLORS, emblemHtml, titleHtml, paintMenu, cardHtml, wire };
})();
window.PilotStyle = PilotStyle;
