'use strict';

// Collects every player-facing Italian text of the game: the page, the client
// scripts and what the server sends. Texts with values inside become patterns
// ("Mancano {0} monete"). Used by tests/i18n.test.js to keep the English
// dictionary (public/js/lang_en.js) complete, and by hand:
//   node scripts/i18n.js            texts still without a translation
//   node scripts/i18n.js --all      every text found
const fs = require('fs');
const path = require('path');
const { parse } = require('@babel/parser'); // comes with Jest

const ROOT = path.join(__dirname, '..');
const ATTRS = /(?:placeholder|title|aria-label|alt|data-tip|content)\s*=\s*"([^"]*)"/g;
const HOLE = '\u0001';

// "a \u0001 b" -> "a {0} b", trimmed, one space between words
function tidy(s) {
  let n = 0;
  return s.replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&copy;/g, '©').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ').trim().replace(new RegExp(HOLE, 'g'), () => `{${n++}}`);
}

// Markup is cut at the tags and icon tokens: that is how it reaches the page
function pieces(raw) {
  const out = [];
  if (/<\/?[a-z!]/i.test(raw)) for (const m of raw.matchAll(ATTRS)) out.push(m[1]);
  raw.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, '<x>').split(/<\/?[a-z!][^>]*>|\[\[[^\]]*\]\]/i).forEach(p => out.push(p));
  return out.map(tidy).filter(p => /[A-Za-zÀ-ÿ]{2}/.test(p.replace(/\{\d+\}/g, '')));
}

const SKIP_CALLS = /^(require|getElementById|querySelector|querySelectorAll|addEventListener|removeEventListener|createElement|getContext|matchMedia|closest|matches|apiFetch|getItem|setItem|removeItem|remove|toggle|contains|setProperty|from|rpc|select|eq|order|get|post|delete|use|test|startsWith|endsWith|includes|indexOf|split|join|setAttribute|getAttribute|hasAttribute|pxi|showScreen|log|warn|createHash|update|digest|hasOwnProperty|sprite|draw|play|is|in|upsert|insert)$/;
const HTML_CALLS = /pxi|Html$|HTML$|icon/i;

function fromScript(code, file) {
  const ast = parse(code, { sourceType: 'script', errorRecovery: true, allowReturnOutsideFunction: true });
  const found = [];
  // a script's line breaks reach the page one line at a time (dialogs, lists)
  const put = (raw, node) => (/<[a-z]/i.test(raw) ? [raw] : raw.split('\n')).forEach(line => pieces(line).forEach(text => found.push({ text, file, line: node.loc.start.line })));
  const callee = n => (n.callee.type === 'MemberExpression' ? n.callee.property.name : n.callee.name) || '';
  // a string, template or '+' chain as one text; null when it holds no text
  function flat(n) {
    if (n.type === 'StringLiteral') return n.value;
    if (n.type === 'TemplateLiteral') return n.quasis.map((q, i) => q.value.cooked + (n.expressions[i] ? hole(n.expressions[i]) : '')).join('');
    if (n.type === 'BinaryExpression' && n.operator === '+') {
      const a = flat(n.left), b = flat(n.right);
      return a === null && b === null ? null : (a === null ? hole(n.left) : a) + (b === null ? hole(n.right) : b);
    }
    return null;
  }
  const hole = e => (e.type === 'CallExpression' && HTML_CALLS.test(callee(e)) && callee(e) !== 'escapeHtml' ? '<x>' : HOLE);
  function walk(n, parent, key) {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'CallExpression' && SKIP_CALLS.test(callee(n)) && n.arguments.every(a => a.type === 'StringLiteral' || a.type !== 'TemplateLiteral')) {
      walk(n.callee, n, 'callee');
      n.arguments.filter(a => a.type !== 'StringLiteral').forEach(a => walk(a, n, 'arg'));
      return;
    }
    if (n.type === 'BinaryExpression' && /^[=!]=/.test(n.operator)) { [n.left, n.right].filter(x => x.type !== 'StringLiteral').forEach(x => walk(x, n)); return; }
    if (n.type === 'SwitchCase') { n.consequent.forEach(x => walk(x, n)); return; }
    if (n.type === 'ObjectProperty' && !n.computed) { walk(n.value, n, 'value'); return; }
    if (n.type === 'Directive') return;
    const text = flat(n);
    if (text !== null) {
      put(text, n);
      const inner = e => {
        if (e.type === 'TemplateLiteral') e.expressions.forEach(x => walk(x, e));
        else if (e.type === 'BinaryExpression' && e.operator === '+' && flat(e) !== null) { inner(e.left); inner(e.right); }
        else if (e.type !== 'StringLiteral') walk(e, n);
      };
      inner(n);
      return;
    }
    for (const k of Object.keys(n)) {
      if (k === 'loc' || k === 'leadingComments' || k === 'trailingComments' || k === 'innerComments' || k === 'errors') continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach(x => walk(x, n, k)); else if (v && typeof v === 'object') walk(v, n, k);
    }
  }
  walk(ast.program, null);
  return found;
}

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
// pixel data, server-only code, and the owner's admin panel (it stays Italian)
const NOT_CLIENT = /(sprites|spritebook|pixelart|icons|i18n|lang_en|postfx|securityHeaders|profanityFilter|admin|inactivity|recoveryCode)\.js$/;

