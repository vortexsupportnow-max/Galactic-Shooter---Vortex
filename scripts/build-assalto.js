'use strict';
// Builds the playable level (assalto/) as one self-contained page: dist/assalto.html. Nothing in public/ links to it.
//   node scripts/build-assalto.js [output file]
const fs = require('fs'), path = require('path'), A = path.join(__dirname, '../assalto'), read = f => fs.readFileSync(path.join(A, f), 'utf8'), b64 = f => fs.readFileSync(path.join(A, f)).toString('base64');
const css = read('fonts/fonts.css').replace(/url\('([^']+)'\)/g, (_, f) => `url('data:font/woff2;base64,${b64('fonts/' + f)}')`);
const pics = fs.readdirSync(path.join(A, 'art')).filter(f => f.endsWith('.webp')).map(f => `${f.slice(0, -5)}:'data:image/webp;base64,${b64('art/' + f)}'`), snds = fs.readdirSync(path.join(A, 'sound')).map(f => `${f.slice(0, -4)}:'${b64('sound/' + f)}'`);
const code = [`const MENU=${read('art/menu/menu.json')};\nconst ATLAS=${read('art/atlas.json')};\nconst PICTURES={${pics.join(',\n')}};\nconst SOUNDS={${snds.join(',\n')}};`, ...['sim', 'pilot', 'stage', 'boss', 'sound', 'draw', 'menu', 'main'].map(f => read(f + '.js'))];
const html = read('index.html').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}</style>`).replace(/url\((art\/[\w/]+\.webp)\)/g, (_, f) => `url(data:image/webp;base64,${b64(f)})`).replace('<!-- scripts -->', () => code.map(c => `<script>\n${c.replace(/<\/script/gi, '<\\/script')}\n</script>`).join('\n'));
const out = path.resolve(process.argv[2] || path.join(__dirname, '../dist/assalto.html')); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html); console.log(`${out} ${Math.round(html.length / 1024)} KB`);
