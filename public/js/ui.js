// ===== UI MODULE =====

let _profileData = null;
let _selectedAbilityForSlot = null;
let _lbType = 'scores';
let _lbFilter = 'all';
let _collFilter = 'all';
let _skinFilter = 'all';
let _brAuraStatus = {};
let _wheelCountdownTimer = null;
let _wheelRotation = 0;
let _wheelSpinning = false;


const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const WHEEL_COOLDOWN_MS = 12 * MINUTES_PER_HOUR * SECONDS_PER_MINUTE * MS_PER_SECOND;

// Geode colours by crate type (lunarfx.js)
const GEODE_ACCENTS = { mystery: '#a9cdd3', galactic: '#b79ad0', void: '#c98a78', stellar: '#ffc24d', nova: '#d98a3c' };

const _geodeUrls = {};
function geodeImg(type, cls = 'geode-img') {
  if (typeof LunarArt === 'undefined') return pxi('geode');
  if (!_geodeUrls[type]) {
    const url = LunarArt.geode(GEODE_ACCENTS[type] || '#b79ad0').toDataURL();
    if (!SpriteBook.loaded) return `<img class="${cls}" alt="" src="${url}">`;
    _geodeUrls[type] = url;
  }
  return `<img class="${cls}" alt="" src="${_geodeUrls[type]}">`;
}
function paintGeodeCards() {
  document.querySelectorAll('.crate-card[data-crate], .skin-crate-card[data-crate]').forEach(card => {
    const icon = card.querySelector('.crate-card-icon, .skin-crate-icon');
    if (icon && !icon.dataset.geode) { icon.innerHTML = geodeImg(card.dataset.crate); icon.dataset.geode = '1'; }
  });
}

const WHEEL_SEGMENTS = [
  { id: 'coins', label: '[[coin]]<br>MONETE', short: 'MONETE', color: '#ffc24d', icon: 'coin' },
  { id: 'gems', label: '[[gem]]<br>GEMME', short: 'GEMME', color: '#a9cdd3', icon: 'gem' },
  { id: 'ability_common', label: 'ABILITÀ<br>COMUNE', cssClass: 'common', short: 'COMUNE', color: '#aaaaaa', icon: 'spark' },
  { id: 'ability_rare', label: 'ABILITÀ<br>RARA', cssClass: 'rare', short: 'RARA', color: '#6fa3b8', icon: 'spark' },
  { id: 'ability_epic', label: 'ABILITÀ<br>EPICA', cssClass: 'epic', short: 'EPICA', color: '#a98bc9', icon: 'spark' },
  { id: 'ability_epic_2', label: 'ABILITÀ<br>EPICA', cssClass: 'epic', short: 'EPICA', color: '#a98bc9', icon: 'spark' },
  { id: 'crate_mystery', label: 'CASSA<br>MYSTERY', short: 'MYSTERY', color: '#dbd2c1', icon: 'geode' },
  { id: 'crate_void', label: 'CASSA<br>VOID', short: 'VOID', color: '#c98a78', icon: 'geode' }
];

function showMainMenu() {
  showScreen('menu');
  if (typeof GuestUI !== 'undefined') GuestUI.syncMenu();
  updateCurrency();
  refreshWheelStatus();
  refreshPatchNotesBadge();
  initStarField('menuStars');
  if (window.refreshNewYearGift) window.refreshNewYearGift().catch(() => {});
  // Refresh season pass mini-panel
  if (window.fetchPassData) {
    window.fetchPassData().then(data => {
      if (data && window.updateMenuPassPanel) window.updateMenuPassPanel(data);
    }).catch(() => {});
  }
}

async function updateCurrency() {
  const res = await apiFetch('/game/profile');
  if (res.success) {
    _profileData = res.data;
    refreshWheelStatus();
    if (window.refreshPassDots) window.refreshPassDots();
  }
}

function showProfile() {
  showScreen('profile');
  loadProfile();
}

async function loadProfile() {
  const content = document.getElementById('profile-content');
  content.innerHTML = '<div class="loading">CARICAMENTO…</div>';

  const res = await apiFetch('/game/profile');
  if (!res.success) { content.innerHTML = `<div class="loading">ERRORE: ${escapeHtml(res.error)}</div>`; return; }
  const d = res.data;
  _profileData = d;

  const aCount = (d.abilities || []).length;
  const total = Object.keys(ABILITIES).length;

  const equippedSkin = d.equipped_skin || 'default';
  const skinObj = SKINS[equippedSkin];
  const skinLabel = skinObj ? `${skinObj.emoji} ${skinObj.name}` : '[[ship]] NESSUNA';
  const skinsOwned = (d.skins || []).length;
  // seasonal and streak pieces count only once they are yours: never "31/27"
  const outOf = (all, own, extra) => { const ids = new Set((own || []).map(o => o.ability_id || o.skin_id || o.id || o)); return Object.entries(all).filter(([id, a]) => !extra(a) || ids.has(id)).length; };
  const aTotal = Math.max(aCount, outOf(ABILITIES, d.abilities, a => a.season_exclusive));
  const sTotal = Math.max(skinsOwned, outOf(SKINS, d.skins, s => s.season_exclusive || s.streak_exclusive));
  content.innerHTML = (typeof PilotStyle !== 'undefined' ? PilotStyle.cardHtml(d) : '') + `
    <div class="profile-card">
      <h3>PILOTA</h3>
      <div class="stat-row"><span>NICKNAME</span><span class="val"><span data-no-i18n>${escapeHtml(d.nickname)}</span>${badgeHtml(d.badges)}</span></div>
      <div class="stat-row"><span>IN SERVIZIO DAL</span><span class="val">${new Date(d.created_at).toLocaleDateString(I18N.locale)}</span></div>
    </div>
    <div class="profile-card">
      <h3>VALUTE</h3>
      <div class="stat-row"><span>[[coin]] MONETE</span><span class="val">${formatNumber(d.coins)}</span></div>
      <div class="stat-row"><span>[[gem]] GEMME</span><span class="val">${formatNumber(d.gems)}</span></div>
      <div class="stat-row"><span>[[meteor]] FIONDA</span><span class="val">${getWheelStatusLabel(d.wheel_available)}</span></div>
    </div>
    <div class="profile-card">
      <h3>STATISTICHE</h3>
      <div class="stat-row"><span>PARTITE</span><span class="val">${d.games_played}</span></div>
      <div class="stat-row"><span>RECORD PUNTI</span><span class="val">${formatNumber(d.max_score)}</span></div>
      <div class="stat-row"><span>RECORD WAVE</span><span class="val">${d.max_wave}</span></div>
      <div class="stat-row"><span>ABILITÀ</span><span class="val">${aCount}/${aTotal}</span></div>
      <div class="stat-row"><span>CASSE GRATIS</span><span class="val">${(d.free_mystery_crates || 0) + (d.free_void_crates || 0)}</span></div>
      ${d.upgrade_tokens ? `<div class="stat-row"><span>[[up]] GETTONI</span><span class="val">${d.upgrade_tokens}</span></div>` : ''}
      ${d.bonus_wheel_spins ? `<div class="stat-row"><span>[[meteor]] LANCI EXTRA</span><span class="val">${d.bonus_wheel_spins}</span></div>` : ''}
      <div class="stat-row"><span>AURE POSSEDUTE</span><span class="val">${skinsOwned}/${sTotal}</span></div>
    </div>
    <div class="profile-card">
      <h3>[[aura]] AURA EQUIPAGGIATA</h3>
      <div class="stat-row"><span>AURA</span><span class="val" style="color:#f3ecdf">${skinLabel}</span></div>
      ${skinObj ? `<div class="stat-row"><span>BOOST</span><span class="val" style="font-size:0.38rem;color:var(--yellow)">${skinObj.description}</span></div>` : ''}
      ${skinObj?.season_exclusive ? `<div class="stat-row"><span style="color:#ffc24d">[[star]] ESCLUSIVA STAGIONE</span><span class="val" style="color:#ffc24d">${skinObj.season_tag || 'Season Pass'}</span></div>` : ''}
      ${skinObj?.streak_exclusive ? `<div class="stat-row"><span style="color:#ffc24d">[[fire]] ESCLUSIVA STREAK</span><span class="val" style="color:#ffc24d">${skinObj.streak_tag || '30 Giorni'}</span></div>` : ''}
    </div>
    <div class="profile-card">
      <h3>[[key]] CODICE DI RECUPERO</h3>
      <div class="stat-row"><span style="font-size:0.34rem;line-height:1.6;color:rgba(255,255,255,0.7)">Serve a rientrare se dimentichi la password. Generarne uno nuovo annulla il precedente.</span></div>
      <button class="btn btn-ghost btn-tiny" id="profile-new-recovery">GENERA NUOVO CODICE</button>
    </div>
    <div class="profile-card">
      <h3>TRAGUARDI</h3>
      ${renderAchievements(d.achievements || [])}
    </div>
  `;

  const recoveryBtn = document.getElementById('profile-new-recovery');
  if (recoveryBtn) recoveryBtn.addEventListener('click', regenerateRecoveryCode);
  // a saved style redraws the card (and the BASE avatar next time it shows)
  if (typeof PilotStyle !== 'undefined') PilotStyle.wire(d, () => showProfile());
}

// A new code invalidates the old one, so ask for the password first: otherwise
// anyone at an unattended screen could walk away with a way back into the account.
function regenerateRecoveryCode() {
  let newCode = null;
  openPasswordDialog({
    title: 'NUOVO CODICE DI RECUPERO',
    description: 'Il codice attuale smetterà di funzionare. Conferma con la tua password.',
    confirmLabel: 'GENERA CODICE',
    onSubmit: async ({ current }) => {
      const res = await apiFetch('/game/regenerate-recovery-code', {
        method: 'POST', body: JSON.stringify({ password: current })
      });
      if (!res.success || !res.data.recoveryCode) return getToken() ? (res.error || 'Impossibile generare il codice') : null;
      newCode = res.data.recoveryCode;
      return null;
    }
  });
  // Show the code once the password dialog has closed
  document.getElementById('password-dialog')?.addEventListener('close', () => {
    if (newCode) showRecoveryCode(newCode);
  }, { once: true });
}

const ACHIEVEMENT_DEFS = [
  { id: 'score_1k',   name: 'Primo Sangue',   desc: '1.000 punti' },
  { id: 'score_10k',  name: 'Pistolero',      desc: '10.000 punti' },
  { id: 'score_100k', name: 'Leggenda Spaziale', desc: '100.000 punti' },
  { id: 'score_1m',   name: 'Milionario',     desc: '1.000.000 punti' },
  { id: 'wave_5',     name: 'Sopravvissuto',  desc: 'Raggiungi la wave 5' },
  { id: 'wave_10',    name: 'Veterano',       desc: 'Raggiungi la wave 10' },
  { id: 'wave_25',    name: "Pilota d'Élite", desc: 'Raggiungi la wave 25' },
  { id: 'wave_50',    name: 'Eroe di Selene', desc: 'Raggiungi la wave 50' },
  { id: 'kills_100',  name: 'Centurione',     desc: 'Abbatti 100 nemici' },
  { id: 'kills_500',  name: 'Annientatore',   desc: 'Abbatti 500 nemici' },
  { id: 'chain_50',   name: 'Concatenatore',  desc: 'Catena 50 in una partita' },
  { id: 'chain_150',  name: 'Reazione a Catena', desc: 'Catena 150 in una partita' },
  { id: 'perfect_5',  name: 'Intoccabile',    desc: '5 wave perfette in una partita' },
  { id: 'graze_100',  name: 'Pelo di Cometa', desc: '100 graze in una partita' },
  { id: 'medals_50',  name: 'Collezionista',  desc: '50 medaglie in una partita' },
  { id: 'weapon_max', name: 'Arsenale Completo', desc: "Porta l'arma al massimo" }
];

