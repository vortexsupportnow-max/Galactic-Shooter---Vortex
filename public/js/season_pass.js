// ===== SEASON PASS MODULE =====

// Tiers, thresholds and reward texts come from the server (/game/season-pass);
// this is only the fallback for the bar before the first response.
let PASS_MAX_PULSAR = 46000;

const DIFFICULTY_LABELS = { easy: 'FACILE', medium: 'MEDIO', hard: 'DIFFICILE', epic: 'EPICA' };
const MONTHS_SHORT = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

// ── Season intro ─────────────────────────────────────────────────────────────
// Shown once per player per season. `id` must match the backend SEASON_ID so a
// new season automatically re-arms the intro for everyone.
const SEASON_INTRO = {
  id: 'winter_2027',
  emblemHtml: '<span class="winter-flake" aria-hidden="true">[[snow]]</span>',
  title: 'WELCOME 2027',
  number: 3,
  tagline: 'Sette settimane di neve: calendario dell\'avvento, streak da 14 giorni, 4 abilità e 5 aure esclusive.',
  items: [
    { emoji: '[[snow]]', name: 'PALLA DI NEVE', rarity: 'rare',      where: 'TIER 6',      desc: 'Una palla gigante che rotola e congela' },
    { emoji: '[[meteor]]', name: 'SLITTA COMETA', rarity: 'epic',      where: 'TIER 12',     desc: 'Aura con scia di comete · +15% monete' },
    { emoji: '[[star]]', name: 'GHIRLANDA',     rarity: 'rare',      where: 'AVVENTO 25',  desc: 'Luci in orbita che colpiscono i nemici' },
    { emoji: '[[planet]]', name: 'AURORA BOREALE', rarity: 'legendary', where: 'TIER 30',    desc: 'Aura leggendaria · scudo e vita extra' }
  ]
};

const SEASON_INTRO_FLAKE_COLORS = ['#ffffff', '#bfe9ff', '#ffd23f'];
const SEASON_INTRO_FLAKE_COUNT = 30;

// Icons for the reward types the server sends (lib/season.js)
const REWARD_ICONS = { coins: '[[coin]]', gems: '[[gem]]', crate: '[[geode]]', spins: '[[meteor]]', tokens: '[[up]]', ability: '[[spark]]', skin: '[[aura]]', badge: '[[medal]]' };

function rewardText(r) {
  return r?.description || '';
}

// "14 Dic" from an ISO date or 'YYYY-MM-DD' (read in Italian time)
function shortItalianDate(iso) {
  const d = new Date(Date.parse(iso) + 3600000);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
}

let _passData = null;
let _seasonPauseTimer = null;
// The relaunch (11 Dec 2026) wipes all progress; warn a few days before
const RESET_NOTICE_MS = 4 * 24 * 60 * 60 * 1000;

// Menu ticker: "coming on <date>" before the season, "season over" after it.
// Re-checks itself at the next deadline even if the menu stays open.
function updateSeasonPauseNotice(data) {
  clearTimeout(_seasonPauseTimer);
  const notice = document.getElementById('season-pause-notice');
  const end = Date.parse(data?.season_end);
  if (!notice || !Number.isFinite(end)) return;
  const title = document.getElementById('season-pause-title');
  const text = notice.querySelector ? notice.querySelector('p span') : null;
  const label = document.querySelector('.season-panel-end');
  const start = Date.parse(data.season_start);

  if (data.started === false && Number.isFinite(start)) {
    const now = Date.now() + (window.__serverClockSkew || 0);
    // From 10 Dec (4 days before the relaunch) the ticker warns about the reset
    const resetFrom = start - RESET_NOTICE_MS;
    const reset = now >= resetFrom;
    notice.classList.toggle('hidden', false);
    notice.classList.toggle('is-alert', reset);
    if (title) title.textContent = reset ? `RESET ${shortItalianDate(data.season_start).toUpperCase()}` : `DAL ${shortItalianDate(data.season_start).toUpperCase()}`;
    if (text) text.textContent = reset
      ? `Il ${shortItalianDate(data.season_start)} il gioco riparte da zero con un nuovo nome: monete, gemme, abilità, aure e classifiche vengono azzerate. Il tuo account resta, e chi gioca già riceve il badge PIONIERE con un pacchetto di benvenuto. Arrivano la campagna e ${data.season_name || 'la nuova stagione'}!`
      : `${data.season_name || 'La nuova stagione'} sta arrivando: calendario dell'avvento, streak da 14 giorni, 4 abilità e 5 aure esclusive. Neve in arrivo!`;
    if (label) label.textContent = `Dal ${shortItalianDate(data.season_start)}`;
    const wait = (reset ? start : resetFrom) - now;
    if (wait > 0) _seasonPauseTimer = setTimeout(() => fetchPassData(), Math.min(wait + 1500, 2147483647));
    return;
  }

  const remaining = end - Date.now();
  const ended = data.active === false || remaining <= 0;
  // During the holidays the same ticker says BUONE FESTE (until Epiphany).
  const festive = !ended && Number.isFinite(start) && Date.now() < Date.parse('2027-01-06T23:00:00Z');
  notice.classList.toggle('hidden', !ended && !festive);
  if (festive) {
    if (title) title.textContent = 'BUONE FESTE';
    if (text) text.textContent = data.advent && data.advent.boxes.some(b => b.state === 'open')
      ? 'Una casella del calendario ti aspetta! Gioca ogni giorno per la streak invernale e la Stella Polare. Felice 2027 da MoonPixels!'
      : 'Buon Natale e felice 2027 da MoonPixels! Gioca ogni giorno per la streak invernale, il calendario e le aure di WELCOME 2027.';
  }
  if (ended) {
    if (title) title.textContent = 'STAGIONE TERMINATA';
    if (text) text.textContent = `${data.season_name || 'La stagione'} è finita: la prossima è in preparazione. Il gioco continua a ricevere aggiornamenti e i tuoi progressi restano salvati.`;
    if (label) label.textContent = 'Stagione terminata';
  } else {
    if (label && data.season_start) label.textContent = `Fino al ${shortItalianDate(data.season_end)}`;
    // Recheck even when the player leaves the menu open across the deadline.
    _seasonPauseTimer = setTimeout(() => updateSeasonPauseNotice(data), Math.min(remaining, 2147483647));
  }
}

