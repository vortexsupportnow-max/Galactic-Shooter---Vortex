'use strict';
// Builds the trial of the new run (trial/) as one self-contained page: dist/prova.html.
// It is not part of the site: nothing in public/ links to it.
//   node scripts/build-trial.js [output file]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SCRIPTS = ['utils', 'audio', 'visuals', 'pixelart', 'sprites', 'spritebook', 'entities'].map(f => `public/js/${f}.js`).concat('trial/art.js', 'trial/voice.js', 'trial/waves.js', 'trial/ship.js', 'trial/scenes.js', 'trial/run.js', 'trial/abilities.js', 'trial/bosses.js', 'trial/ui.js', 'trial/screen.js');
// strips this page never draws
const SKIP = /^((drone|flanker|shooter|dasher|shielder|carrier|boss|hive): \[|ab_|ability|sling|geode|odTube|bay|tumble|crater|ground|ship_)/;
const ICONS = new Set([...read('trial/waves.js').matchAll(/icon: '(\w+)'/g)].map(m => m[1]));   // ability icons in use
const LATER = /^  (artiglio|maglio):/;                   // the owner chose Falco
// the enemy fleet takes the creatures' names and must be known before the sprite book opens
SCRIPTS.splice(SCRIPTS.indexOf('public/js/spritebook.js'), 0, 'trial/fleet.js');
const css = read('trial/fonts/fonts.css').replace(/url\('([^']+)'\)/g, (_, f) => `url('data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'trial/fonts', f)).toString('base64')}')`);
let html = read('trial/index.html').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}</style>`);
html = html.replace('<!-- scripts -->', () => SCRIPTS.map(f => {
  let code = read(f);
  if (f.endsWith('/art.js')) code = code.split('\n').filter(l => !LATER.test(l)).join('\n');
  if (f.endsWith('/sprites.js')) code = code.split('\n').filter(l => !SKIP.test(l.trim()) && (!/^  \w+: 'data/.test(l) || ICONS.has(l.trim().split(':')[0]))).join('\n');
  return `<script>\n${code.replace(/<\/script/gi, '<\\/script')}\n</script>`;
}).join('\n'));
const out = path.resolve(process.argv[2] || path.join(ROOT, 'dist/prova.html'));
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html);
console.log(`Trial: ${path.relative(ROOT, out)} (${Math.round(html.length / 1024)} KB)`);