function renderAchievements(unlocked) {
  const all = ACHIEVEMENT_DEFS;
  const unlockedIds = unlocked.map(a => a.achievement_id);
  return all.map(a => {
    const done = unlockedIds.includes(a.id);
    return `<div class="stat-row" style="color:${done?'#ffc24d':'#7d93b5'}">
      <span>${done?'[[star]]':'[[starOff]]'} ${a.name}</span><span class="val" style="font-size:0.4rem">${a.desc}</span>
    </div>`;
  }).join('');
}

function showCollection() {
  showScreen('collection');
  _collFilter = 'all';
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  document.querySelector('.filter-btn[data-rarity="all"]').classList.add('active');
  loadCollection();
}

async function loadCollection() {
  const grid = document.getElementById('ability-grid');
  grid.innerHTML = '<div class="loading">CARICAMENTO…</div>';

  const res = await apiFetch('/game/profile');
  if (!res.success) { grid.innerHTML = '<div class="loading">ERRORE</div>'; return; }
  _profileData = res.data;

  document.getElementById('coll-coins').textContent = formatNumber(res.data.coins || 0);
  // (optional elements: a page cached from before the season lacks them)
  const tokens = res.data.upgrade_tokens || 0;
  const tokensEl = document.getElementById('coll-tokens');
  if (tokensEl) tokensEl.textContent = tokens;
  document.getElementById('coll-tokens-wrap')?.classList.toggle('hidden', !tokens);

  renderAbilityGrid(res.data);
}

// STELLE (copies) + MAESTRIA (uses in runs, confirmed with coins): the
// server sends both per owned ability; level = stars + mastery.
function starsHtml(stars, max = 5) {
  let out = '';
  for (let i = 1; i <= max; i++) out += `<i class="st ${i <= stars ? 'on' : ''}"></i>`;
  return `<span class="stars-row" aria-label="${stars} stelle su ${max}">${out}</span>`;
}

function masteryHtml(a) {
  const max = a.mastery >= 5;
  const pct = max ? 100 : Math.round(100 * Math.min(1, (a.mastery_xp || 0) / (a.mastery_need || 1)));
  return `<div class="mastery-row"><span class="mastery-lbl">MAESTRIA ${a.mastery}/5</span>
    <span class="mastery-bar ${max ? 'max' : pct >= 100 ? 'ready' : ''}"><b style="width:${pct}%"></b></span></div>`;
}

// Stars of an owned aura (1 when the server sent none)
function skinStarsOf(skinId, profile = _profileData) {
  return (profile && profile.skin_stars && profile.skin_stars[skinId]?.stars) || 1;
}

function renderAbilityGrid(profile) {
  const grid = document.getElementById('ability-grid');
  const ownedMap = {};
  for (const a of (profile.abilities || [])) ownedMap[a.ability_id] = a;

  const abilities = Object.values(ABILITIES).filter(a => {
    return _collFilter === 'all' || a.rarity === _collFilter;
  });

  const loadout = getLoadout();
  renderHangarBay(profile);
  renderHangarSets(profile);

  grid.innerHTML = '';
  for (const ability of abilities) {
    const owned = ownedMap[ability.id];
    const slotIdx = loadout.indexOf(ability.id);
    const card = document.createElement('div');
    card.className = `ability-card ${ability.rarity} ${owned ? '' : 'locked'}`;

    // (innerHTML is built in one go: `+=` after appendChild would re-serialise
    // the card and wipe a canvas icon, which is why the icons used to be blank)
    card.innerHTML = `
      <div class="ability-rarity-tag">${rarityLabel(ability.rarity)}</div>
      <img class="ability-icon-img" alt="" style="width:32px;height:32px" src="${GameAssets.abilityIconURL(ability.id, ability.rarity)}">
      ${slotIdx >= 0 ? `<div class="ability-slot-badge">${SLOT_KEYS[slotIdx]}</div>` : ''}
      <div class="ability-name">${ability.name}</div>
      ${ability.season_exclusive ? `<div class="ability-season-tag">${ability.season_tag || 'SEASON PASS'}</div>` : ''}
      ${owned ? `${starsHtml(owned.stars)}${masteryHtml(owned)}<div class="ability-level">LV ${owned.level}/10</div>` : ability.season_exclusive ? `<div class="ability-level" style="color:#ffc24d">${ability.unlock_label || 'SOLO DAL PASS'}</div>` : ability.unlock ? `<div class="ability-level" style="color:#ffd23f">[[lock]] ${ability.unlock.startsWith('Incarichi') ? 'INCARICHI' : 'CAMPAGNA'}</div>` : '<div class="ability-level" style="color:#8a847a">BLOCCATA</div>'}
    `;

    if (owned) {
      const ready = owned.mastery < 5 && owned.mastery_xp >= owned.mastery_need;
      if (owned.mastery >= 5) {
        const maxEl = document.createElement('div');
        maxEl.className = 'mastery-note max';
        maxEl.textContent = owned.stars >= 5 ? 'TUTTO AL MAX' : 'MAESTRIA MAX';
        card.appendChild(maxEl);
      } else if (ready) {
        const btn = document.createElement('button');
        btn.className = 'upgrade-btn';
        btn.textContent = `[[up]] ${formatNumber(owned.mastery_cost)}[[coin]]`;
        btn.title = stripIcons(`Conferma la maestria ${owned.mastery + 1}`);
        btn.addEventListener('click', e => {
          e.stopPropagation();
          upgradeAbility(ability.id, btn, profile);
        });
        card.appendChild(btn);
        // Season streak tokens pay a mastery level instead of coins
        if (profile.upgrade_tokens > 0) {
          const tokenBtn = document.createElement('button');
          tokenBtn.className = 'upgrade-btn token-btn';
          tokenBtn.textContent = '[[up]] GETTONE';
          tokenBtn.title = 'Usa un gettone al posto delle monete';
          tokenBtn.addEventListener('click', e => {
            e.stopPropagation();
            useUpgradeToken(ability, tokenBtn);
          });
          card.appendChild(tokenBtn);
        }
      } else {
        const xpEl = document.createElement('div');
        xpEl.className = 'mastery-note';
        xpEl.textContent = `USI ${owned.mastery_xp}/${owned.mastery_need}`;
        card.appendChild(xpEl);
      }
    }

    // Click anywhere on card opens ability info popup
    card.addEventListener('click', () => openAbilityInfo(ability, owned || null));

    grid.appendChild(card);
  }
}

async function upgradeAbility(abilityId, btn, profile) {
  const owned = (profile.abilities || []).find(a => a.ability_id === abilityId);
  if (!owned) return;
  if (profile.coins < owned.mastery_cost) {
    arcadeAlert('Monete insufficienti!');
    return;
  }

  const label = btn.textContent;
  btn.textContent = '...';
  btn.disabled = true;

  const res = await apiFetch('/game/upgrade-ability', {
    method: 'POST',
    body: JSON.stringify({ abilityId })
  });

  if (res.success) {
    try { Sounds.levelup(); } catch (e) {}
    loadCollection();
  } else {
    arcadeAlert(res.error || 'Potenziamento non riuscito');
    btn.textContent = label;
    btn.disabled = false;
  }
}

async function useUpgradeToken(ability, btn) {
  if (!await arcadeConfirm(`Usare 1 gettone per confermare la maestria di ${ability.name} senza spendere monete?`, 'USA GETTONE')) return;
  btn.disabled = true;
  const res = await apiFetch('/game/use-upgrade-token', {
    method: 'POST',
    body: JSON.stringify({ abilityId: ability.id })
  });
  if (res.success) {
    try { Sounds.levelup(); } catch (e) {}
    loadCollection();
  } else {
    arcadeAlert(res.error || 'Errore');
    btn.disabled = false;
  }
}

// ===== LOADOUT =====
// The abilities the player carries into a run, saved per account. Stored as ids
// only: the definition and the current level are resolved at launch, so an
// upgrade or a lost ability can never leave a stale copy in the loadout.
const SLOT_KEYS = ['Q', 'E', 'R'];

function loadoutKey() { return `gs_loadout_${getNickname() || 'guest'}`; }

function getLoadout() {
  try {
    const raw = JSON.parse(localStorage.getItem(loadoutKey()));
    if (Array.isArray(raw)) return [0, 1, 2].map(i => (typeof raw[i] === 'string' ? raw[i] : null));
  } catch (e) {}
  return [null, null, null];
}

function setLoadout(slots) {
  try { localStorage.setItem(loadoutKey(), JSON.stringify(slots)); } catch (e) {}
}

// Resolve the saved loadout against what the player owns right now.
function buildLoadoutSlots(abilities) {
  const levels = {};
  for (const a of abilities || []) levels[a.ability_id] = a.level || 1;
  return getLoadout().map(id => {
    if (!id || !ABILITIES[id] || !levels[id]) return null;
    return { ...ABILITIES[id], level: levels[id] };
  });
}

// HANGAR bay: the equipped ship (aura) with the Q/E/R loadout and the aura
// slot. A filled slot opens the ability card, an empty one explains how to fill it.
let _hangarShipUrl = { id: null, url: null };
function renderHangarBay(profile) {
  const bay = document.getElementById('hangar-bay');
  if (!bay) return;
  const levels = {};
  const ownedById = {};
  for (const a of (profile.abilities || [])) { levels[a.ability_id] = a.level; ownedById[a.ability_id] = a; }
  const skinId = profile.equipped_skin || 'default';
  if (_hangarShipUrl.id !== skinId && typeof ShipRenderer !== 'undefined') {
    try { _hangarShipUrl = { id: skinId, url: ShipRenderer.previewURL(getSkinVisual(skinId), 144) }; } catch (e) {}
  }
  const skinName = (typeof SKINS !== 'undefined' && SKINS[skinId]?.name) || 'STANDARD';
  const slots = getLoadout().map((id, i) => {
    const a = id && ABILITIES[id] && levels[id] ? ABILITIES[id] : null;
    return a
      ? `<button class="bay-slot ${a.rarity}" data-slot-ability="${a.id}"><span class="bay-key">${SLOT_KEYS[i]}</span><img alt="" src="${GameAssets.abilityIconURL(a.id, a.rarity)}"><span class="bay-name">${a.name}</span><span class="bay-lv">LV ${levels[id]}</span></button>`
      : `<button class="bay-slot is-empty" data-slot-empty="${i}"><span class="bay-key">${SLOT_KEYS[i]}</span><span class="bay-plus">[[plus]]</span><span class="bay-name">LIBERO</span></button>`;
  }).join('');
  bay.innerHTML = `
    <div class="bay-ship">${_hangarShipUrl.url ? `<img alt="" src="${_hangarShipUrl.url}">` : ''}<span class="bay-pad" aria-hidden="true"></span></div>
    <div class="bay-slots">${slots}
      <button class="bay-slot bay-aura" data-slot-aura="1"><span class="bay-key">AURA</span>${_hangarShipUrl.url ? `<img alt="" src="${_hangarShipUrl.url}">` : ''}<span class="bay-name">${escapeHtml(String(skinName).toUpperCase())}</span></button>
    </div>`;
  bay.querySelectorAll('[data-slot-ability]').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.slotAbility;
    openAbilityInfo(ABILITIES[id], ownedById[id] || null);
  }));
  bay.querySelectorAll('[data-slot-empty]').forEach(b => b.addEventListener('click', () => {
    arcadeAlert('Tocca un\'abilità che possiedi e scegli EQUIPAGGIA per metterla in questo slot.');
  }));
  bay.querySelector('[data-slot-aura]')?.addEventListener('click', showSkins);
}