// ── Shared helpers ──────────────────────────────────────────────────────────

async function fetchPassData() {
  const res = await apiFetch('/game/season-pass');
  if (res.success) {
    _passData = res.data;
    if (res.data.max_pulsar) PASS_MAX_PULSAR = res.data.max_pulsar;
    const serverNow = Date.parse(res.data.server_now);
    if (Number.isFinite(serverNow)) window.__serverClockSkew = serverNow - Date.now();
    updateSeasonPauseNotice(res.data);
    updateAdventChip(res.data);
    return res.data;
  }
  return null;
}

function getPulsarPercent(pulsar) {
  return Math.min(100, Math.round((pulsar / PASS_MAX_PULSAR) * 100));
}

// Update the mini Pulsar display in the main menu
function updateMenuPassPanel(passData) {
  const pulsarEl = document.getElementById('menu-pulsar');
  const fillEl   = document.getElementById('menu-pulsar-fill');
  if (!passData) return;
  const titleEl = document.querySelector('.arc-season .season-panel-title');
  if (titleEl && passData.season_name) titleEl.textContent = passData.season_name;
  const pulsar = passData.pulsar || 0;
  if (pulsarEl) pulsarEl.textContent = formatNumber(pulsar);
  if (fillEl)   fillEl.style.width = `${getPulsarPercent(pulsar)}%`;
}

function getSeasonDaysLeft(passData) {
  if (!passData || !passData.season_end) return null;
  return Math.max(0, Math.ceil((new Date(passData.season_end) - Date.now()) / 86400000));
}

// ── Season Intro ─────────────────────────────────────────────────────────────

function seasonIntroSeenKey() {
  return `gs_season_intro_${SEASON_INTRO.id}_${getNickname() || 'guest'}`;
}

function buildSeasonIntroConfetti() {
  const wrap = document.getElementById('season-intro-confetti');
  if (!wrap) return;
  wrap.innerHTML = '';
  for (let i = 0; i < SEASON_INTRO_FLAKE_COUNT; i++) {
    const flake = document.createElement('div');
    flake.className = 'season-intro-flake';
    flake.style.left = `${Math.random() * 100}%`;
    flake.style.background = SEASON_INTRO_FLAKE_COLORS[i % SEASON_INTRO_FLAKE_COLORS.length];
    flake.style.animationDuration = `${2.8 + Math.random() * 2.6}s`;
    // Start after the opening wipe clears, then keep falling on a loop.
    flake.style.animationDelay = `${1 + Math.random() * 3}s`;
    wrap.appendChild(flake);
  }
}