function collect() {
  const list = [];
  pieces(read('public/index.html').replace(/<head>[\s\S]*?<\/head>/, '')).forEach(text => list.push({ text, file: 'public/index.html', line: 0 }));
  const dirs = ['public/js', 'lib', 'routes', 'middleware'];
  const files = dirs.flatMap(d => fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith('.js')).map(f => `${d}/${f}`)).concat('server.js', 'sandbox/client.js');
  files.filter(f => !NOT_CLIENT.test(f)).forEach(f => list.push(...fromScript(read(f), f)));
  const seen = new Map();
  list.forEach(e => { if (!seen.has(e.text)) seen.set(e.text, e); });
  return [...seen.values()];
}

// Words of the code, not of the game: ids, CSS, SQL columns, log lines
const PLAIN = new Set(['copia', 'copie', 'ricompense', 'pronta', 'pronte', 'missioni']);
function isCode(t) {
  if (PLAIN.has(t)) return false;
  if (/^[a-z0-9_$.#\-/:[\]=",>*?&{}%;+|^!()]+$/.test(t)) return true;
  if (/^[a-zA-Z]+$/.test(t) && /[a-z][A-Z]/.test(t)) return true;
  if (/^[#.][a-z]/.test(t)) return true;
  if (/rgba?\(|\dpx|\}px|\}%;|\}s;|: \{0\};|="|url\(|deg\)|^\[(auth|health|assets|PHASE)|_id\b|_at\b|_last\b|^id, |^coins, |phase-|-card |-box |-btn|-note max|^btn |is-blink|arcade-alert|flash-|segment-label|rarity \{|^trust proxy|max-age|monospace|sans-serif|filename=|infinite|translateY|season-show-text/.test(t)) return true;
  return /^[A-Z][a-zA-Z]+-[A-Z]|^[A-Z0-9]{20,}$|^Arrow|^\$2a|^Bearer|^Service-role|^The anon key|^LUNABIT server|^Failed to|^Something went|^(Authorization|Escape|Enter|Shift|Space|GET|POST|DELETE|it-IT|Europe\/Rome)$/.test(t);
}

// The same in both languages: names, arcade terms
const same = () => new Set(read('scripts/i18n-same.txt').split('\n').filter(Boolean));

function dictionary() {
  const box = { window: {} };
  new Function('window', read('public/js/lang_en.js'))(box.window);
  return box.window.LANG_EN;
}

// Player texts that are neither in the dictionary nor the same in English
function untranslated() {
  const en = dictionary(), equal = same();
  return collect().filter(e => !isCode(e.text) && !(e.text in en) && !equal.has(e.text));
}

module.exports = { collect, pieces, fromScript, isCode, dictionary, same, untranslated };
if (require.main === module) {
  const list = process.argv.includes('--all') ? collect().filter(e => !isCode(e.text)) : untranslated();
  list.forEach(e => console.log(`${e.file.replace(/^public\/js\//, '')}:${e.line}\t${e.text}`));
  console.error(`${list.length} texts`);
}