// SET 1/2/3 (like card decks): each saves the aura + Q/E/R. USA puts them on
// (only what is still owned), SALVA stores what is equipped now. Server-side,
// so the sets follow the account.
function renderHangarSets(profile) {
  const box = document.getElementById('hangar-sets');
  if (!box) return;
  const sets = Array.isArray(profile.loadouts) ? profile.loadouts : [null, null, null];
  const owned = new Set((profile.abilities || []).map(a => a.ability_id));
  const nowSkin = profile.equipped_skin || 'default';
  const nowLoadout = getLoadout();
  const same = set => set && set.skin === nowSkin && set.abilities.every((id, i) => (id || null) === (nowLoadout[i] || null));
  box.innerHTML = [0, 1, 2].map(i => {
    const set = sets[i];
    const icons = set
      ? set.abilities.map(id => id && ABILITIES[id]
        ? `<img alt="" src="${GameAssets.abilityIconURL(id, ABILITIES[id].rarity)}" class="${owned.has(id) ? '' : 'gone'}">`
        : '<span class="hs-empty"></span>').join('')
      : '<span class="hs-none">VUOTO</span>';
    return `<div class="hset ${same(set) ? 'is-on' : ''}">
      <div class="hset-head">SET ${i + 1}${same(set) ? ' [[check]]' : ''}</div>
      <div class="hset-icons">${icons}</div>
      <div class="hset-btns">
        <button class="btn btn-cyan" data-set-use="${i}" ${set ? '' : 'disabled'}>USA</button>
        <button class="btn btn-ghost" data-set-save="${i}">SALVA</button>
      </div></div>`;
  }).join('');
  box.querySelectorAll('[data-set-use]').forEach(b => b.addEventListener('click', () => useHangarSet(profile, +b.dataset.setUse)));
  box.querySelectorAll('[data-set-save]').forEach(b => b.addEventListener('click', () => saveHangarSet(profile, +b.dataset.setSave)));
}

async function saveHangarSet(profile, i) {
  const sets = [0, 1, 2].map(k => (Array.isArray(profile.loadouts) && profile.loadouts[k]) || null);
  if (sets[i] && !await arcadeConfirm(`Sovrascrivere il SET ${i + 1} con l'equipaggiamento attuale?`, 'SALVA')) return;
  sets[i] = { skin: profile.equipped_skin || 'default', abilities: getLoadout() };
  const res = await apiFetch('/game/loadouts', { method: 'POST', body: JSON.stringify({ sets }) });
  if (!res.success) { arcadeAlert(res.error || 'Salvataggio non riuscito'); return; }
  profile.loadouts = res.data.loadouts;
  renderHangarSets(profile);
}

async function useHangarSet(profile, i) {
  const set = profile.loadouts && profile.loadouts[i];
  if (!set) return;
  const owned = new Set((profile.abilities || []).map(a => a.ability_id));
  const missing = set.abilities.filter(id => id && !owned.has(id)).length;
  setLoadout(set.abilities.map(id => (id && owned.has(id) ? id : null)));
  const ownsSkin = set.skin === 'default' || (profile.skins || []).includes(set.skin);
  if (ownsSkin && set.skin !== (profile.equipped_skin || 'default')) {
    const res = await apiFetch('/game/equip-skin', { method: 'POST', body: JSON.stringify({ skinId: set.skin }) });
    if (res.success) {
      profile.equipped_skin = res.data.equipped_skin;
      if (_profileData) _profileData.equipped_skin = res.data.equipped_skin;
    }
  }
  try { Sounds.ui(); } catch (e) {}
  renderAbilityGrid(profile);
  if (missing || !ownsSkin) arcadeAlert('Alcuni pezzi di questo set non sono più tuoi: i loro slot restano liberi.');
}

function refreshAbilityGrid() {
  if (_profileData && document.getElementById('ability-grid')) renderAbilityGrid(_profileData);
}

// Slot selection
let _slotSelectAbilityId = null;

function openSlotSelect(abilityId) {
  _slotSelectAbilityId = abilityId;
  const loadout = getLoadout();
  document.querySelectorAll('#slot-select-overlay .slot-buttons .btn').forEach(btn => {
    const slot = parseInt(btn.dataset.slot);
    const heldId = loadout[slot];
    const heldName = heldId ? (ABILITIES[heldId]?.name || heldId) : null;
    btn.textContent = heldName
      ? `${SLOT_KEYS[slot]} · ${heldName.slice(0, 9).toUpperCase()}`
      : `SLOT ${SLOT_KEYS[slot]}`;
  });
  document.getElementById('slot-select-overlay').classList.remove('hidden');
}

function initSlotSelectHandlers() {
  document.querySelectorAll('#slot-select-overlay .slot-buttons .btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!_slotSelectAbilityId) return;
      const slot = parseInt(btn.dataset.slot);
      const loadout = getLoadout();
      // An ability occupies a single slot: moving it clears the old one
      const previous = loadout.indexOf(_slotSelectAbilityId);
      if (previous >= 0) loadout[previous] = null;
      loadout[slot] = _slotSelectAbilityId;
      setLoadout(loadout);
      _slotSelectAbilityId = null;
      document.getElementById('slot-select-overlay').classList.add('hidden');
      refreshAbilityGrid();
    });
  });
  document.getElementById('slot-cancel').addEventListener('click', () => {
    _slotSelectAbilityId = null;
    document.getElementById('slot-select-overlay').classList.add('hidden');
  });
}

function paintShopFionda() {
  const pic = document.getElementById('fionda-preview');
  if (pic && !pic.dataset.ready && typeof LunarArt !== 'undefined' && SpriteBook.loaded) {
    pic.innerHTML = `<img alt="" src="${LunarArt.sling().toDataURL()}">`; pic.dataset.ready = '1';
  }
  const art = document.getElementById('shop-fionda-art');
  if (!art || art.dataset.ready || typeof LunarArt === 'undefined') return;
  try {
    art.innerHTML = `<img class="sf-meteor" alt="" src="${LunarArt.meteor().toDataURL()}"><img class="sf-moon" alt="" src="${LunarArt.moon().toDataURL()}">`;
    art.dataset.ready = '1';
  } catch (e) {}
}

function showCrateShop() {
  paintGeodeCards();
  paintShopFionda();
  refreshWheelStatus();
  showScreen('crates');
  _activeCrateTab('abilities');
  loadCrateShop();
}

async function loadCrateShop() {
  const res = await apiFetch('/game/profile');
  if (res.success) {
    document.getElementById('crates-coins').textContent = formatNumber(res.data.coins || 0);
    document.getElementById('crates-gems').textContent = formatNumber(res.data.gems || 0);
    _profileData = res.data;
    updateCrateDisplay(_selectedCrate);
    updateSkinCrateDisplay(_selectedSkinCrate);
    refreshWheelStatus();
  }
  document.getElementById('crate-result').classList.add('hidden');
  document.getElementById('skin-crate-result').classList.add('hidden');
}

const CRATE_DEFS = {
  mystery: {
    icon: '[[geode]]', svg: 'crate-mystery', name: 'CASSA MYSTERY', cost: 10,
    count: 1,
    odds: [
      { cls: 'common',    label: 'COMUNE: 50%' },
      { cls: 'rare',      label: 'RARA: 30%' },
      { cls: 'epic',      label: 'EPICA: 20%' }
    ]
  },
  galactic: {
    icon: '[[planet]]', svg: 'crate-galactic', name: 'CASSA GALACTIC', cost: 50,
    count: 2,
    odds: [
      { cls: 'common',    label: 'COMUNE: 20%' },
      { cls: 'rare',      label: 'RARA: 40%' },
      { cls: 'epic',      label: 'EPICA: 40%' }
    ]
  },
  void: {
    icon: '[[ring]]', svg: 'crate-void', name: 'CASSA VOID', cost: 150,
    count: 3,
    odds: [
      { cls: 'rare',      label: 'RARA: 10%' },
      { cls: 'epic',      label: 'EPICA: 90%' }
    ]
  }
};

let _selectedCrate = 'mystery';
let _selectedSkinCrate = 'stellar';

function _activeCrateTab(tab) {
  document.querySelectorAll('.crate-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.crate-tab-content').forEach(c => c.classList.add('hidden'));
  const btn = document.querySelector(`.crate-tab[data-tab="${tab}"]`);
  const content = document.getElementById(`crate-tab-${tab}`);
  if (btn) btn.classList.add('active');
  if (content) content.classList.remove('hidden');
  document.getElementById('shop-fionda').classList.toggle('hidden', tab === 'exchange');
}

// ── Cambio valute: gems for coins, a token, a Fionda shot (lib/exchange.js) ──
let _exchangeOffers = null, _exchanging = false;

async function openExchange() {
  exchangeMessage('');
  if (!_exchangeOffers) {
    const res = await apiFetch('/game/exchange');
    if (!res.success) { exchangeMessage(res.error || 'Errore di rete', true); return; }
    _exchangeOffers = res.data.offers;
  }
  renderExchange();
}

function exchangeMessage(text, bad) {
  const el = document.getElementById('xch-msg');
  el.textContent = text;
  el.classList.toggle('is-bad', !!bad);
}

function renderExchange() {
  const gems = Number(_profileData?.gems || 0), coins = _exchangeOffers.filter(o => o.kind === 'coins');
  const pic = (name, k = 1) => { const [w, h, , src] = SPRITE_SHEETS[name]; return `<img alt="" src="${src}" width="${w * k}" height="${h * k}">`; };
  const sling = () => { const c = LunarArt.sling(), k = 82 / c.width; return `<img alt="" src="${c.toDataURL()}" width="82" height="${Math.round(c.height * k)}">`; };
  const row = (o, art, title, sub) => `<button class="xch-row${gems < o.gems ? ' is-poor' : ''}" type="button" data-offer="${o.id}">${art}<div><b>${title}</b><span>${sub}</span></div><em>${o.gems} [[gem]]</em></button>`;
  const other = { token: o => row(o, pic('token'), 'Gettone', 'conferma un livello di maestria'), spin: o => row(o, sling(), 'Lancio di Fionda', 'un tiro in più') };
  document.getElementById('xch-list').innerHTML =
    coins.map((o, i) => row(o, pic(`coin${Math.min(3, i + 1)}`), thousandsText(o.amount), 'monete')).join('')
    + '<h3>Altro</h3>' + _exchangeOffers.filter(o => other[o.kind]).map(o => other[o.kind](o)).join('');
}

const thousandsText = n => n.toLocaleString(I18N.locale, { useGrouping: 'always' });