function renderSeasonIntro(passData) {
  document.getElementById('season-intro-emblem').innerHTML = SEASON_INTRO.emblemHtml;
  document.getElementById('season-intro-title').textContent = passData?.season_name || SEASON_INTRO.title;

  const daysLeft = getSeasonDaysLeft(passData);
  document.getElementById('season-intro-sub').textContent =
    daysLeft === null
      ? `Stagione ${SEASON_INTRO.number}`
      : `Stagione ${SEASON_INTRO.number} · ${daysLeft} giorni di gioco`;

  document.getElementById('season-intro-tagline').textContent = SEASON_INTRO.tagline;

  const cards = document.getElementById('season-intro-cards');
  cards.innerHTML = SEASON_INTRO.items.map((item, i) => `
    <div class="season-intro-card ${item.rarity}" style="--i:${i}">
      <div class="season-intro-card-emoji">${item.emoji}</div>
      <div class="season-intro-card-name">${item.name}</div>
      <div class="season-intro-card-tag">${rarityLabel(item.rarity)}</div>
      <div class="season-intro-card-desc">${item.desc}</div>
      <div class="season-intro-card-tier">${item.where}</div>
    </div>
  `).join('');

  buildSeasonIntroConfetti();
}

function showSeasonIntro(passData) {
  const overlay = document.getElementById('season-intro-overlay');
  if (!overlay) return;

  renderSeasonIntro(passData);

  // Restart the CSS animations even if the overlay was already shown once.
  const panel = document.getElementById('season-intro');
  if (panel) {
    panel.style.animation = 'none';
    void panel.offsetWidth;
    panel.style.animation = '';
  }

  overlay.classList.remove('hidden');
  localStorage.setItem(seasonIntroSeenKey(), '1');

  // Fanfare lands with the title reveal.
  setTimeout(() => { try { Sounds.levelup(); } catch (e) {} }, 800);
}

function closeSeasonIntro() {
  document.getElementById('season-intro-overlay').classList.add('hidden');
  // Stop the confetti animations from running behind the hidden overlay.
  const wrap = document.getElementById('season-intro-confetti');
  if (wrap) wrap.innerHTML = '';
}

// Returns true when the intro was shown.
async function maybeShowSeasonIntro() {
  if (localStorage.getItem(seasonIntroSeenKey())) return false;

  const data = _passData || await fetchPassData();
  // Only pitch a season that is actually running.
  if (!data || data.active === false || data.started === false) return false;
  if (data.season_id && data.season_id !== SEASON_INTRO.id) return false;

  showSeasonIntro(data);
  return true;
}

function initSeasonIntroHandlers() {
  const closeBtn = document.getElementById('season-intro-close');
  const openBtn  = document.getElementById('season-intro-open');
  if (closeBtn) closeBtn.addEventListener('click', () => {
    closeSeasonIntro();
    maybeShowNewYearGift().catch(() => {});
  });
  if (openBtn) {
    openBtn.addEventListener('click', () => {
      closeSeasonIntro();
      showSeasonPass();
    });
  }
}

// ── Season Pass Screen ───────────────────────────────────────────────────────

function showSeasonPass() {
  showScreen('pass');
  loadSeasonPass();
}

// One "claim everything" button, shared by the pass and the missions: a big
// yellow bar with a gift, a count and a light sweep while something is ready.
function claimAllButtonHtml(id, count, what) {
  const ready = count > 0;
  return `
    <button id="${id}" class="claim-all ${ready ? 'is-ready' : ''}" ${ready ? '' : 'disabled'}>
      <span class="claim-all-icon">[[gift]]</span>
      <span class="claim-all-text">
        <b>${ready ? 'RISCATTA TUTTO' : 'TUTTO RISCATTATO'}</b>
        <small>${ready ? `${count} ${what} ${count === 1 ? 'pronta' : 'pronte'}` : 'Niente da ritirare per ora'}</small>
      </span>
      ${ready ? `<span class="claim-all-count">${count}</span>` : ''}
    </button>`;
}

