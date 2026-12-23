'use strict';

// ===== LANGUAGE (Italian / English) =====
// The game is written in Italian. In English every text is translated on its
// way to the player, wherever it comes from (page, scripts, server answers):
//   - DOM: a MutationObserver translates new text nodes and attributes. It is
//     created before the one in icons.js, so it sees "[[coin]] MONETE" whole.
//   - Canvas: fillText/strokeText/measureText are wrapped. Code that wraps or
//     types a text word by word must call tr() on the whole text first.
// The dictionary is lang_en.js. Put data-no-i18n on what players write.
// The choice lives on the device (gs_lang); ?lang=en|it forces it.
const I18N = (() => {
  const LANGS = ['it', 'en'];
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const PAGES = { '/privacy': '/en/privacy', '/termini': '/en/terms', '/delete-account': '/en/delete-account' };
  const store = {
    get() { try { return localStorage.getItem('gs_lang'); } catch (_) { return null; } },
    set(v) { try { localStorage.setItem('gs_lang', v); } catch (_) { /* private mode */ } }
  };
  const root = document.documentElement;
  const forced = root.dataset.lang || (/[?&]lang=(it|en)\b/.exec(location.search) || [])[1];
  if (forced && !root.dataset.lang) store.set(forced);
  let lang = LANGS.includes(forced || store.get()) ? forced || store.get() : 'it';

  // ---- lookup ----
  const exact = new Map(), folded = new Map(), patterns = [];
  const cache = new Map();
  const produced = new Set(); // our own English texts, when icons cut them into new nodes
  const missing = new Set(); // texts seen without a translation (development)
  const LETTERS = /[A-Za-zÀ-ÿ]{2}|\d°|\dG\b/; // "4G 10H" is days and hours
  const TOKENS = /(\[\[[^\]]*\]\])/;
  let ready = false;

  function load() {
    if (ready) return;
    ready = true;
    for (const [it, en] of Object.entries(window.LANG_EN || {})) {
      if (!/\{\d\}/.test(it)) {
        for (const [a, b] of [[it, en], [bare(it), bare(en)]]) {
          if (!exact.has(a)) exact.set(a, b);
          if (!folded.has(a.toLowerCase())) folded.set(a.toLowerCase(), b);
        }
        continue;
      }
      if (/^· | ·$/.test(it)) add(bare(it), bare(en));
      add(it, en);
    }
    patterns.sort((a, b) => b.size - a.size); // the most specific first
  }
  // without the separators around it: the page may add or cut them
  const bare = s => s.replace(/^[·+:—\s]+(?=\D)|[·+:,—\s]+$/g, '');
  function add(it, en) {
    const parts = it.split(/\{\d\}/);
    patterns.push({
      en,
      order: [...it.matchAll(/\{(\d)\}/g)].map(m => +m[1]),
      words: parts.map(x => x.trim()),
      size: parts.join('').length,
      probe: parts.reduce((a, b) => (b.length > a.length ? b : a)).trim().toLowerCase(),
      re: new RegExp('^' + parts.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*?)') + '$', 'i')
    });
  }

  const isUpper = s => s === s.toUpperCase();
  // the English text in the letter case of the Italian one
  function likeCase(en, it) {
    if (isUpper(it)) return en.toUpperCase();
    return isUpper(en) && en.length > 3 ? en[0] + en.slice(1).toLowerCase() : en;
  }

  // one text without icon tokens or outer spaces; null = no translation
  function lookup(text) {
    if (/^[\d°–:\s]+$/.test(text)) return text.replace(/(\d+)°/g, '#$1'); // "3°" is a rank
    const hit = exact.get(text);
    if (hit !== undefined) return hit;
    const low = text.toLowerCase();
    const fold = folded.get(low);
    if (fold !== undefined) return likeCase(fold, text);
    let found = null;
    for (const p of patterns) {
      if (found && p.size < found.p.size) break;
      if (!low.includes(p.probe)) continue;
      const m = p.re.exec(text) || p.re.exec(text + ' ') || p.re.exec(' ' + text);
      if (!m) continue;
      // "{0} di {1}" is a count, not any two words
      if (p.probe.length < 4 && !m.slice(1).some(g => /\d/.test(g))) continue;
      // "Dal {0}" and "DAL {0}" both match: the one in the same case wins
      const sameCase = p.words.every(w => text.includes(w));
      if (!found || sameCase) found = { p, m };
      if (sameCase) break;
    }
    if (found) {
      const { p, m } = found;
      const upper = isUpper(text) && !isUpper(p.en.replace(/\{\d!?\}/g, ''));
      return (upper ? p.en.toUpperCase() : p.en).replace(/\{(\d)(!?)\}/g, (_, n, raw) => {
        const v = m[p.order.indexOf(+n) + 1];
        return raw ? v : convert(v);
      });
    }
    const inner = bare(text);
    if (inner !== text && inner) {
      const en = lookup(inner);
      if (en !== null) return text.replace(inner, () => en);
    }
    // lists put together by the code: "+500 MONETE · +10 GEMME"
    for (const sep of [' · ', ', ', ' + ', ' — ', ': ']) {
      if (!text.includes(sep)) continue;
      const bits = text.split(sep), done = bits.map(convert);
      if (done.some((d, i) => d !== bits[i])) return done.join(sep);
    }
    return null;
  }

  function convert(s) {
    if (!LETTERS.test(s)) return s;
    if (TOKENS.test(s)) return s.split(TOKENS).map(p => (p.startsWith('[[') ? p : convert(p))).join('');
    const core = s.replace(/\s+/g, ' ').trim();
    if (produced.has(core)) return s;
    if (s.includes('\n') && !exact.has(core)) return s.split('\n').map(convert).join('\n');
    const hit = lookup(core);
    const en = hit === null ? null : hit.trim().replace(/\b\d{1,3}(?:\.\d{3})+\b/g, n => n.replace(/\./g, ',')) + (/ $/.test(hit) ? ' ' : '');
    if (en === null) {
      if (missing.size < 2000) missing.add(core);
      return s;
    }
    if (produced.size > 4000) produced.clear();
    produced.add(en.trim());
    return /^\s*/.exec(s)[0] + en + /\s*$/.exec(s)[0];
  }

  // The text in the player's language; anything unknown comes back untouched
  function tr(s) {
    if (lang === 'it' || typeof s !== 'string' || !LETTERS.test(s)) return s;
    let out = cache.get(s);
    if (out === undefined) {
      load();
      out = convert(s);
      if (cache.size > 4000) cache.clear(); // counters make new texts all the time
      cache.set(s, out);
    }
    return out;
  }

  // ---- page ----
  const written = new WeakMap(); // node -> what we wrote, so it isn't translated twice
  function textNode(t) {
    const v = t.nodeValue;
    if (!v || written.get(t) === v || !LETTERS.test(v)) return;
    const p = t.parentElement;
    if (p && (p.tagName === 'SCRIPT' || p.tagName === 'STYLE' || p.closest('[data-no-i18n]'))) return;
    const out = tr(v);
    if (out === v) return;
    written.set(t, out);
    t.nodeValue = out;
  }
  function attrs(el) {
    if (el.tagName === 'A') {
      const to = PAGES[el.getAttribute('href')];
      if (to) el.setAttribute('href', to);
    }
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (!v || el.closest('[data-no-i18n]')) continue;
      const seen = written.get(el) || {};
      if (seen[a] === v) continue;
      const out = tr(v);
      if (out === v) continue;
      seen[a] = out;
      written.set(el, seen);
      el.setAttribute(a, out);
    }
  }
  function tree(node) {
    if (node.nodeType === 3) return textNode(node);
    if (node.nodeType !== 1 && node.nodeType !== 11) return;
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    const list = node.nodeType === 1 ? [node] : [];
    while (w.nextNode()) list.push(w.currentNode);
    list.forEach(n => (n.nodeType === 3 ? textNode(n) : attrs(n)));
  }
  function watchPage() {
    tree(document.body);
    new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === 'characterData') textNode(m.target);
        else if (m.type === 'attributes') attrs(m.target);
        else m.addedNodes.forEach(tree);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  // ---- canvas ----
  function wrapCanvas() {
    const proto = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
    if (!proto) return;
    for (const name of ['fillText', 'strokeText', 'measureText']) {
      const draw = proto[name];
      proto[name] = function (text, ...rest) { return draw.call(this, tr(text), ...rest); };
    }
  }

  let on = false;
  function start() {
    root.lang = lang;
    if (lang === 'it' || on) return;
    on = true;
    wrapCanvas();
    if (document.body) watchPage(); else document.addEventListener('DOMContentLoaded', watchPage);
  }
  start();

  // Into English live; back to Italian the page starts again, its texts are gone
  function set(next) {
    if (!LANGS.includes(next)) return;
    store.set(next);
    if (next === lang) return;
    if (next === 'it') {
      if (/[?&]lang=/.test(location.search)) location.replace(location.pathname);
      else location.reload();
      return;
    }
    lang = next;
    start();
    syncButtons();
  }

  // ---- choice ----
  function syncButtons() {
    document.querySelectorAll('[data-set-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)));
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-set-lang]');
    if (b) set(b.dataset.setLang);
  });
  if (document.body) syncButtons(); else document.addEventListener('DOMContentLoaded', syncButtons);

  // First visit ever: the player picks the language before anything else.
  // Whoever already has an account here keeps Italian (Opzioni changes it).
  function askOnFirstVisit() {
    const box = document.getElementById('lang-screen');
    if (!box || store.get()) return Promise.resolve();
    if (typeof getToken === 'function' && getToken()) { store.set('it'); return Promise.resolve(); }
    return new Promise(done => {
      box.classList.remove('hidden');
      const own = /^it\b/i.test(navigator.language || '') ? 'it' : 'en';
      const first = box.querySelector(`[data-set-lang="${own}"]`);
      if (first) first.focus({ preventScroll: true });
      box.addEventListener('click', e => {
        if (!e.target.closest('[data-set-lang]')) return;
        box.classList.add('hidden');
        done();
      });
    });
  }

  return { tr, set, askOnFirstVisit, missing, get lang() { return lang; }, get locale() { return lang === 'it' ? 'it-IT' : 'en-GB'; } };
})();
const tr = I18N.tr;