async function buyExchange(id) {
  const offer = _exchangeOffers.find(o => o.id === id);
  if (!offer || _exchanging) return;
  _exchanging = true;
  const res = await apiFetch('/game/exchange', { method: 'POST', body: JSON.stringify({ offerId: id }) });
  _exchanging = false;
  if (!res.success) { exchangeMessage(res.error || 'Errore di rete', true); return; }
  const b = res.data.balance;
  if (_profileData) Object.assign(_profileData, b);
  document.getElementById('crates-coins').textContent = formatNumber(b.coins);
  document.getElementById('crates-gems').textContent = formatNumber(b.gems);
  const got = { coins: `${thousandsText(offer.amount)} monete`, token: '1 gettone', spin: '1 lancio di Fionda' }[offer.kind];
  exchangeMessage(`Hai ricevuto ${got}.`);
  renderExchange();
  refreshWheelStatus();
  if (typeof playTone === 'function') playTone(1180, 'square', 0.06, 0.08);
}

function initCrateHandlers() {
  document.getElementById('xch-list').addEventListener('click', e => {
    const row = e.target.closest('[data-offer]');
    if (row) buyExchange(row.dataset.offer);
  });
  document.getElementById('open-crate-btn').addEventListener('click', openCrate);

  document.querySelectorAll('.crate-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      _activeCrateTab(tab.dataset.tab);
      if (tab.dataset.tab === 'abilities') updateCrateDisplay(_selectedCrate);
      if (tab.dataset.tab === 'skins') updateSkinCrateDisplay(_selectedSkinCrate);
      if (tab.dataset.tab === 'exchange') openExchange();
    });
  });

  document.querySelectorAll('.crate-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.crate-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      _selectedCrate = card.dataset.crate;
      updateCrateDisplay(_selectedCrate);
    });
  });

  document.querySelectorAll('.skin-crate-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.skin-crate-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      _selectedSkinCrate = card.dataset.crate;
      updateSkinCrateDisplay(_selectedSkinCrate);
    });
  });

  document.getElementById('open-skin-crate-btn').addEventListener('click', openSkinCrate);
  updateCrateDisplay(_selectedCrate);
  updateSkinCrateDisplay(_selectedSkinCrate);

}


function updateCrateDisplay(type) {
  const def = CRATE_DEFS[type];
  const box = document.getElementById('crate-box');
  const freeCrates = type === 'mystery'
    ? Number(_profileData?.free_mystery_crates || 0)
    : type === 'void'
      ? Number(_profileData?.free_void_crates || 0)
      : 0;

  box.className = `crate-box type-${type}`;

  document.getElementById('selected-crate-icon').innerHTML = geodeImg(_selectedCrate);
  document.getElementById('selected-crate-name').textContent = def.name;
  document.getElementById('selected-crate-cost').textContent = freeCrates > 0 ? `GRATIS x${freeCrates} · ${def.cost} [[gem]]` : `${def.cost} [[gem]]`;
  document.getElementById('open-crate-btn').textContent = freeCrates > 0 ? 'APRI CASSA GRATIS' : 'APRI CASSA';

  const info = document.getElementById('crate-info');
  const freeLine = freeCrates > 0 ? `<div class="rarity-chance legendary">[[star]] CASSE GRATIS: ${freeCrates}</div>` : '';
  const countLine = def.count > 1 ? `<div class="rarity-chance epic">[[star]] ${def.count} ABILITÀ PER APERTURA</div>` : '';
  info.innerHTML = freeLine + countLine + def.odds.map(o => `<div class="rarity-chance ${o.cls}">${o.label}</div>`).join('');

  document.getElementById('crate-result').classList.add('hidden');
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function animateCrateOpening(rarity) {
  const box = document.getElementById('crate-box');
  const flash = document.getElementById('crate-flash-overlay');

  // Store base class so we can restore it
  const baseClass = `crate-box type-${_selectedCrate}`;

  // Phase 1: gentle shake + increasing glow (1.2s suspense)
  box.className = `${baseClass} phase-shake1`;
  await sleep(600);
  box.className = `${baseClass} phase-shake1 phase-glow`;
  await sleep(700);

  // Phase 2: intense shake (1.0s)
  box.className = `${baseClass} phase-shake2 phase-glow`;
  await sleep(1000);

  // Phase 3: burst + screen flash
  box.className = `${baseClass} phase-burst`;
  flash.className = `crate-flash-overlay flash-${rarity}`;
  await sleep(500);

  // Hide crate, reset
  box.style.opacity = '0';
  await sleep(200);
  box.className = baseClass;
  box.style.opacity = '';
}

async function openCrate() {
  const btn = document.getElementById('open-crate-btn');
  btn.textContent = 'APERTURA…';
  btn.disabled = true;

  // Fire API immediately so result is ready; animation runs after response arrives
  const resPromise = apiFetch('/game/open-crate', {
    method: 'POST',
    body: JSON.stringify({ crateType: _selectedCrate })
  });

  // Run suspense animation while request is in-flight (or wait for it to finish first)
  const res = await resPromise;

  if (!res.success) {
    btn.textContent = 'APRI CASSA';
    btn.disabled = false;
    arcadeAlert(res.error || 'Apertura della cassa non riuscita');
    return;
  }

  const { results, usedFreeCrate } = res.data;

  // Fauna Selenita: the crate is a geode, opened with two gestures
  const def = CRATE_DEFS[_selectedCrate] || {};
  await GeodeOpening.play({
    name: (def.name || 'CASSA'),
    accent: GEODE_ACCENTS[_selectedCrate] || '#b79ad0',
    results: results.map(r => {
      const { abilityId, rarity } = r;
      const ability = ABILITIES[abilityId];
      const notes = [abilityCopyMeta(r).toUpperCase()];
      if (usedFreeCrate) notes.push('CASSA GRATIS USATA');
      return { rarity, title: (ability ? ability.name : abilityId).toUpperCase(), note: notes.join(' · '), icon: GameAssets.drawAbilityIcon(abilityId, rarity) };
    })
  });

  btn.textContent = 'APRI CASSA';
  btn.disabled = false;

  // Update gem display (also hides the result)
  loadCrateShop();
}

function showLeaderboard() {
  showScreen('leaderboard');
  _lbType = 'scores';
  _lbFilter = 'all';
  document.querySelectorAll('.lb-tab').forEach(t => t.classList.remove('active'));
  document.querySelector('.lb-tab[data-type="scores"]').classList.add('active');
  document.querySelectorAll('.lb-filter').forEach(f => f.classList.remove('active'));
  const firstFilter = document.querySelector('.lb-filter[data-filter="all"]');
  if (firstFilter) firstFilter.classList.add('active');
  loadLeaderboard();
}

// CLASSIFICA: podium of the top 3 (their ships = the equipped aura), the
// rest as rows, and the player's own row pinned at the bottom with the gap to
// the next place. SCORE/WAVE come from /leaderboard (top 100); SFIDA is
// today's Sfida del giorno board (top 10 + my rank) from /game/daily.
const _lbShipCache = {};
function lbShip(skinId) {
  const id = skinId || 'default';
  if (!_lbShipCache[id]) {
    try { _lbShipCache[id] = ShipRenderer.previewURL(getSkinVisual(id), 144); } catch (e) { _lbShipCache[id] = ''; }
  }
  return _lbShipCache[id];
}

async function loadLeaderboard() {
  const podium = document.getElementById('lb-podium');
  const list = document.getElementById('lb-list');
  const meEl = document.getElementById('lb-me');
  const daily = _lbType === 'daily';
  document.getElementById('lb-filters-normal')?.classList.toggle('hidden', daily);
  podium.innerHTML = '';
  meEl.classList.add('hidden');
  list.innerHTML = '<li class="loading">CARICAMENTO…</li>';

  const nick = getNickname();
  let rows = [], me = null, note = '';
  if (daily) {
    const res = await apiFetch('/game/daily');
    if (!res.success) { list.innerHTML = '<li class="loading">ERRORE</li>'; return; }
    rows = (res.data.board || []).map(r => ({ nickname: r.nickname, value: r.score, sub: `WAVE ${r.wave}`, isMe: !!r.me }));
    const m = res.data.me;
    if (m && m.finished) me = { rank: m.rank, value: m.score, sub: `SU ${m.total}` };
    note = m && m.finished ? '' : 'NON HAI ANCORA GIOCATO LA SFIDA DI OGGI';
  } else {
    const endpoint = _lbType === 'scores' ? '/leaderboard/scores' : '/leaderboard/waves';
    const res = await apiFetch(`${endpoint}?filter=${_lbFilter}`);
    if (!res.success) { list.innerHTML = '<li class="loading">ERRORE</li>'; return; }
    rows = (res.data || []).map(r => ({
      nickname: r.nickname, badges: r.badges, skin: r.skin, style: r.style, isMe: r.nickname === nick,
      value: _lbType === 'scores' ? r.score : r.wave,
      sub: _lbType === 'scores' ? `WAVE ${r.wave}` : `${formatNumber(r.score)}`
    }));
    const i = rows.findIndex(r => r.isMe);
    if (i >= 0) me = { rank: i + 1, value: rows[i].value };
    else note = 'NON SEI ANCORA IN CLASSIFICA: GIOCA UNA PARTITA';
  }

  const fmt = v => (_lbType === 'waves' ? `WAVE ${v}` : formatNumber(v || 0));
  if (!rows.length) {
    list.innerHTML = `<li class="loading">${daily ? 'NESSUNO HA ANCORA FINITO LA SFIDA DI OGGI' : 'NESSUN DATO'}</li>`;
  } else {
    // podium: 2nd, 1st, 3rd
    const place = (r, n) => r ? `<div class="lb-pod lb-pod--${n}${r.isMe ? ' is-me' : ''}">
        <div class="lb-pod-ship">${daily ? `<span class="lb-pod-medal">[[medal]]</span>` : `<img alt="" src="${lbShip(r.skin)}">`}</div>
        <div class="lb-pod-name">${typeof PilotStyle !== 'undefined' ? PilotStyle.emblemHtml(r.style) : ''}<span data-no-i18n>${escapeHtml(r.nickname)}</span>${badgeHtml(r.badges)}</div>
        ${typeof PilotStyle !== 'undefined' ? PilotStyle.titleHtml(r.style) : ''}
        <div class="lb-pod-val">${fmt(r.value)}</div>
        <div class="lb-pod-step">${n}</div>
      </div>` : `<div class="lb-pod lb-pod--${n} is-void"><div class="lb-pod-step">${n}</div></div>`;
    podium.innerHTML = place(rows[1], 2) + place(rows[0], 1) + place(rows[2], 3);
    list.innerHTML = rows.slice(3, 50).map((r, i) => `<li class="lb-row${r.isMe ? ' is-me' : ''}">
        <span class="lb-rank">${i + 4}</span>
        <span class="lb-name">${typeof PilotStyle !== 'undefined' ? PilotStyle.emblemHtml(r.style) : ''}<span data-no-i18n>${escapeHtml(r.nickname)}</span>${badgeHtml(r.badges)}${typeof PilotStyle !== 'undefined' ? PilotStyle.titleHtml(r.style) : ''}</span>
        <span class="lb-sub">${r.sub}</span>
        <span class="lb-val">${fmt(r.value)}</span>
      </li>`).join('');
  }

  // my row, pinned at the bottom when it is below the first screenful
  if ((me && me.rank > 8) || (!me && note)) {
    let gap = '';
    if (me && !daily && me.rank > 1) {
      const ahead = rows[me.rank - 2];
      const diff = Math.max(1, (ahead.value || 0) - (me.value || 0) + 1);
      gap = _lbType === 'scores' ? `TI MANCANO ${formatNumber(diff)} PUNTI PER IL ${me.rank - 1}°` : `${diff} WAVE PER IL ${me.rank - 1}°`;
    } else if (me && me.rank === 1) gap = 'SEI IN TESTA!';
    meEl.innerHTML = me
      ? `<div class="lb-row is-me"><span class="lb-rank">${me.rank}</span><span class="lb-name">TU · ${escapeHtml(nick || '')}</span><span class="lb-sub">${me.sub || ''}</span><span class="lb-val">${fmt(me.value)}</span></div>${gap ? `<div class="lb-gap">${gap}</div>` : ''}`
      : `<div class="lb-gap">${note}</div>`;
    meEl.classList.remove('hidden');
  }
}


function initLeaderboardHandlers() {
  document.querySelectorAll('.lb-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.lb-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      _lbType = tab.dataset.type;
      loadLeaderboard();
    });
  });

  document.querySelectorAll('.lb-filter').forEach(filter => {
    filter.addEventListener('click', () => {
      document.querySelectorAll('.lb-filter').forEach(f => f.classList.remove('active'));
      filter.classList.add('active');
      _lbFilter = filter.dataset.filter;
      loadLeaderboard();
    });
  });
}