async function loadSeasonPass() {
  const content = document.getElementById('pass-content');
  content.innerHTML = '<div class="loading">CARICAMENTO…</div>';

  const data = await fetchPassData();
  if (!data) { content.innerHTML = '<div class="loading">ERRORE CARICAMENTO PASS</div>'; return; }

  const pulsar = data.pulsar || 0;
  const claimed = data.claimed_tiers || [];

  document.getElementById('pass-pulsar-header').textContent = formatNumber(pulsar);
  updateMenuPassPanel(data);

  const daysLeft = getSeasonDaysLeft(data) ?? 0;
  const number = data.season_number || SEASON_INTRO.number;
  const info = data.started === false
    ? `Stagione ${number} · inizia il ${shortItalianDate(data.season_start)}`
    : `Stagione ${number} · ${daysLeft} giorni rimanenti`;

  content.innerHTML = `
    <div class="pass-header-card">
      <div class="pass-season-name">${SEASON_INTRO.emblemHtml} ${data.season_name} <span class="pass-season-sub">${data.season_subtitle || ''}</span></div>
      <div class="pass-season-info">${info}</div>
      <div class="pass-pulsar-section">
        <div class="pass-pulsar-label">[[bolt]] PULSAR: <strong>${formatNumber(pulsar)}</strong> / ${formatNumber(PASS_MAX_PULSAR)}</div>
        <div class="pass-bar-outer">
          <div class="pass-bar-fill" style="width:${getPulsarPercent(pulsar)}%"></div>
        </div>
      </div>
      <div class="pass-how">Completa le MISSIONI per guadagnare Pulsar. I tier PARTE 2 si riscattano dal ${shortItalianDate(data.part2_at)}.</div>
      <button class="btn btn-ghost pass-replay-intro-btn" id="pass-replay-intro">[[play]] RIVEDI INTRO STAGIONE</button>
    </div>
  `;

  const readyCount = (data.tiers || []).filter(t =>
    pulsar >= t.pulsar && !claimed.includes(`tier_${t.tier}`) && !(t.part === 2 && !data.part2)).length;
  content.insertAdjacentHTML('beforeend', `<div class="claim-all-row">${claimAllButtonHtml('claimAllPassBtn', readyCount, 'ricompense')}</div>`);
  const claimAllPassBtn = document.getElementById('claimAllPassBtn');
  if (claimAllPassBtn && readyCount > 0) {
    claimAllPassBtn.addEventListener('click', async () => {
      claimAllPassBtn.disabled = true;
      try { await claimAllPassTiers(); } finally { claimAllPassBtn.disabled = false; }
    });
  }

  const replayBtn = document.getElementById('pass-replay-intro');
  if (replayBtn) replayBtn.addEventListener('click', () => showSeasonIntro(data));

  const tiersEl = document.createElement('div');
  tiersEl.className = 'pass-tiers';
  const tiers = data.tiers || [];
  const lastTier = tiers.length ? tiers[tiers.length - 1].tier : 0;

  for (const tier of tiers) {
    const tierKey    = `tier_${tier.tier}`;
    const isUnlocked = pulsar >= tier.pulsar;
    const isClaimed  = claimed.includes(tierKey);
    const isGrand    = tier.tier === lastTier;
    const waitsPart2 = tier.part === 2 && !data.part2;
    const special    = ['ability', 'skin'].includes(tier.reward.type);

    const card = document.createElement('div');
    card.className = `pass-tier-card ${isUnlocked ? 'unlocked' : ''} ${isClaimed ? 'claimed' : ''} ${isGrand ? 'grand' : ''} ${special ? 'special' : ''}`;

    let action;
    if (isClaimed) action = '<div class="pass-tier-claimed">[[check]] RISCATTATO</div>';
    else if (isUnlocked && waitsPart2) action = `<div class="pass-tier-locked">[[snow]] DAL ${shortItalianDate(data.part2_at).toUpperCase()}</div>`;
    else if (isUnlocked) action = `<button class="btn btn-season pass-claim-btn" data-tier="${tier.tier}">RISCATTA</button>`;
    else action = `<div class="pass-tier-locked">[[lock]] ${formatNumber(tier.pulsar - pulsar)} Pulsar</div>`;

    card.innerHTML = `
      <div class="pass-tier-num">TIER ${tier.tier}${tier.part === 2 ? ' <span class="pass-tier-part">PARTE 2</span>' : ''}</div>
      <div class="pass-tier-pulsar">[[bolt]] ${formatNumber(tier.pulsar)}</div>
      <div class="pass-tier-reward">${rewardText(tier)}</div>
      ${action}
    `;

    const btn = card.querySelector('.pass-claim-btn');
    if (btn) btn.addEventListener('click', () => { btn.disabled = true; claimPassTier(tier.tier); });

    tiersEl.appendChild(card);
  }

  content.appendChild(tiersEl);
}

async function claimPassTier(tier) {
  const res = await apiFetch('/game/claim-pass-tier', {
    method: 'POST',
    body: JSON.stringify({ tier })
  });
  if (res.success) {
    const desc = res.data.rewardDesc || '';
    arcadeAlert(`[[check]] Ricompensa riscattata!\n${desc}`);
    loadSeasonPass();
    updateCurrency();
  } else {
    arcadeAlert(res.error || 'Errore nel riscattare la ricompensa');
  }
}

