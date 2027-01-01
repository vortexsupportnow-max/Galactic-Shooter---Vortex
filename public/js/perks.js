// ===== RUN PERKS =====
// After every boss the player picks 1 of 3 upgrades that last for the rest of
// the run. Perks stack up to `max`; the offer never contains a maxed perk.
// They change how a run plays rather than just adding numbers, so two runs
// rarely end up built the same way.

const PERKS = {
  hull:         { name: 'SCAFO RINFORZATO', icon: 'shield', color: '#00ff88', max: 4,
                  desc: '+25 HP massimi e cura completa',
                  apply(gs) { gs.player.maxHp += 25; gs.player.hp = gs.player.maxHp; } },
  damage:       { name: 'CANNONI POTENZIATI', icon: 'burst', color: '#ff6644', max: 5,
                  desc: '+12% danni dell\'arma',
                  apply(gs) { gs.player.perkDmg = (gs.player.perkDmg || 1) + 0.12; } },
  firerate:     { name: 'RAFFREDDAMENTO', icon: 'bolt', color: '#ffdd33', max: 4,
                  desc: '+8% cadenza di fuoco',
                  apply(gs) { gs.player.perkRate = (gs.player.perkRate || 1) + 0.08; } },
  magnet:       { name: 'MAGNETE', icon: 'magnet', color: '#66ccff', max: 3,
                  desc: 'Raggio di raccolta +60%',
                  apply(gs) { gs.magnetRange += 45; } },
  cooldown:     { name: 'CONDENSATORI', icon: 'clock', color: '#aa88ff', max: 3,
                  desc: 'Ricarica abilità -10%',
                  apply(gs) { gs.cooldownMult *= 0.9; for (const s of gs.abilitySlots) if (s) s.cooldown *= 0.9; } },
  od_gain:      { name: 'REATTORE OD', icon: 'fire', color: '#ffaa22', max: 3,
                  desc: 'Overdrive si carica il 25% più in fretta',
                  apply(gs) { gs.odGainMult += 0.25; } },
  chain_window: { name: 'CATENA LUNGA', icon: 'chain', color: '#ff9944', max: 3,
                  desc: 'La catena dura 0.5s in più',
                  apply(gs) { gs.chainWindow += 500; } },
  medal_keep:   { name: 'TESORIERE', icon: 'medal', color: '#ffd23a', max: 1,
                  desc: 'Perdere una medaglia costa 1 livello invece di 3',
                  apply(gs) { gs.medalMissPenalty = 1; } },
  extra_life:   { name: 'NAVE DI SCORTA', icon: 'ship', color: '#00ffff', max: 2,
                  desc: '+1 vita',
                  apply(gs) { gs.player.lives++; } },
  graze:        { name: 'PILOTA AUDACE', icon: 'spark', color: '#ffffff', max: 2,
                  desc: 'Area di graze +25% e punti graze x2',
                  apply(gs) { gs.player.grazeRadius *= 1.25; gs.grazeMult *= 2; } },
  core_drop:    { name: 'RECUPERO NUCLEI', icon: 'core', color: '#ff9a3a', max: 2,
                  desc: 'Nuclei P +50% più frequenti, +1 livello arma subito',
                  apply(gs) {
                    gs.coreChance *= 1.5;
                    if (gs.player.weaponLevel < WEAPON_MAX_LEVEL) { gs.player.weaponLevel++; gs.player.cores = 0; }
                    if (gs.player.weaponLevel >= WEAPON_MAX_LEVEL) gs.reachedWeaponMax = true;
                  } },
  shield_regen: { name: 'SCUDO REATTIVO', icon: 'shield', color: '#44ddff', max: 1,
                  desc: 'All\'inizio di ogni ondata ottieni 3s di scudo',
                  apply(gs) { gs.waveShield = true; } },

  // ── Two that belong together give a third (owner's choice, 1 Jan 2027) ──
  // Each upgrade above has exactly one partner; having both switches the third
  // on at once. max 0: never offered on a card.
  fan:          { of: ['damage', 'firerate'], name: 'VENTAGLIO', icon: 'burst', color: '#ffc24d', max: 0,
                  desc: 'Spari anche in diagonale',
                  apply(gs) { gs.player.sideFan = true; } },
  blast:        { of: ['chain_window', 'core_drop'], name: 'REAZIONE A CATENA', icon: 'fire', color: '#ffc24d', max: 0,
                  desc: 'Chi abbatti esplode e colpisce i vicini',
                  apply(gs) { gs.killBlast = true; } },
  shockwave:    { of: ['graze', 'od_gain'], name: 'ONDA D\'URTO', icon: 'spark', color: '#ffc24d', max: 0,
                  desc: 'Ogni 10 graze cancelli i colpi intorno a te',
                  apply(gs) { gs.grazeWave = true; } },
  live_medals:  { of: ['magnet', 'medal_keep'], name: 'MEDAGLIE VIVE', icon: 'medal', color: '#ffc24d', max: 0,
                  desc: 'Ogni medaglia presa lancia un missile',
                  apply(gs) { gs.medalMissiles = true; } },
  reactive:     { of: ['hull', 'shield_regen'], name: 'CORAZZA REATTIVA', icon: 'shield', color: '#ffc24d', max: 0,
                  desc: 'Se ti colpiscono esplodi e hai 2s di scudo',
                  apply(gs) { gs.reactiveHull = true; } },
  wingmen:      { of: ['extra_life', 'cooldown'], name: 'SQUADRIGLIA', icon: 'ship', color: '#ffc24d', max: 0,
                  desc: 'Due navette sparano al tuo fianco',
                  apply(gs) { gs.player.wingmen = true; } }
};

// The third upgrade a card leads to, and the partner it needs
function perkCombo(id) {
  const key = Object.keys(PERKS).find(k => PERKS[k].of && PERKS[k].of.includes(id));
  return key ? { id: key, partner: PERKS[key].of.find(x => x !== id) } : null;
}

// `pair`: if the pilot owns half of a pair, its other half is always on a card
function rollPerkOffer(taken, count = 3, pair = false) {
  const pool = Object.keys(PERKS).filter(id => (taken[id] || 0) < PERKS[id].max);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const offer = pool.slice(0, count);
  if (pair) {
    const half = pool.filter(id => { const c = perkCombo(id); return c && taken[c.partner] && !taken[c.id]; });
    if (half.length && !offer.some(id => half.includes(id))) offer[Math.floor(Math.random() * offer.length)] = half[0];
  }
  return offer;
}