function initCollectionHandlers() {
  document.querySelectorAll('.hangar-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      if (tab.classList.contains('active')) return;
      if (tab.dataset.hangar === 'skins') showSkins(); else showCollection();
    });
  });
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      _collFilter = btn.dataset.rarity;
      if (_profileData) renderAbilityGrid(_profileData);
    });
  });
}

function initMenuHandlers() {
  // Home: GIOCA starts the endless run, Storia the campaign; Sfida and Raid
  // are on the leaderboard
  // (the mode-select overlay stays for anything that still opens it).
  document.getElementById('btn-play').addEventListener('click', () => {
    if (HomeView.turnTo('play')) return;              // from Storia the first press only opens its picture
    launchFromHome();                                 // the ship takes off (motion.js)
    document.getElementById('mode-btn-normal').click();
  });
  document.getElementById('btn-base-campaign')?.addEventListener('click', () => {
    if (!HomeView.turnTo('story')) document.getElementById('mode-btn-campaign').click();
  });
  document.getElementById('btn-base-daily')?.addEventListener('click', () => document.getElementById('mode-btn-daily').click());
  document.getElementById('shop-fionda-btn')?.addEventListener('click', openWheelOverlay);
  document.getElementById('btn-logout').addEventListener('click', async () => {
    // A guest has no password: leaving loses the account on this device
    if (isGuest() && !(await arcadeConfirm('Stai giocando come ospite: se esci perdi monete, abilità e record. Prima salva i progressi con un nickname e una password.', 'ESCI COMUNQUE', 'ANNULLA'))) return;
    document.getElementById('settings-overlay').classList.add('hidden');
    clearToken();
    setNickname('');
    setGuest(false);
    showLoginScreen();
  });

  // Icons at the top of the home (phones), and NOVITÀ in the settings
  document.getElementById('btn-topbar-profile').addEventListener('click', showProfile);
  document.getElementById('btn-topbar-settings').addEventListener('click', openSettings);
  document.getElementById('btn-topbar-news').addEventListener('click', () => { document.getElementById('settings-overlay').classList.add('hidden'); openPatchNotes(); });
  // Donation popup (menu and settings); the PayPal link inside is a plain anchor
  const donate = document.getElementById('donate-overlay');
  document.querySelectorAll('[data-donate]').forEach(b => b.addEventListener('click', () => {
    document.getElementById('settings-overlay').classList.add('hidden');
    donate.classList.remove('hidden');
  }));
  document.getElementById('donate-close').addEventListener('click', () => donate.classList.add('hidden'));

  document.getElementById('profile-back').addEventListener('click', showMainMenu);
  document.getElementById('collection-back').addEventListener('click', showMainMenu);
  document.getElementById('crates-back').addEventListener('click', showMainMenu);
  document.getElementById('lb-back').addEventListener('click', showMainMenu);
}

// ===== PATCH NOTES =====
// Bump this when the notes in index.html change: it re-arms the "unread" dot.
const PATCH_NOTES_VERSION = 'v4_3';

function patchNotesSeenKey() {
  return `gs_patchnotes_seen_${PATCH_NOTES_VERSION}`;
}

function refreshPatchNotesBadge() {
  const btn = document.getElementById('btn-topbar-news');
  if (btn) btn.classList.toggle('has-news', !localStorage.getItem(patchNotesSeenKey()));
}

function openPatchNotes() {
  document.getElementById('patchnotes-overlay').classList.remove('hidden');
  localStorage.setItem(patchNotesSeenKey(), '1');
  refreshPatchNotesBadge();
}

function initPatchNotesHandlers() {
  document.getElementById('patchnotes-close').addEventListener('click', () => {
    document.getElementById('patchnotes-overlay').classList.add('hidden');
  });
  refreshPatchNotesBadge();
}

// ===== MODE SELECT =====

function openModeSelect() {
  document.getElementById('mode-select-overlay').classList.remove('hidden');
}

function closeModeSelect() {
  document.getElementById('mode-select-overlay').classList.add('hidden');
}

function initModeSelectHandlers() {
  document.getElementById('mode-select-close').addEventListener('click', closeModeSelect);

  document.getElementById('mode-btn-normal').addEventListener('click', async () => {
    closeModeSelect();
    const res = await apiFetch('/game/profile');
    if (res.success && typeof OfflineUI !== 'undefined') OfflineUI.remember(res.data);
    const ownedAbilities  = res.success ? (res.data.abilities || []) : [];
    const equippedSkin    = res.success ? (res.data.equipped_skin || 'default') : 'default';
    const skinBoosts      = getEquippedSkinBoosts(equippedSkin);
    const skinColor       = SKINS[equippedSkin]?.color || null;
    const skinTrail       = getEquippedSkinTrail(equippedSkin);
    const skinStripes     = getEquippedSkinStripes(equippedSkin);
    const skinVisual      = getSkinVisual(equippedSkin);
    const bestScore       = res.success ? (res.data.max_score || 0) : 0;
    const partsHunt       = res.success && res.data.parts_hunt === true;
    // set by the challenge screen (social.js) just before it presses GIOCA
    await window.homeLaunch;
    const challenge = window.pendingRunChallenge || null;
    window.pendingRunChallenge = null;
    showScreen('game');
    startGame(buildLoadoutSlots(ownedAbilities), ownedAbilities, skinBoosts, skinColor, skinTrail, skinStripes, skinVisual, { bestScore, partsHunt, challenge });
  });

  document.getElementById('mode-btn-campaign').addEventListener('click', () => {
    closeModeSelect();
    window.openCampaign();
  });

  document.getElementById('mode-btn-daily').addEventListener('click', () => {
    closeModeSelect();
    window.openDaily();
  });
}

// ===== SETTINGS =====
// Categories are doors like the home's (owner, 1 Jan 2027): one open at a time, the
// basic options first. On a PC the closed ones are columns, on a phone slabs.
function openSettingsDoor(cat) {
  document.querySelectorAll('.opt-door').forEach(d => {
    const on = d.dataset.cat === cat;
    d.classList.toggle('is-open', on);
    d.querySelector('.opt-slab').setAttribute('aria-expanded', on);
    d.querySelector('.opt-page').inert = !on;
    if (on) d.querySelector('.opt-page').scrollTop = 0;
  });
}

function openSettings() {
  openSettingsDoor('general');
  document.getElementById('settings-overlay').classList.remove('hidden');
  // The pass left the menu (owner, 1 Jan 2027) and ends with the season: until
  // then it stays reachable from here, so nobody loses what they have earned
  document.getElementById('btn-pass').classList.toggle('hidden', !isWinterSeason());
  if (typeof AdminUI !== 'undefined') AdminUI.sync();
  // A guest has no password yet: no password buttons, SALVA I PROGRESSI instead
  if (!window.SANDBOX) {
    const guest = isGuest();
    ['btn-change-password', 'btn-logout-all'].forEach(id => { const b = document.getElementById(id); if (b) b.hidden = guest; });
    document.getElementById('btn-settings-guest-save')?.classList.toggle('hidden', !guest);
  }
  const vol = Math.round((window.audioVolume ?? 1) * 100);
  document.getElementById('settings-volume').value = vol;
  const valEl = document.getElementById('settings-volume-val');
  if (valEl) valEl.textContent = `${vol}%`;
  _updateMuteBtn();
  const gsSet = window.gameSettings || {};
  document.getElementById('settings-shake').checked = gsSet.shake !== false;
  document.getElementById('settings-lowfx').checked = !!gsSet.lowfx;
  document.getElementById('settings-hitbox').checked = !!gsSet.hitbox;
  document.getElementById('settings-fullscreen').checked = gsSet.fullscreen !== false;
  document.getElementById('settings-fullscreen-row').classList.toggle('hidden', !Fullscreen.supported());
}

function _updateMuteBtn() {
  document.getElementById('settings-audio').checked = !window.audioMuted;
  document.getElementById('settings-music').checked = !!window.musicOn;
}

function initSettingsHandlers() {
  const box = document.getElementById('settings-overlay');
  document.getElementById('settings-close').addEventListener('click', () => box.classList.add('hidden'));
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || box.classList.contains('hidden') || document.querySelector('dialog[open], .overlay:not(.hidden):not(#settings-overlay)')) return;
    box.classList.add('hidden');
  });
  box.querySelectorAll('.opt-slab').forEach(b => b.addEventListener('click', () => {
    if (b.parentNode.classList.contains('is-open')) return;
    if (typeof playTone === 'function') playTone(990, 'square', 0.04, 0.08);
    openSettingsDoor(b.parentNode.dataset.cat);
  }));

  for (const key of ['shake', 'lowfx', 'hitbox', 'fullscreen']) {
    document.getElementById(`settings-${key}`).addEventListener('change', e => {
      window.gameSettings[key] = e.target.checked;
      saveGameSettings();
    });
  }
  // Account deletion lives in settings; close the panel so the dialog is on top
  document.getElementById('btn-delete-account').addEventListener('click', () => {
    document.getElementById('settings-overlay').classList.add('hidden');
  });
  document.getElementById('btn-export-data').addEventListener('click', exportMyData);

  document.getElementById('settings-volume').addEventListener('input', e => {
    window.audioVolume = parseInt(e.target.value) / 100;
    localStorage.setItem('gs_audio_volume', window.audioVolume);
    const valEl = document.getElementById('settings-volume-val');
    if (valEl) valEl.textContent = `${e.target.value}%`;
    if (window.audioVolume > 0 && window.audioMuted) {
      window.audioMuted = false;
      localStorage.setItem('gs_audio_muted', 'false');
      _updateMuteBtn();
    }
    if (window.syncBackgroundMusic) window.syncBackgroundMusic();
  });

  document.getElementById('settings-music').addEventListener('change', e => {
    window.musicOn = e.target.checked;
    localStorage.setItem('gs_music', window.musicOn ? 'on' : 'off');
    _updateMuteBtn();
    if (window.syncBackgroundMusic) window.syncBackgroundMusic();
  });

  document.getElementById('settings-audio').addEventListener('change', e => {
    window.audioMuted = !e.target.checked;
    localStorage.setItem('gs_audio_muted', window.audioMuted);
    _updateMuteBtn();
    if (window.syncBackgroundMusic) window.syncBackgroundMusic();
  });
}