async function claimAllPassTiers() {
  const res = await apiFetch('/game/claim-all-pass-tiers', { method: 'POST' });
  if (res.success) {
    const list = (res.data.rewardDescs || []).map(d => `${d}`).join('\n');
    arcadeAlert(`[[check]] Riscattati ${res.data.tiers.length} tier del pass!\n\n${list}`);
    loadSeasonPass();
    updateCurrency();
  } else {
    arcadeAlert(res.error || 'Niente da riscattare');
    loadSeasonPass();
  }
}

// ── Missions Screen ──────────────────────────────────────────────────────────

function showMissions() {
  showScreen('missions');
  loadMissions();
}

async function loadMissions() {
  const content = document.getElementById('missions-content');
  content.innerHTML = '<div class="loading">CARICAMENTO…</div>';

  const data = await fetchPassData();
  if (!data) { content.innerHTML = '<div class="loading">ERRORE</div>'; return; }

  document.getElementById('missions-pulsar-header').textContent = formatNumber(data.pulsar || 0);
  updateMenuPassPanel(data);

  // Server returns missions already merged with progress data (use id not mission_id)
  const missions = data.missions || [];
  const currentWeek = data.current_week || 1;
  const claimableCount = missions.filter(m =>
    m.week <= currentWeek &&
    m.unlocked !== false &&
    m.completed &&
    !m.reward_claimed
  ).length;

  const all = data.all_missions_reward;
  const allBanner = all ? `
    <div class="missions-all-reward ${all.owned ? 'done' : ''}">
      [[antlers]] ${all.owned ? 'RENNA SPAZIALE OTTENUTA!' : `Riscatta tutte le ${all.total} missioni: ${rewardText(all)}`}
      <span class="missions-all-count">${all.claimed} / ${all.total}</span>
    </div>` : '';

  content.innerHTML = `
    <div class="missions-week-info">[[calendar]] ${data.started === false ? `Le missioni partono il ${shortItalianDate(data.season_start)}` : `Settimana ${currentWeek} / 7`} · [[bolt]] ${formatNumber(data.pulsar || 0)} Pulsar totali</div>
    ${allBanner}
    <div class="claim-all-row">${claimAllButtonHtml('claimAllMissionsBtn', claimableCount, 'missioni')}</div>
  `;
  const claimAllMissionsBtn = document.getElementById('claimAllMissionsBtn');
  if (claimAllMissionsBtn && claimableCount > 0) {
    claimAllMissionsBtn.addEventListener('click', async () => {
      claimAllMissionsBtn.disabled = true;
      try { await claimAllMissionRewards(); } finally { claimAllMissionsBtn.disabled = false; }
    });
  }

  const listEl = document.createElement('div');
  listEl.className = 'missions-list';

  for (const m of missions) {
    const isUnlocked = m.unlocked !== false && m.week <= currentWeek;
    const progress   = m.progress || 0;
    const completed  = m.completed || false;
    const claimed    = m.reward_claimed || false;
    const pct        = Math.min(100, Math.round((progress / m.target) * 100));

    // Build reward string
    const rewardParts = [`[[bolt]] +${m.pulsar}`];
    if (m.reward_coins) rewardParts.push(`[[coin]] +${formatNumber(m.reward_coins)}`);
    if (m.reward_gems)  rewardParts.push(`[[gem]] +${m.reward_gems}`);

    const card = document.createElement('div');
    card.className = `mission-card ${completed ? 'completed' : ''} ${claimed ? 'claimed' : ''} ${!isUnlocked ? 'locked' : ''}`;

    card.innerHTML = `
      <div class="mission-header">
        <div class="mission-week">Sett. ${m.week}</div>
        <span class="mission-difficulty mission-difficulty--${m.difficulty || 'easy'}">${DIFFICULTY_LABELS[m.difficulty] || m.difficulty || ''}</span>
        <div class="mission-pulsar">${rewardParts.join('  ')}</div>
      </div>
      <div class="mission-title">${m.title}</div>
      <div class="mission-desc">${m.desc}</div>
      ${isUnlocked
        ? `<div class="mission-progress-wrap">
             <div class="mission-progress-bar">
               <div class="mission-progress-fill ${completed ? 'done' : ''}" style="width:${pct}%"></div>
             </div>
             <div class="mission-progress-label">${formatNumber(progress)} / ${formatNumber(m.target)}</div>
           </div>`
        : `<div class="mission-locked-msg">[[lock]] Si sblocca alla settimana ${m.week}</div>`
      }
      ${completed && !claimed
        ? `<button class="btn btn-season mission-claim-btn" data-id="${m.id}">RISCATTA [[bolt]]</button>`
        : ''
      }
      ${claimed ? '<div class="mission-claimed-label">[[check]] RISCATTATO</div>' : ''}
    `;

    if (completed && !claimed) {
      const claimBtn = card.querySelector('.mission-claim-btn');
      claimBtn.addEventListener('click', async () => {
        claimBtn.disabled = true;
        try { await claimMissionReward(m.id); } finally { claimBtn.disabled = false; }
      });
    }

    listEl.appendChild(card);
  }

  content.appendChild(listEl);
}

