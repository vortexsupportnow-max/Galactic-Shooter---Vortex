// The English dictionary must cover every player-facing text of the game.
const { untranslated, dictionary, collect, same } = require('../scripts/i18n');

const holes = s => (s.match(/\{\d/g) || []).sort().join();

describe('English texts', () => {
  test('every text has a translation (or is listed as the same in English)', () => {
    expect(untranslated().map(e => `${e.file}:${e.line} ${e.text}`)).toEqual([]);
  });

  test('translations keep the same values', () => {
    const wrong = Object.entries(dictionary()).filter(([it, en]) => holes(it) !== holes(en));
    expect(wrong).toEqual([]);
  });

  test('no leftovers: every listed text is still in the game', () => {
    const now = new Set(collect().map(e => e.text));
    const byHand = /^\{0\} ([A-Z][a-z]{2}|GETTON[EI] POTENZIAMENTO)$|^\{0\}G|sandbox|ricominciare/;
    const old = [...Object.keys(dictionary()), ...same()].filter(t => !now.has(t) && !byHand.test(t));
    expect(old).toEqual([]);
  });

  test('no pixel-font traps: only x for times, no emoji', () => {
    const bad = Object.values(dictionary()).filter(t => /[×\u{1F000}-\u{1FFFF}]/u.test(t));
    expect(bad).toEqual([]);
  });
});

// i18n.js runs in the browser: a page stub is enough for tr()
function browser(lang) {
  const fs = require('fs');
  const path = require('path');
  const src = f => fs.readFileSync(path.join(__dirname, '../public/js', f), 'utf8');
  const window = {};
  const document = { documentElement: { dataset: {} }, body: null, addEventListener() {}, querySelectorAll: () => [] };
  const localStorage = { getItem: () => lang, setItem() {} };
  return new Function('window', 'document', 'localStorage', 'location',
    `${src('lang_en.js')}\n${src('i18n.js')}\nreturn I18N;`)(window, document, localStorage, { search: '' });
}

describe('tr()', () => {
  const { tr } = browser('en');
  test.each([
    ['MONETE', 'COINS'],
    ['  GIOCA ', '  PLAY '],
    ['[[coin]] +1.500 MONETE', '[[coin]] +1,500 COINS'],
    ['WAVE 12', 'WAVE 12'],
    ['ONDATA 7', 'WAVE 7'],
    ['3° SU 41', '#3 OF 41'],
    ['2°', '#2'],
    ['4G 10H', '4D 10H'],
    ['Password richiesta', 'Password required'],
    ['PROGRESSI SALVATI\n\nOra ti chiami ORO.', 'PROGRESS SAVED\n\nYou are now called ORO.'],
    ['Palla di Neve Cosmica sale a 3 stelle', 'Cosmic Snowball goes up to 3 stars'],
    ['Dal 28 Dic', 'From 28 Dec'],
    ['Zorro99', 'Zorro99'],
    ['12.345', '12.345']
  ])('%j -> %j', (it, en) => { expect(tr(it)).toBe(en); });

  test('Italian players get every text untouched', () => {
    expect(browser('it').tr('MONETE')).toBe('MONETE');
    expect(browser(null).tr('MONETE')).toBe('MONETE');
  });
});