// GDPR access/portability: download everything stored about the account as JSON
async function exportMyData() {
  const btn = document.getElementById('btn-export-data');
  const status = document.getElementById('export-data-status');
  btn.disabled = true;
  status.textContent = 'Preparazione del file…';
  const res = await apiFetch('/auth/account/export');
  btn.disabled = false;
  if (!res.success) {
    status.textContent = res.error || 'Download non riuscito. Riprova più tardi.';
    return;
  }
  const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lunabit-dati-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = 'File scaricato.';
}

// Animated starfield for menu screens
function initStarField(containerId) {
  const container = document.getElementById(containerId);
  if (!container || container.children.length > 0) return;

  for (let i = 0; i < 80; i++) {
    const star = document.createElement('div');
    star.className = 'star-particle';
    const size = 1 + Math.random() * 2.5;
    star.style.cssText = `
      left: ${Math.random() * 100}%;
      top: ${-Math.random() * 100}%;
      width: ${size}px;
      height: ${size}px;
      animation-duration: ${3 + Math.random() * 8}s;
      animation-delay: ${-Math.random() * 10}s;
      opacity: ${0.3 + Math.random() * 0.7};
    `;
    container.appendChild(star);
  }
}

window.showMainMenu = showMainMenu;

// Everything that greets a player right after they reach the menu. The two
// overlays must not stack: a brand-new pilot does the tutorial first (tutorial.js)
// and meets the season when it is over.
async function runWelcomeFlow() {
  await maybeShowTermsNotice();
  await Tutorial.maybeRun();
  const introShown = window.maybeShowSeasonIntro ? await window.maybeShowSeasonIntro() : false;
  // A waiting gift pops when the intro is closed (or right away without it)
  if (!introShown && window.maybeShowNewYearGift) await window.maybeShowNewYearGift();
}

function getWheelAvailability(profile = _profileData) {
  const availability = profile?.wheel_available;
  if (availability && typeof availability.canSpin === 'boolean') {
    const nextSpinAt = availability.nextSpinAt ? new Date(availability.nextSpinAt) : null;
    const remainingMs = nextSpinAt ? Math.max(0, nextSpinAt.getTime() - Date.now()) : 0;
    return { canSpin: remainingMs <= 0 || availability.canSpin, nextSpinAt: availability.nextSpinAt, remainingMs };
  }

  if (!profile?.last_wheel_spin_at) return { canSpin: true, nextSpinAt: null, remainingMs: 0 };

  const nextSpinAt = new Date(new Date(profile.last_wheel_spin_at).getTime() + WHEEL_COOLDOWN_MS);
  const remainingMs = Math.max(0, nextSpinAt.getTime() - Date.now());
  return { canSpin: remainingMs <= 0, nextSpinAt: nextSpinAt.toISOString(), remainingMs };
}

function formatWheelCountdown(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / MS_PER_SECOND));
  const hours = Math.floor(totalSeconds / (SECONDS_PER_MINUTE * MINUTES_PER_HOUR));
  const minutes = Math.floor((totalSeconds % (SECONDS_PER_MINUTE * MINUTES_PER_HOUR)) / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  if (hours > 0) return `${hours}H ${String(minutes).padStart(2, '0')}M`;
  return `${minutes}M ${String(seconds).padStart(2, '0')}S`;
}

function getWheelStatusLabel(availability) {
  if (!availability || availability.canSpin) return 'PRONTA';
  return formatWheelCountdown(availability.remainingMs || 0);
}

function refreshWheelStatus() {
  const availability = getWheelAvailability();
  const status = document.getElementById('wheel-status');
  const spinBtn = document.getElementById('wheel-spin-btn');

  // Extra spins (pass, advent calendar) are used only while the free one recharges.
  const bonus = Number(_profileData?.bonus_wheel_spins || 0);
  const extra = !availability.canSpin && bonus > 0;
  const extraLabel = bonus ? ` · +${bonus} EXTRA` : '';

  // Shop card and the SHOP dot of the bottom bar
  const shopStatus = document.getElementById('shop-fionda-status');
  if (shopStatus) {
    shopStatus.textContent = availability.canSpin ? `LANCIO GRATIS PRONTO${extraLabel}`
      : extra ? `${bonus} ${bonus === 1 ? 'LANCIO EXTRA' : 'LANCI EXTRA'}` : `PROSSIMO LANCIO TRA ${formatWheelCountdown(availability.remainingMs)}`;
    shopStatus.classList.toggle('is-ready', availability.canSpin || extra);
  }
  document.getElementById('nav-dot-shop')?.classList.toggle('hidden', !(availability.canSpin || extra));

  if (status) {
    status.innerHTML = availability.canSpin
      ? `Lancio gratis pronto.${bonus ? `<br>Hai anche ${bonus} ${bonus === 1 ? 'lancio extra' : 'lanci extra'}.` : ''}`
      : extra
        ? `${bonus} ${bonus === 1 ? 'lancio extra disponibile' : 'lanci extra disponibili'}.<br>Lancio gratis tra ${formatWheelCountdown(availability.remainingMs)}`
        : `Prossimo lancio tra<br>${formatWheelCountdown(availability.remainingMs)}`;
  }

  if (spinBtn && !_wheelSpinning) {
    spinBtn.disabled = !availability.canSpin && !extra;
    spinBtn.textContent = availability.canSpin ? `LANCIA ORA${extraLabel}`
      : extra ? `LANCIO EXTRA (${bonus})` : `ATTENDI ${formatWheelCountdown(availability.remainingMs)}`;
  }
}

function renderWheelSegments() {
  const wheel = document.getElementById('fortune-wheel');
  if (!wheel || wheel.dataset.ready === '1') return;

  wheel.innerHTML = '';
  WHEEL_SEGMENTS.forEach((segment, index) => {
    const label = document.createElement('div');
    label.className = `wheel-segment-label ${segment.cssClass || ''}`.trim();
    label.innerHTML = segment.label;
    const angle = index * 45 + 22.5;
    label.style.transform = `rotate(${angle}deg) translateY(-106px) rotate(${-angle}deg)`;
    wheel.appendChild(label);
  });

  wheel.dataset.ready = '1';
}

async function refreshWheelProfile() {
  const res = await apiFetch('/game/profile');
  if (res.success) {
    _profileData = res.data;
    refreshWheelStatus();
  }
  return res;
}

function openWheelOverlay() {
  renderWheelSegments();
  document.getElementById('wheel-result').classList.add('hidden');
  document.getElementById('wheel-overlay').classList.remove('hidden');
  refreshWheelProfile();
}

function closeWheelOverlay() {
  if (_wheelSpinning) return;
  document.getElementById('wheel-overlay').classList.add('hidden');
}

// What one copy of an ability did (crates, Fionda, rewards)
function abilityCopyMeta(r) {
  if (r.maxedOut) return `Già a 5 stelle: convertita in ${r.gemsCompensation === 1 ? '1 gemma' : `${formatNumber(r.gemsCompensation || 0)} gemme`}`;
  if (!r.alreadyOwned) return 'Nuova abilità sbloccata!';
  if (r.starUp) return `Sale a ${r.stars} stelle!`;
  return `Frammento stella ${r.fragments || 0}/${r.stars}`;
}

function renderWheelRewardResult(reward) {
  const resultEl = document.getElementById('wheel-result');
  let meta = '';

  if (reward.kind === 'ability') {
    meta = reward.maxedOut ? '' : abilityCopyMeta(reward);      // the description already says it
  } else if (reward.kind === 'crate') {
    meta = `Cassa ${reward.crateType.toUpperCase()} gratis aggiunta all'inventario`;
  } else if (reward.amount) {
    meta = `+${formatNumber(reward.amount)} aggiunte al tuo account`;
  }

  resultEl.innerHTML = `
    <div class="wheel-result-title">${reward.title}</div>
    <div class="wheel-result-body">${reward.description}</div>
    <div class="wheel-result-meta">${meta}</div>
  `;
  resultEl.classList.remove('hidden');
}

// What the Fionda scene shows over the crater
function wheelPrize(reward, seg) {
  if (reward.kind === 'ability' && ABILITIES[reward.abilityId]) {
    return { title: ABILITIES[reward.abilityId].name, body: `Abilità ${rarityLabel(reward.rarity).toLowerCase()}`, meta: abilityCopyMeta(reward), color: seg.color, art: GameAssets.drawAbilityIcon(reward.abilityId, reward.rarity) };
  }
  if (reward.kind === 'crate') {
    return { title: `Cassa ${reward.crateType === 'void' ? 'Void' : 'Mystery'}`, body: 'Gratis, ti aspetta nello Shop', color: seg.color, art: LunarArt.geode(GEODE_ACCENTS[reward.crateType]) };
  }
  if (reward.amount) return { title: `${formatNumber(reward.amount)} ${reward.kind === 'coins' ? 'monete' : 'gemme'}`, body: 'Aggiunte al tuo conto', color: seg.color };
  return { title: LunarStage.sentence(stripIcons(reward.title || '')), body: stripIcons(reward.description || ''), color: seg.color };
}

async function spinWheel() {
  if (_wheelSpinning) return;

  const spinBtn = document.getElementById('wheel-spin-btn');
  const wheel = document.getElementById('fortune-wheel');
  const resultEl = document.getElementById('wheel-result');
  resultEl.classList.add('hidden');

  _wheelSpinning = true;
  spinBtn.disabled = true;
  spinBtn.textContent = 'LANCIO…';

  const res = await apiFetch('/game/spin-wheel', { method: 'POST', body: '{}' });
  if (!res.success) {
    _wheelSpinning = false;
    await refreshWheelProfile();
    arcadeAlert(res.error || 'Lancio della fionda non riuscito');
    return;
  }

  // Fionda lunare: the server already picked the crater; the scene stages it
  const segmentIndex = Math.max(0, WHEEL_SEGMENTS.findIndex(segment => segment.id === res.data.segmentId));
  const reward = res.data.reward;
  const seg = WHEEL_SEGMENTS[segmentIndex];
  document.getElementById('wheel-overlay').classList.add('hidden');
  await SlingshotLaunch.play({
    craters: WHEEL_SEGMENTS.map(sg => ({ label: sg.short, color: sg.color, icon: sg.icon })),
    landOn: segmentIndex,
    result: wheelPrize(reward, seg)
  });
  document.getElementById('wheel-overlay').classList.remove('hidden');
  renderWheelRewardResult(reward);

  _wheelSpinning = false;
  await refreshWheelProfile();
  if (document.getElementById('screen-crates').classList.contains('active')) {
    updateCrateDisplay(_selectedCrate);
    updateSkinCrateDisplay(_selectedSkinCrate);
  }
}

function initWheelHandlers() {
  renderWheelSegments();
  refreshWheelStatus();

  if (!_wheelCountdownTimer) {
    _wheelCountdownTimer = setInterval(refreshWheelStatus, 1000);
  }

  document.getElementById('wheel-spin-btn').addEventListener('click', spinWheel);
  document.getElementById('wheel-close').addEventListener('click', closeWheelOverlay);
  document.getElementById('wheel-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('wheel-overlay')) closeWheelOverlay();
  });
}