async function claimMissionReward(missionId) {
  const res = await apiFetch('/game/claim-mission-reward', {
    method: 'POST',
    body: JSON.stringify({ missionId })
  });
  if (res.success) {
    const { pulsarEarned, totalPulsar, coinsEarned, gemsEarned } = res.data;
    let msg = `[[bolt]] +${pulsarEarned} Pulsar!`;
    if (coinsEarned > 0) msg += `\n[[coin]] +${formatNumber(coinsEarned)} Monete`;
    if (gemsEarned  > 0) msg += `\n[[gem]] +${gemsEarned} Gemme`;
    msg += `\n\nTotale: ${formatNumber(totalPulsar)} Pulsar`;
    if (res.data.allMissionsReward) msg += `\n\n[[antlers]] TUTTE LE MISSIONI COMPLETATE!\n${res.data.allMissionsReward.description}`;
    arcadeAlert(msg);
    loadMissions();
    updateMenuPassPanel({ pulsar: totalPulsar });
    updateCurrency();
  } else {
    arcadeAlert(res.error || 'Errore nel riscattare la missione');
  }
}

async function claimAllMissionRewards() {
  const res = await apiFetch('/game/claim-all-mission-rewards', {
    method: 'POST'
  });
  if (res.success) {
    const { claimedCount, pulsarEarned, totalPulsar, coinsEarned, gemsEarned } = res.data;
    let msg = `[[check]] Riscattate ${claimedCount} missioni!\n[[bolt]] +${pulsarEarned} Pulsar`;
    if (coinsEarned > 0) msg += `\n[[coin]] +${formatNumber(coinsEarned)} Monete`;
    if (gemsEarned > 0) msg += `\n[[gem]] +${gemsEarned} Gemme`;
    msg += `\n\nTotale: ${formatNumber(totalPulsar)} Pulsar`;
    if (res.data.allMissionsReward) msg += `\n\n[[antlers]] TUTTE LE MISSIONI COMPLETATE!\n${res.data.allMissionsReward.description}`;
    arcadeAlert(msg);
    loadMissions();
    updateMenuPassPanel({ pulsar: totalPulsar });
    updateCurrency();
  } else {
    arcadeAlert(res.error || 'Nessuna missione riscattabile');
  }
}

// ── Advent calendar ──────────────────────────────────────────────────────────
// One box a day, 11 Dec → 1 Jan. The server decides what can be opened; a box stays
// openable for a few days after its own (data.advent.grace_days).

const ADVENT_LABELS = { opened: 'APERTA', open: 'APRI', missed: 'SCADUTA', locked: '' };

function adventOpenable(advent) {
  return advent ? advent.boxes.filter(b => b.state === 'open').length : 0;
}

function updateAdventChip(data) {
  const chip = document.getElementById('btn-advent');
  if (!chip) return;
  const advent = data?.advent;
  chip.classList.toggle('hidden', !advent || data.active === false);
  const tag = document.getElementById('advent-button-status');
  const n = adventOpenable(advent);
  if (tag) tag.textContent = n ? `[[dot]] ${n} DA APRIRE` : '';
}

function openAdventOverlay() {
  const overlay = document.getElementById('advent-overlay');
  if (!overlay) return;
  document.getElementById('advent-result').classList.add('hidden');
  overlay.classList.remove('hidden');
  const grid = document.getElementById('advent-grid');
  grid.innerHTML = '<div class="loading">CARICAMENTO…</div>';
  fetchPassData().then(data => renderAdvent(data?.advent));
}

function closeAdventOverlay() {
  document.getElementById('advent-overlay').classList.add('hidden');
  if (_passData) updateAdventChip(_passData);
}

