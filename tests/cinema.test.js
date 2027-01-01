const fs = require('fs');
const path = require('path');

const PUB = path.join(__dirname, '..', 'public');
const code = fs.readFileSync(path.join(PUB, 'js', 'cinema.js'), 'utf8');

describe('film scenes', () => {
  test('every set a scene uses is packed', () => {
    const used = [...code.matchAll(/sets: \[([^\]]+)\]/g)].flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1]));
    expect(used.length).toBeGreaterThan(0);
    for (const s of used) expect(fs.existsSync(path.join(PUB, 'cinema', `${s}.png`))).toBe(true);
  });

  test('every scene has its narrator in both languages, and a line time for every text', () => {
    const names = [...code.matchAll(/name: '(c\d_\w+)'/g)].map(m => m[1]);
    expect(names).toContain('c1_open');
    for (const n of names) for (const lang of ['it', 'en']) expect(fs.statSync(path.join(PUB, 'cinema', `${n}_${lang}.mp3`)).size).toBeGreaterThan(50000);
    const texts = code.match(/text: \[([\s\S]*?)\n {4}\]/)[1].trim().split('\n').length;
    for (const lang of ['it', 'en']) expect(code.match(new RegExp(`${lang}: (\\[\\[.*\\]\\])`))[1].match(/\[\d/g)).toHaveLength(texts);
  });

  test('the one-file sandbox carries the films inside', () => {
    const page = fs.readFileSync(path.join(__dirname, '..', 'sandbox-site', 'index.html'), 'utf8');
    for (const f of fs.readdirSync(path.join(PUB, 'cinema'))) expect(page.includes(`"${f}":"data:`)).toBe(true);
  });
});