// ===== ABILITY INFO POPUP =====

let _infoAbilityId = null;

function openAbilityInfo(ability, owned) {
  _infoAbilityId = ability.id;
  // (callers pass the owned entry from the profile, or a bare level)
  const info = owned && typeof owned === 'object' ? owned : null;
  const ownedLevel = info ? info.level : owned;
  const box = document.getElementById('ability-info-box');
  if (box) {
    box.className = `ability-info-box ${ability.rarity}`;
  }

  document.getElementById('ability-info-rarity').textContent = rarityLabel(ability.rarity);
  document.getElementById('ability-info-rarity').className = `ability-info-rarity ${ability.rarity}`;
  document.getElementById('ability-info-name').textContent = ability.name;
  const cdLevel = Math.max(1, ownedLevel || 1);
  const cdText = ` · Ricarica ${(getAbilityCooldown(ability.id, cdLevel) / 1000).toFixed(1)}s`;
  document.getElementById('ability-info-desc').textContent = ability.description + cdText;

  const levelEl = document.getElementById('ability-info-level');
  if (ability.season_exclusive && !ownedLevel) {
    levelEl.textContent = `${ability.season_tag || 'SEASON PASS'} — Esclusiva: ${ability.unlock_hint || 'riscatta dal PASS'}`;
    levelEl.style.color = '#ffc24d';
  } else {
    levelEl.textContent = ownedLevel ? `LIVELLO ${ownedLevel} / 10` : (ability.unlock ? `[[lock]] ${ability.unlock.toUpperCase()}` : '[[lock]] BLOCCATA — APRI CASSE PER SBLOCCARE');
    levelEl.style.color = ownedLevel ? 'var(--yellow)' : '#7d93b5';
    if (info) {
      const nextStar = info.stars >= 5 ? 'STELLE AL MAX: i doppioni diventano gemme'
        : `Prossima stella: ancora ${info.copies_next} ${info.copies_next === 1 ? 'copia' : 'copie'} (casse, Fionda, pass)`;
      const nextMastery = info.mastery >= 5 ? 'MAESTRIA AL MAX'
        : info.mastery_xp >= info.mastery_need ? `Maestria ${info.mastery + 1} pronta: confermala con [[coin]] ${formatNumber(info.mastery_cost)}`
        : `Maestria ${info.mastery + 1}: usala ancora ${info.mastery_need - info.mastery_xp} volte nelle partite di GIOCA`;
      levelEl.innerHTML = `${starsHtml(info.stars)} ${masteryHtml(info)}
        <span class="ai-level-main">LIVELLO ${info.level} / 10</span>
        <span class="ai-level-hint">${nextStar}</span><span class="ai-level-hint">${nextMastery}</span>`;
    }
  }

  const iconWrap = document.getElementById('ability-info-icon-wrap');
  iconWrap.innerHTML = '';
  iconWrap.appendChild(GameAssets.abilityIconImg(ability.id, ability.rarity, 56));

  // Only an owned ability can be carried into a run
  const equipBtn = document.getElementById('ability-info-equip');
  if (equipBtn) {
    if (ownedLevel) {
      const assigned = getLoadout().indexOf(ability.id);
      equipBtn.textContent = assigned >= 0 ? `RIMUOVI DA ${SLOT_KEYS[assigned]}` : 'EQUIPAGGIA';
      equipBtn.className = assigned >= 0 ? 'btn btn-ghost' : 'btn btn-cyan';
      equipBtn.classList.remove('hidden');
    } else {
      equipBtn.classList.add('hidden');
    }
  }

  document.getElementById('ability-info-overlay').classList.remove('hidden');
}

function initAbilityInfoHandlers() {
  const equipBtn = document.getElementById('ability-info-equip');
  if (equipBtn) {
    equipBtn.addEventListener('click', () => {
      if (!_infoAbilityId) return;
      const loadout = getLoadout();
      const assigned = loadout.indexOf(_infoAbilityId);
      document.getElementById('ability-info-overlay').classList.add('hidden');
      if (assigned >= 0) {
        loadout[assigned] = null;
        setLoadout(loadout);
        refreshAbilityGrid();
      } else {
        openSlotSelect(_infoAbilityId);
      }
    });
  }

  document.getElementById('ability-info-close').addEventListener('click', () => {
    document.getElementById('ability-info-overlay').classList.add('hidden');
  });
  document.getElementById('ability-info-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('ability-info-overlay')) {
      document.getElementById('ability-info-overlay').classList.add('hidden');
    }
  });
}

// ===== SKINS =====

function showSkins() {
  showScreen('skins');
  loadSkins();
}

function _activeSkinTab(tab) {
  document.querySelectorAll('.skin-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.skin-tab-content').forEach(c => c.classList.add('hidden'));
  const btn = document.querySelector(`.skin-tab[data-tab="${tab}"]`);
  const content = document.getElementById(`skin-tab-${tab}`);
  if (btn) btn.classList.add('active');
  if (content) content.classList.remove('hidden');
}

async function loadSkins() {
  const res = await apiFetch('/game/profile');
  if (res.success) {
    _profileData = res.data;
    document.getElementById('skins-coins').textContent = formatNumber(res.data.coins || 0);
    document.getElementById('skins-gems').textContent  = formatNumber(res.data.gems  || 0);
  }
  renderSkinGrid();
}

const _skinPreviewCache = {};
function _skinPreview(skinId) {
  if (!_skinPreviewCache[skinId]) _skinPreviewCache[skinId] = ShipRenderer.previewURL(getSkinVisual(skinId), 144);
  return _skinPreviewCache[skinId];
}

function renderSkinGrid() {
  const grid = document.getElementById('skin-grid');
  if (!grid) return;
  const owned     = new Set(_profileData?.skins || []);
  const equipped  = _profileData?.equipped_skin || 'default';

  let all = Object.values(SKINS);

  // Campaign filter
  if (_skinFilter === 'campaign') {
    all = all.filter(s => s.campaign_exclusive);
  }

  grid.innerHTML = '';

  // Default skin card (only show in 'all' filter)
  if (_skinFilter === 'all') {
    const defCard = document.createElement('div');
    defCard.className = `skin-card common ${equipped === 'default' ? 'equipped' : ''}`;
    defCard.innerHTML = `
      <div class="skin-rarity-tag">BASE</div>
      <div class="skin-emoji"><img class="skin-ship-preview" alt="" src="${_skinPreview('default')}"></div>
      <div class="skin-name">NESSUNA AURA</div>
      <div class="skin-desc" style="color:#8a847a">Nessun bonus</div>
      ${equipped === 'default'
        ? '<div class="skin-equipped-label">[[check]] EQUIPAGGIATA</div>'
        : '<button class="skin-equip-btn" data-skin="default">EQUIPAGGIA</button>'}
    `;
    if (equipped !== 'default') {
      defCard.querySelector('.skin-equip-btn').addEventListener('click', e => {
        e.stopPropagation(); equipSkin('default');
      });
    }
    grid.appendChild(defCard);
  }

  for (const skin of all) {
    const isOwned    = owned.has(skin.id);
    const isEquipped = equipped === skin.id;
    const card = document.createElement('div');
    card.className = `skin-card ${skin.rarity} ${isOwned ? '' : 'locked'} ${isEquipped ? 'equipped' : ''}`;

    const boostLines = [];
    if (skin.boost.coins_mult > 1)      boostLines.push(`[[coin]] x${skin.boost.coins_mult.toFixed(2)}`);
    if (skin.boost.gems_mult  > 1)      boostLines.push(`[[gem]] x${skin.boost.gems_mult.toFixed(2)}`);
    if (skin.boost.score_mult > 1)      boostLines.push(`[[star]] x${skin.boost.score_mult.toFixed(2)}`);
    if (skin.boost.extra_lives > 0)     boostLines.push(`[[heart]] +${skin.boost.extra_lives} ${skin.boost.extra_lives === 1 ? 'life' : 'lives'}`);
    if (skin.boost.starting_shield)     boostLines.push(`[[shield]] Start shielded`);

    let lockLabel = '<div class="skin-locked-label">[[lock]] BLOCCATA</div>';
    if (skin.campaign_exclusive) {
      const obj = skin.unlock_objective || 'Campagna';
      lockLabel = `<div class="skin-locked-label br-lock-label-card" title="${obj}">[[lock]] <span class="br-lock-obj">${obj}</span></div>`;
    } else if (skin.unlock_label) {
      lockLabel = `<div class="skin-locked-label">${skin.unlock_label}</div>`;
    } else if (skin.season_exclusive) {
      lockLabel = '<div class="skin-locked-label">[[star]] SOLO DAL PASS</div>';
    } else if (skin.streak_exclusive) {
      lockLabel = '<div class="skin-locked-label">[[fire]] STREAK 30 GIORNI</div>';
    }

    // Flag skins get the CSS tricolore: the 🇮🇹 emoji has no glyph on Windows.
    // Real ship preview (hull, colours, engines, aura) instead of an emoji
    const skinIcon = (typeof ShipRenderer !== 'undefined' && getSkinVisual(skin.id))
      ? `<img class="skin-ship-preview" alt="" src="${_skinPreview(skin.id)}">`
      : (skin.stripes ? '<span class="it-flag"></span>' : skin.emoji);

    card.innerHTML = `
      <div class="skin-rarity-tag">${rarityLabel(skin.rarity)}</div>
      <div class="skin-emoji">${skinIcon}</div>
      <div class="skin-name">${skin.name}</div>
      ${isOwned ? starsHtml(skinStarsOf(skin.id)) : ''}
      <div class="skin-desc">${skin.description}</div>
      <div class="skin-boosts">${boostLines.join(' · ')}</div>
      ${skin.season_exclusive ? `<div class="skin-season-tag">${skin.season_tag || 'SEASON PASS'}</div>` : ''}
      ${skin.streak_exclusive ? `<div class="skin-season-tag" style="color:#ffc24d;border-color:#ffc24d">${skin.streak_tag ? '[[snow]] STREAK INVERNALE' : '[[fire]] ESCLUSIVA STREAK'}</div>` : ''}
      ${skin.campaign_exclusive ? '<div class="skin-season-tag skin-br-tag">[[diamond]] CAMPAGNA</div>' : ''}
      ${isOwned
        ? isEquipped
          ? '<div class="skin-equipped-label">[[check]] EQUIPAGGIATA</div>'
          : `<button class="skin-equip-btn" data-skin="${skin.id}">EQUIPAGGIA</button>`
        : lockLabel}
    `;

    if (isOwned && !isEquipped) {
      card.querySelector('.skin-equip-btn').addEventListener('click', e => {
        e.stopPropagation(); equipSkin(skin.id);
      });
    }
    grid.appendChild(card);
  }
}

function initSkinFilterHandlers() {
  document.querySelectorAll('.skin-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.skin-filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      _skinFilter = btn.dataset.filter;
      renderSkinGrid();
    });
  });
}

async function equipSkin(skinId) {
  const res = await apiFetch('/game/equip-skin', {
    method: 'POST',
    body: JSON.stringify({ skinId })
  });
  if (res.success) {
    if (_profileData) _profileData.equipped_skin = res.data.equipped_skin;
    renderSkinGrid();
    updateCurrency();
  } else {
    arcadeAlert(res.error || "Impossibile equipaggiare l'aura");
  }
}