function renderAdvent(advent) {
  const grid = document.getElementById('advent-grid');
  const sub = document.getElementById('advent-sub');
  if (!advent) {
    grid.innerHTML = '<div class="loading">Il calendario apre con la stagione</div>';
    return;
  }
  const opened = advent.boxes.filter(b => b.state === 'opened').length;
  if (sub) {
    sub.textContent = `${opened} / ${advent.boxes.length} aperte · le caselle perse si recuperano per ${advent.grace_days} giorni`;
  }
  grid.innerHTML = advent.boxes.map(b => {
    const day = Number(b.date.slice(8, 10));
    const icons = b.rewards ? b.rewards.map(r => REWARD_ICONS[r.type] || '[[gift]]').join('') : '[[gift]]';
    const big = b.rewards && b.rewards.some(r => r.type === 'ability' || r.type === 'skin');
    const title = b.rewards ? b.rewards.map(rewardText).join(' + ') : 'Sorpresa';
    return `<button class="advent-cell is-${b.state} ${b.today ? 'is-today' : ''} ${big ? 'is-big' : ''}"
      data-box="${b.box}" ${b.state === 'open' ? '' : 'disabled'} title="${title}">
      <span class="advent-day">${day}</span>
      <span class="advent-icon">${b.state === 'locked' ? '[[gift]]' : icons}</span>
      <span class="advent-state">${b.today && b.state === 'open' ? 'OGGI' : ADVENT_LABELS[b.state]}</span>
    </button>`;
  }).join('') + `<div class="advent-bonus ${advent.allOpened ? 'done' : ''}">
      [[star]] TUTTE E ${advent.boxes.length}: ${advent.bonus.map(rewardText).join(' + ')}
    </div>`;

  grid.querySelectorAll('.advent-cell.is-open').forEach(btn => {
    btn.addEventListener('click', () => openAdventBox(Number(btn.dataset.box), btn));
  });
}

async function openAdventBox(box, btn) {
  if (btn) btn.disabled = true;
  const res = await apiFetch('/game/open-advent', { method: 'POST', body: JSON.stringify({ box }) });
  const result = document.getElementById('advent-result');
  result.classList.remove('hidden');
  if (!res.success) {
    result.innerHTML = `<div class="advent-result-err">${res.error || 'Errore'}</div>`;
    if (btn) btn.disabled = false;
    return;
  }
  const lines = res.data.rewards.map(r => `<div>${rewardText(r)}</div>`).join('');
  const bonus = res.data.bonus
    ? `<div class="advent-result-bonus">[[star]] CALENDARIO COMPLETO!</div>${res.data.bonus.map(r => `<div>${rewardText(r)}</div>`).join('')}`
    : '';
  const date = res.data.advent?.boxes.find(b => b.box === box)?.date;
  result.innerHTML = `<div class="advent-result-title">${date ? shortItalianDate(date).toUpperCase() : `CASELLA ${box}`}</div>${lines}${bonus}`;
  try { Sounds.levelup(); } catch (e) {}
  if (_passData) _passData.advent = res.data.advent;
  renderAdvent(res.data.advent);
  if (_passData) updateAdventChip(_passData);
  updateCurrency();
}

// ── Event gifts (welcome pack, PIONIERE pack, New Year) ──────────────────────
// The server lists the gifts open to this pilot; `current` is the first one
// still to open. The menu chip and the overlay always show `current`, and after
// a claim the overlay moves on to the next gift. The New Year countdown above
// the menu and "BUON 2027!" live below; fireworks live in arcade_menu.js.

let _giftData = null;
let _giftShown = null;   // gift currently in the overlay

const GIFT_CHIP = { welcome: 'BENVENUTO', pioneer: 'PIONIERE', newyear: 'REGALO 2027' };
const GIFT_DONE = { welcome: 'BUON VOLO!', pioneer: 'GRAZIE, PIONIERE!', newyear: 'FELICE 2027!' };

async function refreshNewYearGift() {
  const chip = document.getElementById('btn-newyear-gift');
  if (!chip) return null;
  const res = await apiFetch('/game/event-gift');
  _giftData = res.success ? res.data : null;
  const cur = _giftData && _giftData.current;
  chip.classList.toggle('hidden', !cur);
  if (cur) chip.innerHTML = `${GIFT_CHIP[cur.kind] || 'REGALO'} <span class="arc-tag">[[dot]] DA APRIRE</span>`;
  return _giftData;
}

function showGift(g) {
  _giftShown = g;
  document.getElementById('newyear-title').textContent = g.title;
  document.getElementById('newyear-sub').textContent = g.sub;
  const year = document.querySelector('#newyear-overlay .newyear-year');
  if (year) year.textContent = g.kind === 'newyear' ? '2027' : g.kind === 'pioneer' ? '[[star]]' : 'SELENE';
  document.getElementById('newyear-rewards').innerHTML = g.rewards.map(r => `<div>${rewardText(r)}</div>`).join('');
  const btn = document.getElementById('newyear-claim');
  btn.disabled = g.claimed;
  btn.dataset.mode = 'claim';
  btn.textContent = g.claimed ? '[[check]] GIÀ APERTO' : 'APRI IL REGALO';
}

