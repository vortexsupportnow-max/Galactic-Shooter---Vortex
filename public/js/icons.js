// ===== PIXEL ICONS (Fauna Selenita) =====
// The game's own icon set: no emoji or font symbols anywhere (owner's rule,
// 2026-12-13). Each icon is a 10×10 pixel drawing; a dark 1px outline is added
// around it (12×12 in all). At load every icon becomes a data URL behind a CSS
// class, so markup uses pxi('coin') → <i class="pxi pxi-coin"></i>, and canvas
// code uses PixelIcons.draw(ctx, 'coin', x, y, size).
const PixelIcons = (function () {
  const PAL = {
    k: '#0c0a1f', w: '#ffffff',
    y: '#f2c14e', Y: '#9a6a1a', l: '#ffe9a8',
    c: '#7ef0ff', C: '#2a8aa8',
    m: '#ff3fa4', M: '#8a1460',
    v: '#c77dff', V: '#5a2a8a',
    s: '#c9d3ff', S: '#7f88c9', d: '#464c8a',
    r: '#ff4d6d', R: '#8a1a2a',
    g: '#4fe08a', G: '#1a7a4a',
    o: '#ff9a3c', O: '#9a4a12',
    b: '#5aa8ff', B: '#1d3a8a'
  };

  const ICONS = {
    share: [
      '.....cccc.', '.......cc.', '......c.c.', '.....c..c.', '....c.....',
      's..c....s.', 's.......s.', 's.......s.', 'sssssssss.', '..........'],
    power: [
      '....rr....', '.rR.rR.rR.', 'rR..rR..rR', 'r...rR...r', 'r........r',
      'r........r', 'rR......rR', '.rR....rR.', '..rrrrrR..', '..........'],
    coin: [
      '...yyyy...', '..yllyyy..', '.ylyyyyyY.', 'ylyyYYyyyY', 'ylyYlyYyyY',
      'yyyYlyYyyY', 'yyyyYYyyyY', '.yyyyyyyY.', '..YyyyyY..', '...YYYY...'],
    gem: [
      '..cccccc..', '.cwccccccC', 'cwwcccccCC', 'CCCCCCCCCC', '.cwcccccC.',
      '..ccccccC.', '...cwccC..', '....ccC...', '....cC....', '..........'],
    geode: [
      '...SSSS...', '..SsssSS..', '.SsvmvvdS.', 'SsvwmvvdSd', 'SsvmmmvddS',
      'SsvvmvvdSd', '.SdvvvdSd.', '..SddddS..', '...SSdd...', '..........'],
    meteor: [
      '........mm', '.......mM.', '......mM..', '..ss.mM...', '.swsSs....',
      'sssSSd....', 'ssSSdd....', '.sSdd.....', '..dd......', '..........'],
    token: [
      '....gg....', '...gwgg...', '..gwgggG..', '.gggggggG.', 'gggggggggG',
      '...gggG...', '...gggG...', '...gggG...', '...GGGG...', '..........'],
    spark: [
      '....w.....', '....w.....', '...wcw....', '..wcccw...', 'wwcccccww.',
      '..wcccw...', '...wcw....', '....w.....', '....w.....', '..........'],
    aura: [
      '...vvvv...', '..v....v..', '.v.cccc.v.', 'v.cwcccC.v', 'v.cccccC.v',
      'v.ccccCC.v', 'v..cCCC..v', '.v......v.', '..v....v..', '...vvvv...'],
    medal: [
      'mm....bb..', '.mm..bb...', '..mmbb....', '...yy.....', '..ylyy....',
      '.ylyyyY...', '.yyyYyY...', '.yyyyyY...', '..yyyY....', '...YY.....'],
    lock: [
      '...SSSS...', '..S....S..', '..S....S..', '..S....S..', '.yyyyyyyy.',
      '.ylyyyyyY.', '.yyyYYyyY.', '.yyyYYyyY.', '.yyyyyyyY.', '.YYYYYYYY.'],
    gift: [
      '..m.m.....', '...mm.....', 'rrrmmrrrr.', 'rwrmmrrrR.', 'RRRmmRRRR.',
      '.rrmmrrR..', '.rrmmrrR..', '.rrmmrrR..', '.rrmmrrR..', '.RRMMRRR..'],
    check: [
      '..........', '.........g', '........gg', '.......gg.', 'g.....gg..',
      'gg...gg...', '.gg.gg....', '..ggg.....', '...g......', '..........'],
    star: [
      '....y.....', '....y.....', '...yly....', 'yyyylyyyy.', '.yyyyyyY..',
      '..yyyyY...', '..yyYyY...', '.yyY.YyY..', '.yY...YY..', '..........'],
    starOff: [
      '....d.....', '....d.....', '...d.d....', 'dddd.dddd.', '.d.....d..',
      '..d...d...', '..d.d.d...', '.d.d.d.d..', '.dd...dd..', '..........'],
    snow: [
      '....c.....', '..c.c.c...', '...ccc....', 'c..cwc..c.', '.ccwwwcc..',
      'c..cwc..c.', '...ccc....', '..c.c.c...', '....c.....', '..........'],
    bolt: [
      '.....yy...', '....yly...', '...yly....', '..ylyyyy..', '.yyyyyyY..',
      '....yyY...', '...yyY....', '..yyY.....', '..yY......', '..........'],
    play: [
      '.c........', '.cc.......', '.cwc......', '.cwcc.....', '.ccccc....',
      '.ccccC....', '.cccC.....', '.ccC......', '.cC.......', '..........'],
    back: [
      '........c.', '.......cc.', '......cwc.', '.....cwcc.', '....ccccc.',
      '.....Cccc.', '......Ccc.', '.......Cc.', '........C.', '..........'],
    heart: [
      '.rr...rr..', 'rwrr.rrrr.', 'rwrrrrrrR.', 'rrrrrrrrR.', '.rrrrrrR..',
      '..rrrrR...', '...rrR....', '....R.....', '..........', '..........'],
    heartOff: [
      '.dd...dd..', 'd..d.d..d.', 'd...d...d.', 'd.......d.', '.d.....d..',
      '..d...d...', '...d.d....', '....d.....', '..........', '..........'],
    fire: [
      '....o.....', '...oo.....', '...oyo..o.', '..oyyo.oo.', '.oyylyooo.',
      '.oyllyyoO.', 'ooylwlyoO.', 'ooyllyyoO.', '.Ooyyyo.O.', '..OOOOO...'],
    shield: [
      '.bbbbbbbb.', '.bwbbbbbB.', '.bwbccbbB.', '.bbbccbbB.', '.bbccccbB.',
      '.bbbccbbB.', '..bbbbbB..', '..bbbbbB..', '...bbbB...', '....BB....'],
    magnet: [
      '.rr....ss.', '.rw....ss.', '.rr....ss.', '.rr....sS.', '.rr....sS.',
      '.rrr..sss.', '..rrrsss..', '...RRSS...', '..........', '..........'],
    target: [
      '...rrrr...', '..r....r..', '.r..ww..r.', 'r..w..w..r', 'r.w.rr.w.r',
      'r.w.rr.w.r', 'r..w..w..r', '.r..ww..r.', '..r....r..', '...rrrr...'],
    pierce: [
      '.......ss.', '......swS.', '.....ssS..', '....sSS...', '...sSS....',
      '..sSS.....', 'bbSS......', 'bbb.......', '.b........', '..........'],
    plus: [
      '...ggg....', '...gwg....', '...ggg....', 'gggggggggG', 'gwgggggggG',
      'GGGgggGGG.', '...gggG...', '...gggG...', '...GGG....', '..........'],
    recharge: [
      '..vvvvv...', '.v.....v..', 'v.......vv', 'v......vvv', '..........',
      'vvv......v', 'vv.......v', '..v.....v.', '...vvvvv..', '..........'],
    clock: [
      '...ssss...', '.ss....ss.', '.s...v..s.', 's....v...s', 's....v...s',
      's....vvv.s', 's........s', '.s......s.', '.ss....ss.', '...ssss...'],
    chain: [
      '.ooo......', 'o...o.....', 'o...o.....', '.ooo.o....', '....o.o...',
      '.....o.ooo', '......o..o', '......o..o', '.......ooo', '..........'],
    ship: [
      '....cc....', '...cwcC...', '...cwcC...', '..ccccCC..', '..cmmmmC..',
      '.cccccccC.', 'ccsccccsCC', 'cs.cCC.sC.', '...oo.....', '...o......'],
    burst: [
      'o...o...o.', '.o..o..o..', '..oyyyo...', '..yllly...', 'ooylwlyoo.',
      '..yllly...', '..oyyyo...', '.o..o..o..', 'o...o...o.', '..........'],
    core: [
      '....o.....', '...olo....', '..olyyo...', '.olyyyyo..', 'oyyyyyyyO.',
      '.oyyyyyO..', '..oyyyO...', '...oyO....', '....O.....', '..........'],
    trophy: [
      'yyyyyyyyy.', 'yylyyyyyY.', 'y.lyyyyY.Y', 'yylyyyyyYY', '.yyyyyyyY.',
      '..yyyyyY..', '....yY....', '....yY....', '..yyyyYY..', '..YYYYYY..'],
    calendar: [
      '.s.....s..', 'rrrrrrrrr.', 'rrrrrrrrR.', 'sssssssss.', 'sddsddsds.',
      'sssssssss.', 'sddsmmsds.', 'sssssssss.', 'sddsddsds.', 'SSSSSSSSS.'],
    antlers: [
      'o.o...o.o.', 'oo.o.o.oo.', '.oo...oo..', '..oo.oo...', '...OOO....',
      '..OoooO...', '..OwoOwO..', '..OoooO...', '...OrO....', '....R.....'],
    warning: [
      '....yy....', '...yyyy...', '...ykky...', '..yykkyy..', '..yykkyy..',
      '.yyykkyyy.', '.yyyyyyyy.', 'yyyykkyyyY', 'yyyyyyyyyY', 'YYYYYYYYYY'],
    soundOn: [
      '....s.....', '...ss..c..', 'sssss...c.', 'swsss.c.c.', 'sssss.c.c.',
      'sssss.c.c.', 'sssss...c.', '...ss..c..', '....s.....', '..........'],
    soundOff: [
      '....s.....', '...ss.....', 'sssss.r..r', 'swsss..rr.', 'sssss..rr.',
      'sssss.r..r', 'sssss.....', '...ss.....', '....s.....', '..........'],
    note: [
      '....vvvvv.', '....vvvvv.', '....v...v.', '....v...v.', '....v...v.',
      '.vvvv.vvvv', 'vvvvvvvvvv', 'vvvv.vvvv.', '.VV...VV..', '..........'],
    gamepad: [
      '..........', '.sssssssss', 'sssssssssS', 'sdsssssmsS', 'dddsssmsmS',
      'sdsssssmsS', 'sssssssssS', 'sss.....sS', '.S.......S', '..........'],
    palette: [
      '..sssss...', '.srssbss..', 'ssssssgss.', 'sysss.sss.', 'ssss...ss.',
      'svsss.sss.', 'sssssssS..', '.sssssS...', '..SSSS....', '..........'],
    fullscreen: [
      'cccc..cccc', 'c........c', 'c........c', 'c........c', '..........',
      '..........', 'c........c', 'c........c', 'c........c', 'cccc..cccc'],
    gear: [
      '...s..s...', '..ssssss..', '.ssSSSSss.', 'ssS....Sss', '.sS....Ss.',
      '.sS....Ss.', 'ssS....Sss', '.ssSSSSss.', '..ssssss..', '...s..s...'],
    phone: [
      '..ssssss..', '..sdddds..', '..sccccs..', '..sccccs..', '..scwccs..',
      '..sccccs..', '..sccccs..', '..sdddds..', '..ssmsss..', '..SSSSSS..'],
    key: [
      '.yyy......', 'yl.yy.....', 'y...y.....', 'yy.yy.....', '.yyyyyyyyy',
      '........yY', '......yY.Y', '......Y...', '..........', '..........'],
    skull: [
      '..ssssss..', '.ssssssss.', 'sswsssssS.', 'ss..ss..S.', 'ss..ss..S.',
      'sssskssss.', '.ssssssS..', '..s.s.s...', '..sSsSs...', '..........'],
    crown: [
      'y...y...y.', 'yy.yyy.yy.', 'yyyylyyyy.', 'yyyyyyyyY.', 'ymyycyymY.',
      'yyyyyyyyY.', 'YYYYYYYYY.', '..........', '..........', '..........'],
    moon: [
      '...ssss...', '.sswsssS..', '.swssdssS.', 'sssssssssS', 'ssdssssdsS',
      'sssssssssS', 'sssssdsssS', '.sssssssS.', '.SsssssSS.', '...SSSS...'],
    moonHalf: [
      '...ss.....', '.sswsd....', '.swssd....', 'sssssd....', 'ssdssd....',
      'sssssd....', 'sssssd....', '.ssssd....', '.Sssss....', '...SS.....'],
    moonNew: [
      '...dddd...', '.dd....dd.', '.d......d.', 'd........d', 'd........d',
      'd........d', 'd........d', '.d......d.', '.dd....dd.', '...dddd...'],
    dot: [
      '..........', '..........', '..........', '...cccc...', '...cwcc...',
      '...cccc...', '...cccc...', '..........', '..........', '..........'],
    diamond: [
      '..........', '....m.....', '...mmm....', '..mmwmm...', '.mmmmmmm..',
      '..mmmmm...', '...mmm....', '....m.....', '..........', '..........'],
    arrowRight: [
      '..........', '......c...', '......cc..', 'ccccccccc.', 'cwcccccccc',
      'ccccccccc.', '......cc..', '......c...', '..........', '..........'],
    up: [
      '....g.....', '...ggg....', '..gwggg...', '.ggggggg..', 'gggggggggG',
      '...gggG...', '...gggG...', '...gggG...', '...GGG....', '..........'],
    x2: [
      '..........', 'y...y.yyy.', '.y.y.....y', '..y....yy.', '.y.y..y...',
      'y...y.yyyy', '..........', '..........', '..........', '..........'],
    planet: [
      '...bbbb...', '.bbwbbbB..', '.bwbbbbbB.', 'yyyyyyyyyy', 'bbbbbbbbbB',
      'bbbbbbbbbB', '.bbbbbbbB.', '.BbbbbbBB.', '...BBBB...', '..........'],
    ring: [
      '..........', '...vvvv...', '..v....v..', '.v......v.', '.v......v.',
      '.v......v.', '.v......v.', '..v....v..', '...vvvv...', '..........']
  };

  const cache = {};
  function grid(name) {
    const src = ICONS[name];
    if (!src) return null;
    const W = 12, H = 12;
    const g = [];
    for (let y = 0; y < H; y++) {
      const row = [];
      for (let x = 0; x < W; x++) {
        const s = src[y - 1];
        const ch = s && x >= 1 ? s[x - 1] : undefined;
        row.push(ch && ch !== '.' && ch !== ' ' ? ch : null);
      }
      g.push(row);
    }
    // 1px dark outline around every filled pixel (4-neighbours)
    const out = g.map(r => r.slice());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (g[y][x]) continue;
      if ((g[y - 1] && g[y - 1][x]) || (g[y + 1] && g[y + 1][x]) || g[y][x - 1] || g[y][x + 1]) out[y][x] = 'k';
    }
    return out;
  }

  // canvas at `scale` backing pixels per icon pixel
  function canvas(name, scale = 4) {
    const key = name + '@' + scale;
    if (cache[key]) return cache[key];
    const g = grid(name) || grid('dot');
    const c = document.createElement('canvas');
    c.width = 12 * scale; c.height = 12 * scale;
    const x = c.getContext('2d');
    for (let py = 0; py < 12; py++) for (let px = 0; px < 12; px++) {
      const ch = g[py][px];
      if (!ch) continue;
      x.fillStyle = PAL[ch] || PAL.w;
      x.fillRect(px * scale, py * scale, scale, scale);
    }
    cache[key] = c;
    return c;
  }

  function url(name) { return canvas(name, 4).toDataURL(); }

  // draw centred on (cx, cy), `size` logical px wide
  function draw(ctx, name, cx, cy, size) {
    const sm = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(canvas(name, 4), cx - size / 2, cy - size / 2, size, size);
    ctx.imageSmoothingEnabled = sm;
  }

  function installCss() {
    if (typeof document === 'undefined' || document.getElementById('pxi-style')) return;
    let css = '.pxi{display:inline-block;width:1.2em;height:1.2em;flex:none;vertical-align:-0.25em;' +
      'background:center/contain no-repeat;image-rendering:pixelated;font-style:normal}\n';
    for (const n of Object.keys(ICONS)) css += `.pxi-${n}{background-image:url(${url(n)})}\n`;
    const st = document.createElement('style');
    st.id = 'pxi-style';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  // icon names by reward type (server rewards carry `type`)
  const REWARD = { coins: 'coin', gems: 'gem', crate: 'geode', spins: 'meteor', tokens: 'token', ability: 'spark', skin: 'aura', badge: 'medal' };

  return { ICONS, PAL, canvas, url, draw, installCss, REWARD, names: () => Object.keys(ICONS) };
})();