function updateSkinCrateDisplay(type) {
  const def = SKIN_CRATE_DEFS[type];
  if (!def) return;

  const box = document.getElementById('skin-crate-box');
  if (box) box.className = `skin-crate-box type-${type}`;

  const iconEl  = document.getElementById('skin-crate-box-icon');
  const labelEl = document.getElementById('skin-crate-box-label');
  const costEl  = document.getElementById('skin-crate-box-cost');

  if (iconEl)  iconEl.innerHTML = geodeImg(_selectedSkinCrate);
  if (labelEl) labelEl.textContent = def.name;

  const freeCrates = Number(_profileData?.free_skin_crates || 0);
  if (costEl) {
    costEl.textContent = freeCrates > 0
      ? `GRATIS x${freeCrates} · ${def.costCoins}[[coin]] + ${def.costGems}[[gem]]`
      : `${def.costCoins}[[coin]] + ${def.costGems}[[gem]]`;
  }

  const openBtn = document.getElementById('open-skin-crate-btn');
  if (openBtn) openBtn.textContent = freeCrates > 0 ? 'APRI AURA GRATUITA' : 'APRI CASSA AURA';

  const info = document.getElementById('skin-crate-info');
  if (info) {
    const freeLine = freeCrates > 0 ? `<div class="rarity-chance legendary">[[star]] CASSE AURA GRATIS: ${freeCrates}</div>` : '';
    info.innerHTML = freeLine + def.odds.map(o => `<div class="rarity-chance ${o.cls}">${o.label}</div>`).join('');
  }

  const resultEl = document.getElementById('skin-crate-result');
  if (resultEl) resultEl.classList.add('hidden');
}

async function openSkinCrate() {
  const btn = document.getElementById('open-skin-crate-btn');
  btn.textContent = 'APERTURA…';
  btn.disabled = true;

  const res = await apiFetch('/game/open-skin-crate', {
    method: 'POST',
    body: JSON.stringify({ crateType: _selectedSkinCrate })
  });

  if (!res.success) {
    btn.textContent = 'APRI CASSA AURA';
    btn.disabled = false;
    arcadeAlert(res.error || 'Apertura della cassa aura non riuscita');
    return;
  }

  const { skinId, rarity, skinName, alreadyOwned, coinsCompensation, usedFreeCrate, stars, fragments, starUp } = res.data;

  let icon = null;
  if (typeof ShipRenderer !== 'undefined' && getSkinVisual(skinId)) {
    icon = new Image();
    icon.src = _skinPreview(skinId);
    try { await icon.decode(); } catch (e) { icon = null; }
  }
  const notes = [!alreadyOwned ? 'NUOVA AURA SBLOCCATA!'
    : coinsCompensation ? `GIA A 5 STELLE: +${formatNumber(coinsCompensation)} MONETE`
    : starUp ? `SALE A ${stars} STELLE!` : `FRAMMENTO STELLA ${fragments || 0}/${stars}`];
  if (usedFreeCrate) notes.push('CASSA GRATIS USATA');
  await GeodeOpening.play({
    name: (SKIN_CRATE_DEFS?.[_selectedSkinCrate]?.name || 'CASSA AURA'),
    accent: GEODE_ACCENTS[_selectedSkinCrate] || '#ffc24d',
    results: [{ rarity, title: String(skinName || skinId).toUpperCase(), note: notes.join(' · '), icon }]
  });

  btn.textContent = 'APRI CASSA AURA';
  btn.disabled = false;
  loadCrateShop();
}

function initSkinHandlers() {
  document.getElementById('skins-back').addEventListener('click', showMainMenu);
}

// ===== DAILY STREAK SYSTEM =====

let _streakData = null;

function initStreakHandlers() {
  document.getElementById('streak-claim-btn').addEventListener('click', claimStreak);
}

// The streak is a page of the PASS section
function showStreak() {
  showScreen('streak');
  document.getElementById('streak-result').classList.add('hidden');
  refreshStreakUI();
  updateCurrency().then(refreshStreakUI);
}

function refreshStreakUI() {
  if (!_profileData || !_profileData.streak) return;
  const streak = _profileData.streak;
  _streakData = streak;
  if (streak.mode === 'season14') refreshSeasonStreakUI(streak);
  else refreshClassicStreakUI(streak);
  setStreakClaimButton(streak.canClaim);
}

function setStreakClaimButton(canClaim) {
  const claimBtn = document.getElementById('streak-claim-btn');
  if (canClaim) {
    claimBtn.textContent = 'RISCUOTI';
    claimBtn.disabled = false;
    claimBtn.classList.remove('btn-ghost');
    claimBtn.classList.add('btn-primary');
  } else {
    claimBtn.textContent = '[[check]] GIÀ RISCOSSO OGGI';
    claimBtn.disabled = true;
    claimBtn.classList.remove('btn-primary');
    claimBtn.classList.add('btn-ghost');
  }
}

const STREAK_REWARD_ICONS = { coins: '[[coin]]', gems: '[[gem]]', crate: '[[geode]]', spins: '[[meteor]]', tokens: '[[up]]', ability: '[[bolt]]', skin: '[[aura]]', badge: '[[medal]]' };

// WELCOME 2027: 14 days in a row with one spare life per cycle.
function refreshSeasonStreakUI(streak) {
  const box = document.querySelector('.streak-box');
  box.classList.add('is-winter');
  box.querySelector('h3').textContent = 'STREAK INVERNALE';
  const current = streak.current || 0;
  document.getElementById('streak-day-num').textContent = current;
  document.getElementById('streak-progress-bar').style.width = `${(current / streak.days) * 100}%`;
  const life = streak.willUseLife
    ? '[[heart]] OGGI USI LA VITA DI SCORTA'
    : streak.lifeAvailable ? '[[heart]] VITA DI SCORTA PRONTA' : '[[heartOff]] VITA DI SCORTA USATA';
  document.getElementById('streak-progress-label').textContent = `${current} / ${streak.days} · ${life}`;

  const nextDay = streak.canClaim ? streak.nextDay : null;
  document.getElementById('streak-rewards-grid').innerHTML = streak.allRewards.map(d => {
    const done = streak.canClaim ? d.day < nextDay && !streak.willReset : d.day <= current;
    const icons = d.rewards.map(r => STREAK_REWARD_ICONS[r.type] || '[[gift]]').join('');
    const main = d.rewards[0];
    const label = main.type === 'skin' ? 'AURA' : main.type === 'tokens' ? `x${main.amount}` : main.amount ? formatNumber(main.amount) : '';
    return `<div class="streak-reward-cell ${done ? 'claimed' : ''} ${d.day === nextDay ? 'next' : ''} ${d.day === streak.days ? 'final' : ''}"
      title="${stripIcons(d.rewards.map(r => r.description).join(" + "))}">
      <div class="streak-reward-day">G${d.day}</div>
      <div class="streak-reward-icon">${icons}</div>
      <div class="streak-reward-label">${label}</div>
    </div>`;
  }).join('');

  const next = document.getElementById('streak-next-reward');
  if (streak.canClaim) {
    const reset = streak.willReset ? 'Streak interrotta: si riparte dal giorno 1. ' : '';
    next.textContent = `${reset}Oggi (G${nextDay}): ${streak.nextRewards.map(r => r.description).join(' + ')}`;
  } else {
    next.textContent = `Torna domani per il giorno ${current >= streak.days ? 1 : current + 1}. Giorno 14: aura STELLA POLARE + badge OG 26.`;
  }
}

function refreshClassicStreakUI(streak) {
  const box = document.querySelector('.streak-box');
  box.classList.remove('is-winter');
  box.querySelector('h3').textContent = 'STREAK GIORNALIERA';
  const current = streak.current || 0;
  const dayInCycle = current === 0 ? 0 : (((current - 1) % 30) + 1);
  document.getElementById('streak-day-num').textContent = current;
  document.getElementById('streak-progress-bar').style.width = `${(dayInCycle / 30) * 100}%`;
  document.getElementById('streak-progress-label').textContent = `${dayInCycle} / 30`;

  // Build rewards grid (show milestone days)
  const grid = document.getElementById('streak-rewards-grid');
  const milestones = [1, 4, 7, 10, 14, 15, 20, 21, 24, 25, 27, 28, 30];
  grid.innerHTML = streak.allRewards
    .filter(r => milestones.includes(r.day))
    .map(r => {
      const claimed = current >= r.day;
      const isNext = r.day === streak.rewardDay;
      let icon = '[[coin]]';
      if (r.type === 'gems') icon = '[[gem]]';
      else if (r.type === 'ability') icon = '[[bolt]]';
      else if (r.type === 'skin') icon = '[[fire]]';
      let label = '';
      if (r.type === 'coins') label = `${r.amount}`;
      else if (r.type === 'gems') label = `${r.amount}`;
      else if (r.type === 'ability') label = rarityLabel(r.rarity);
      else if (r.type === 'skin') label = 'AURA';
      return `<div class="streak-reward-cell ${claimed ? 'claimed' : ''} ${isNext ? 'next' : ''}">
        <div class="streak-reward-day">G${r.day}</div>
        <div class="streak-reward-icon">${icon}</div>
        <div class="streak-reward-label">${label}</div>
      </div>`;
    }).join('');

  // Next reward preview
  const nextRewardEl = document.getElementById('streak-next-reward');
  const nr = streak.nextReward;
  let nrText = '';
  if (nr.type === 'coins') nrText = `Prossimo: [[coin]] +${nr.amount} coins`;
  else if (nr.type === 'gems') nrText = `Prossimo: [[gem]] +${nr.amount} gems`;
  else if (nr.type === 'ability') nrText = `Prossimo: [[bolt]] Abilità ${rarityLabel(nr.rarity)}`;
  else if (nr.type === 'skin') nrText = `Prossimo: [[fire]] AURA LEGGENDARIA ESCLUSIVA`;
  nextRewardEl.textContent = nrText;
}

async function claimStreak() {
  const btn = document.getElementById('streak-claim-btn');
  btn.textContent = '...';
  btn.disabled = true;

  const res = await apiFetch('/game/claim-streak', { method: 'POST' });

  if (!res.success) {
    btn.textContent = res.error || 'ERRORE';
    btn.disabled = true;
    return;
  }

  // Show result
  const resultEl = document.getElementById('streak-result');
  resultEl.classList.remove('hidden');
  const winter = res.data.mode === 'season14';
  const note = res.data.usedLife ? '<div class="streak-result-note">[[heart]] Vita di scorta usata per il giorno perso</div>'
    : res.data.reset ? '<div class="streak-result-note">Streak ripartita dal giorno 1</div>' : '';
  resultEl.innerHTML = `
    <div class="streak-result-content">
      <div class="streak-result-day">GIORNO ${res.data.streakDay} ${winter ? '[[snow]]' : '[[fire]]'}</div>
      <div class="streak-result-reward">${winter ? res.data.rewards.map(r => r.description).join('<br>') : res.data.description}</div>
      ${note}
    </div>
  `;

  btn.textContent = '[[check]] GIÀ RISCOSSO OGGI';
  btn.disabled = true;
  btn.classList.remove('btn-primary');
  btn.classList.add('btn-ghost');

  // Refresh profile data, then the grid (day reached, spare life)
  await updateCurrency();
  refreshStreakUI();
}