function openNewYearGift() {
  const overlay = document.getElementById('newyear-overlay');
  if (!overlay || !_giftData || !_giftData.current) return;
  showGift(_giftData.current);
  overlay.classList.remove('hidden');
}

async function claimNewYearGift() {
  const btn = document.getElementById('newyear-claim');
  if (btn.dataset.mode === 'next') { openNewYearGift(); return; }
  const g = _giftShown;
  if (!g) return;
  btn.disabled = true;
  const res = await apiFetch('/game/claim-event-gift', { method: 'POST', body: JSON.stringify({ giftId: g.id }) });
  const list = document.getElementById('newyear-rewards');
  if (!res.success) {
    list.innerHTML += `<div class="advent-result-err">${res.error || 'Errore'}</div>`;
    return;
  }
  list.innerHTML = `<div class="advent-result-title">${GIFT_DONE[g.kind] || 'FATTO!'}</div>` + res.data.rewards.map(r => `<div>${rewardText(r)}</div>`).join('');
  g.claimed = true;
  if (g.kind === 'newyear' && typeof window.newYearBurst === 'function') window.newYearBurst();
  try { Sounds.levelup(); } catch (e) {}
  updateCurrency();
  await refreshNewYearGift();
  if (res.data.next && _giftData && _giftData.current) {
    btn.dataset.mode = 'next';
    btn.disabled = false;
    btn.textContent = 'PROSSIMO REGALO [[play]]';
  } else {
    btn.textContent = '[[check]] GIÀ APERTO';
  }
}

// Pops the waiting gift once per session (called by the welcome flow and
// after the season intro is closed)
async function maybeShowNewYearGift() {
  const g = await refreshNewYearGift();
  if (!g || !g.current || sessionStorage.getItem('gs_gift_seen')) return false;
  sessionStorage.setItem('gs_gift_seen', '1');
  openNewYearGift();
  return true;
}

// Countdown on 31 Dec, BUON 2027 on 1 Jan. Ticks only while the menu shows.
function updateNewYearCountdown() {
  const el = document.getElementById('arc-countdown');
  if (!el || typeof WINTER_SEASON_RANGE === 'undefined') return;
  const now = seasonNow();
  const ny = WINTER_SEASON_RANGE.newYear;
  const H = 3600000;
  if (now >= ny - 24 * H && now < ny) {
    const s = Math.ceil((ny - now) / 1000);
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    el.innerHTML = s <= 10 ? `<span class="arc-countdown-big">${s}</span>` : `2027 TRA <span>${hh}:${mm}:${ss}</span>`;
    el.classList.toggle('is-final', s <= 60);
    el.classList.remove('hidden', 'is-new');
  } else if (now >= ny && now < ny + 24 * H) {
    el.textContent = 'BUON 2027!';
    el.classList.add('is-new');
    el.classList.remove('hidden', 'is-final');
  } else {
    el.classList.add('hidden');
  }
}
setInterval(() => {
  if (document.getElementById('screen-menu')?.classList.contains('active')) updateNewYearCountdown();
}, 250);

// ── Init ─────────────────────────────────────────────────────────────────────

function initPassHandlers() {
  document.getElementById('btn-pass').addEventListener('click', showSeasonPass);
  document.getElementById('btn-missions').addEventListener('click', showMissions);
  document.getElementById('pass-back').addEventListener('click', showMainMenu);
  document.getElementById('missions-back').addEventListener('click', showMainMenu);
  document.getElementById('btn-advent')?.addEventListener('click', openAdventOverlay);
  document.getElementById('advent-close')?.addEventListener('click', closeAdventOverlay);
  document.getElementById('btn-newyear-gift')?.addEventListener('click', openNewYearGift);
  document.getElementById('newyear-claim')?.addEventListener('click', claimNewYearGift);
  document.getElementById('newyear-close')?.addEventListener('click', () => document.getElementById('newyear-overlay').classList.add('hidden'));
  initSeasonIntroHandlers();
}

window.initPassHandlers      = initPassHandlers;
window.updateMenuPassPanel   = updateMenuPassPanel;
window.fetchPassData         = fetchPassData;
window.maybeShowSeasonIntro  = maybeShowSeasonIntro;
window.maybeShowNewYearGift  = maybeShowNewYearGift;
window.refreshNewYearGift    = refreshNewYearGift;
window.showSeasonIntro       = showSeasonIntro;