function pxi(name, cls = '') {
  return `<i class="pxi pxi-${name}${cls ? ' ' + cls : ''}" aria-hidden="true"></i>`;
}
function rewardPxi(r) { return pxi(PixelIcons.REWARD[r && (r.type || r.kind)] || 'gift'); }

PixelIcons.installCss();

// Text written by any screen (and reward descriptions from the server) marks
// icons as [[name]]; this turns every such token in the page into the pixel
// icon, whether it arrived through innerHTML, textContent or arcadeAlert.
const PXI_TOKEN = /\[\[([a-zA-Z0-9]+)\]\]/g;
const PXI_SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, TITLE: 1, INPUT: 1 };
function iconText(str) { return String(str).replace(PXI_TOKEN, (m, n) => pxi(n)); }
function stripIcons(str) { return String(str).replace(PXI_TOKEN, '').replace(/\s{2,}/g, ' ').trim(); }
function _pxiTextNode(t) {
  const v = t.nodeValue;
  if (!v || v.indexOf('[[') < 0 || !t.parentNode || PXI_SKIP[t.parentNode.nodeName]) return;
  PXI_TOKEN.lastIndex = 0;
  if (!PXI_TOKEN.test(v)) return;
  const frag = document.createDocumentFragment();
  let last = 0;
  v.replace(PXI_TOKEN, (m, n, at) => {
    if (at > last) frag.appendChild(document.createTextNode(v.slice(last, at)));
    const i = document.createElement('i');
    i.className = 'pxi pxi-' + n;
    i.setAttribute('aria-hidden', 'true');
    frag.appendChild(i);
    last = at + m.length;
    return m;
  });
  if (last < v.length) frag.appendChild(document.createTextNode(v.slice(last)));
  t.parentNode.replaceChild(frag, t);
}
function iconizeTree(root) {
  if (!root) return;
  if (root.nodeType === 3) { _pxiTextNode(root); return; }
  if (root.nodeType !== 1 && root.nodeType !== 11) return;
  if (root.nodeType === 1 && (root.textContent || '').indexOf('[[') < 0) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list = [];
  while (w.nextNode()) if (w.currentNode.nodeValue.indexOf('[[') >= 0) list.push(w.currentNode);
  list.forEach(_pxiTextNode);
}
if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
  const start = () => {
    iconizeTree(document.body);
    new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === 'characterData') _pxiTextNode(m.target);
        else m.addedNodes.forEach(iconizeTree);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
}
