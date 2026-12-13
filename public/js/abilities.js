// ===== ABILITIES SYSTEM =====
//
// Abilities are no longer single-use: an equipped ability recharges on a
// cooldown (rarity sets the base, every level shaves 3% off). Picking up a
// power-up of an equipped ability recharges it instantly.
//
// Balance rules:
//  - No more "kill everything on screen" buttons. Damage abilities deal big but
//    finite damage, scaled by gs.powerScale so they track enemy HP every wave.
//  - Utility abilities each do one distinct thing (reflect vs absorb, etc.).
//  - Durations are tuned to roughly 25–35% of the cooldown.

function getAbilityRarity(abilityId) {
  const rarities = {
    common:    ['shield','speed_boost','triple_shot','frag_bomb','rapid_fire','heal','spread_shot','homing','missile_salvo','tractor_beam'],
    rare:      ['laser','magnetic_field','clone','time_slow','piercing','overcharge','drone','snowball','orbit_garland'],
    epic:      ['black_hole','emp','rain_of_fire','chain_lightning','vortex','midnight_fireworks'],
    legendary: ['god_mode','nuke','time_warp','phoenix','storm','stellar_toast']
  };
  for (const [rarity, ids] of Object.entries(rarities)) {
    if (ids.includes(abilityId)) return rarity;
  }
  return 'common';
}

function getAbilityCost(abilityId, currentLevel) {
  const multipliers = { common: 1, rare: 2, epic: 4, legendary: 8 };
  const rarity = getAbilityRarity(abilityId);
  return (currentLevel + 1) * 500 * (multipliers[rarity] || 1);
}

const ABILITY_BASE_COOLDOWN = { common: 14000, rare: 20000, epic: 28000, legendary: 45000 };

function getAbilityCooldown(abilityId, level = 1) {
  const def = ABILITIES[abilityId];
  const base = (def && def.cooldown) || ABILITY_BASE_COOLDOWN[getAbilityRarity(abilityId)] || 15000;
  return Math.round(base * (1 - 0.03 * (Math.max(1, level) - 1)));
}

// Damage scaled to the current wave (enemy HP grows 10%/wave)
function abilityDmg(gs, base) { return base * (gs.powerScale || 1); }

// Route ability damage through Enemy.hit when available (frozen bonus, flash)
function hurt(target, dmg) {
  if (!target) return;
  if (typeof target.hit === 'function') target.hit(dmg, 'ability');
  else target.hp -= dmg;
}

function clearEnemyBullets(gs, pointsEach = 0) {
  let n = 0;
  for (const b of gs.bullets) {
    if (b.owner === 'enemy' && !b.dead) {
      b.dead = true; n++;
      if (n % 2 === 0) gs.particles.emit(b.x, b.y, 2, '#ffffff', { speed: 1.5, decay: 0.06 });
    }
  }
  if (pointsEach && n) gs.score += n * pointsEach;
  return n;
}

function aliveEnemies(gs) {
  return gs.enemies.filter(e => e.hp > 0 && e.y > -20 && e.y < 720);
}

const ABILITIES = {
  // ===== COMMON =====
  shield: {
    id: 'shield', name: 'Shield', rarity: 'common', icon: 'shield',
    description: 'Invulnerabilità per 3s (+0.25s/livello)',
    maxLevel: 10,
    apply(gs, level) {
      gs.player.shielded = true;
      gs.player.shieldTimer = Math.max(gs.player.shieldTimer, (3 + level * 0.25) * 1000);
      Sounds.powerup();
    }
  },
  speed_boost: {
    id: 'speed_boost', name: 'Afterburner', rarity: 'common', icon: 'speed_boost',
    description: 'Velocità x1.6 e fuoco +30% per 4s (+0.3s/liv), con 0.6s di schivata invulnerabile',
    maxLevel: 10,
    apply(gs, level) {
      gs.player.speedBoost = true;
      gs.player.speedBoostTimer = (4 + level * 0.3) * 1000;
      gs.player.invulnTimer = Math.max(gs.player.invulnTimer, 600);
      gs.particles.emit(gs.player.x, gs.player.y + 20, 20, '#66ccff', { speed: 4, angle: Math.PI / 2, spread: 1 });
      Sounds.powerup();
    }
  },
  triple_shot: {
    id: 'triple_shot', name: 'Power Surge', rarity: 'common', icon: 'triple_shot',
    description: '+2 livelli all\'arma per 5s (+0.4s/livello)',
    maxLevel: 10,
    apply(gs, level) {
      gs.player.tripleShot = true;
      gs.player.tripleShotTimer = (5 + level * 0.4) * 1000;
      Sounds.powerup();
    }
  },
  frag_bomb: {
    id: 'frag_bomb', name: 'Frag Bomb', rarity: 'common', icon: 'frag_bomb',
    description: 'Esplosione attorno alla nave: 70 danni (+14/liv), raggio 110 (+8/liv)',
    maxLevel: 10,
    apply(gs, level) {
      const damage = abilityDmg(gs, 70 + level * 14);
      const radius = 110 + level * 8;
      const px = gs.player.x, py = gs.player.y;
      for (const e of gs.enemies) {
        if (Math.hypot(e.x - px, e.y - py) < radius) {
          hurt(e, damage);
          gs.particles.emit(e.x, e.y, 8, '#ff8800', { speed: 4 });
        }
      }
      if (gs.boss && Math.hypot(gs.boss.x - px, gs.boss.y - py) < radius + 30) hurt(gs.boss, damage);
      for (const b of gs.bullets) if (b.owner === 'enemy' && Math.hypot(b.x - px, b.y - py) < radius * 0.6) b.dead = true;
      if (gs.explosions) gs.explosions.push(new Explosion(px, py, radius / 40, '#ff8800'));
      gs.particles.emit(px, py, 40, '#ffaa33', { speed: 7, decay: 0.03 });
      Sounds.explosion(false);
    }
  },
  rapid_fire: {
    id: 'rapid_fire', name: 'Rapid Fire', rarity: 'common', icon: 'rapid_fire',
    description: 'Cadenza di fuoco doppia per 4s (+0.4s/livello)',
    maxLevel: 10,
    apply(gs, level) {
      gs.player.rapidFire = true;
      gs.player.rapidFireTimer = (4 + level * 0.4) * 1000;
      Sounds.powerup();
    }
  },
  heal: {
    id: 'heal', name: 'Repair', rarity: 'common', icon: 'heal',
    description: 'Cura 20 HP (+4/liv), poi +3 HP/s per 5s e 1s di scudo',
    cooldown: 22000,
    maxLevel: 10,
    apply(gs, level) {
      const p = gs.player;
      p.hp = Math.min(p.maxHp, p.hp + 20 + level * 4);
      p.regenTimer = 5000; p.regenRate = 3;
      p.shielded = true; p.shieldTimer = Math.max(p.shieldTimer, 1000);
      gs.particles.emit(p.x, p.y, 25, '#00ff88', { speed: 2.5, decay: 0.02 });
      Sounds.powerup();
    }
  },
  spread_shot: {
    id: 'spread_shot', name: 'Spread Shot', rarity: 'common', icon: 'spread_shot',
    description: 'Aggiunge 4 colpi a ventaglio larghi per 4s (+0.4s/livello)',
    maxLevel: 10,
    apply(gs, level) {
      gs.player.spreadShot = true;
      gs.player.spreadShotTimer = (4 + level * 0.4) * 1000;
      Sounds.powerup();
    }
  },
  homing: {
    id: 'homing', name: 'Homing', rarity: 'common', icon: 'homing',
    description: 'I colpi inseguono i nemici e fanno +20% danni per 5s (+0.5s/livello)',
    maxLevel: 10,
    apply(gs, level) {
      gs.player.homingShot = true;
      gs.player.homingShotTimer = (5 + level * 0.5) * 1000;
      Sounds.powerup();
    }
  },
  missile_salvo: {
    id: 'missile_salvo', name: 'Missile Salvo', rarity: 'common', icon: 'missile_salvo',
    description: '6 missili a ricerca (+1 ogni 3 liv) partono dalle ali: 45 danni (+9/liv) ciascuno',
    maxLevel: 10,
    apply(gs, level) {
      const p = gs.player;
      const n = 6 + Math.floor(level / 3);
      const dmg = abilityDmg(gs, 45 + level * 9);
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const spread = 1 + Math.floor(i / 2) * 0.6;
        gs.bullets.push(new Bullet(p.x + side * 14, p.y + 6, side * 3.2 * spread, -2.5 - i * 0.35, dmg, 'player', { homing: true, style: 'missile' }));
      }
      gs.particles.emit(p.x, p.y + 10, 16, '#ff9a3a', { speed: 3, decay: 0.05 });
      Sounds.abilityUse();
    }
  },
  tractor_beam: {
    id: 'tractor_beam', name: 'Tractor Beam', rarity: 'common', icon: 'tractor_beam',
    description: 'Attira a sé nuclei P, medaglie e pezzi da tutto lo schermo per 7s (+0.5s/liv)',
    maxLevel: 10,
    apply(gs, level) {
      gs.magnetTimer = Math.max(gs.magnetTimer || 0, (7 + level * 0.5) * 1000);
      gs.particles.emit(gs.player.x, gs.player.y, 24, '#ff66aa', { speed: 4, decay: 0.04 });
      Sounds.powerup();
    }
  },

  // ===== RARE =====
  laser: {
    id: 'laser', name: 'Laser', rarity: 'rare', icon: 'laser',
    description: 'Raggio continuo per 3s (+0.3s/liv) che trapassa tutto davanti alla nave',
    maxLevel: 10,
    apply(gs, level) {
      gs.player.laserActive = true;
      gs.player.laserTimer = (3 + level * 0.3) * 1000;
      // damage per 16ms tick: ~150 dps at L1, ~340 at L10, before wave scaling
      gs.player.laserDamage = abilityDmg(gs, 2.4 + level * 0.32);
      Sounds.abilityUse();
    }
  },
  magnetic_field: {
    id: 'magnetic_field', name: 'Reflector', rarity: 'rare', icon: 'magnetic_field',
    description: 'Per 5s (+0.5s/liv) i proiettili nemici vicini vengono rimandati indietro contro i nemici',
    maxLevel: 10,
    apply(gs, level) {
      gs.player.magneticField = true;
      gs.player.magneticFieldTimer = (5 + level * 0.5) * 1000;
      Sounds.powerup();
    }
  },
  clone: {
    id: 'clone', name: 'Clone', rarity: 'rare', icon: 'clone',
    description: 'Una nave gemella spara con te per 6s (+0.5s/livello)',
    maxLevel: 10,
    apply(gs, level) {
      const p = gs.player;
      p.cloneActive = true;
      p.cloneTimer = (6 + level * 0.5) * 1000;
      p.cloneX = p.x + (p.x > 240 ? -60 : 60);
      p.cloneY = p.y;
      Sounds.powerup();
    }
  },
  time_slow: {
    id: 'time_slow', name: 'Time Slow', rarity: 'rare', icon: 'time_slow',
    description: 'Nemici e proiettili nemici al 50% per 4s (+0.4s/livello)',
    maxLevel: 10,
    apply(gs, level) {
      gs.timeSlow = true;
      gs.timeSlowTimer = (4 + level * 0.4) * 1000;
      Sounds.abilityUse();
    }
  },
  piercing: {
    id: 'piercing', name: 'Piercing', rarity: 'rare', icon: 'piercing',
    description: 'I colpi trapassano i nemici e fanno +15% danni per 6s (+0.5s/livello)',
    maxLevel: 10,
    apply(gs, level) {
      gs.player.piercing = true;
      gs.player.piercingTimer = (6 + level * 0.5) * 1000;
      Sounds.powerup();
    }
  },
  overcharge: {
    id: 'overcharge', name: 'Overcharge', rarity: 'rare', icon: 'overcharge',
    description: 'Danni x2 per 4s (+0.4s/livello)',
    maxLevel: 10,
    apply(gs, level) {
      gs.player.overcharge = true;
      gs.player.overchargeMultiplier = Math.max(gs.player.overchargeMultiplier || 2, 2);
      gs.player.overchargeTimer = (4 + level * 0.4) * 1000;
      Sounds.abilityUse();
    }
  },
  drone: {
    id: 'drone', name: 'Drone', rarity: 'rare', icon: 'drone',
    description: 'Drone orbitante che mira al nemico più vicino per 10s (+1s/liv), 14 danni (+3/liv)',
    maxLevel: 10,
    apply(gs, level) {
      const p = gs.player;
      p.droneActive = true;
      p.droneTimer = (10 + level) * 1000;
      p.droneAngle = 0;
      p.droneDamage = abilityDmg(gs, 14 + level * 3);
      Sounds.powerup();
    }
  },

  // ===== EPIC =====
  black_hole: {
    id: 'black_hole', name: 'Black Hole', rarity: 'epic', icon: 'black_hole',
    unlock: 'Campagna · Capitolo 1, missione 4',
    description: 'Buco nero che risucchia e logora i nemici per 3s (+0.3s/liv); al boss il 30%',
    maxLevel: 10,
    apply(gs, level) {
      // Opens over the densest part of the screen rather than a fixed point
      const list = aliveEnemies(gs);
      let x = 240, y = 260;
      if (list.length) {
        x = list.reduce((s, e) => s + e.x, 0) / list.length;
        y = Math.min(450, list.reduce((s, e) => s + e.y, 0) / list.length);
      }
      gs.blackHole = { x, y, timer: (3 + level * 0.3) * 1000, damage: abilityDmg(gs, 1.3 + level * 0.25) };
      Sounds.abilityUse();
    }
  },
  emp: {
    id: 'emp', name: 'EMP', rarity: 'epic', icon: 'emp',
    description: 'Onda d\'urto: 80 danni (+15/liv) a tutti i nemici, cancella i proiettili e li stordisce per 2.5s (+0.25s/liv); gli storditi subiscono +50% danni',
    maxLevel: 10,
    apply(gs, level) {
      const dur = (2.5 + level * 0.25) * 1000;
      gs.empActive = true;
      gs.empTimer = dur;
      // Shockwave first, then the stun (stunned enemies take +50% from everything after)
      const shock = abilityDmg(gs, 80 + level * 15);
      for (const e of aliveEnemies(gs)) hurt(e, shock);
      for (const e of gs.enemies) e.stunned = true;
      if (gs.boss) { gs.boss.stunned = true; gs.bossStunTimer = dur / 2; }
      clearEnemyBullets(gs, 10);
      gs.particles.emit(240, 350, 60, '#88ffff', { speed: 9, decay: 0.015 });
      gs.screenFlash = Math.max(gs.screenFlash || 0, 0.35);
      Sounds.abilityUse();
    }
  },
  rain_of_fire: {
    id: 'rain_of_fire', name: 'Rain of Fire', rarity: 'epic', icon: 'rain_of_fire',
    description: 'Pioggia di missili sui nemici per 4s (+0.4s/liv), 30 danni (+6/liv) ciascuno',
    maxLevel: 10,
    apply(gs, level) {
      gs.rainOfFire = { timer: (4 + level * 0.4) * 1000, interval: 120, lastSpawn: 0, damage: abilityDmg(gs, 30 + level * 6) };
      Sounds.abilityUse();
    }
  },
  chain_lightning: {
    id: 'chain_lightning', name: 'Chain Lightning', rarity: 'epic', icon: 'chain_lightning',
    description: 'Fulmine che salta tra 8 nemici (+1 ogni 2 liv): 190 danni (+30/liv), istantaneo',
    maxLevel: 10,
    apply(gs, level) {
      const damage = abilityDmg(gs, 190 + level * 30);
      const jumps = 8 + Math.floor(level / 2);
      const pool = aliveEnemies(gs);
      if (gs.boss) pool.push(gs.boss);
      const pts = [{ x: gs.player.x, y: gs.player.y - 20 }];
      let cur = pts[0];
      for (let i = 0; i < jumps && pool.length; i++) {
        // Always jump to the nearest remaining target
        let bi = 0, bd = Infinity;
        for (let j = 0; j < pool.length; j++) {
          const d = Math.hypot(pool[j].x - cur.x, pool[j].y - cur.y);
          if (d < bd) { bd = d; bi = j; }
        }
        const t = pool.splice(bi, 1)[0];
        hurt(t, damage);
        gs.particles.emit(t.x, t.y, 12, '#ffff66', { speed: 5 });
        cur = { x: t.x, y: t.y };
        pts.push(cur);
      }
      if (!gs.lightnings) gs.lightnings = [];
      gs.lightnings.push({ pts, life: 350, max: 350, color: '#ccf4ff' });
      Sounds.explosion(false);
    }
  },
  vortex: {
    id: 'vortex', name: 'Vortex Blade', rarity: 'epic', icon: 'vortex',
    description: 'Lame rotanti attorno alla nave per 6s (+0.5s/liv): tagliano nemici e proiettili',
    maxLevel: 10,
    apply(gs, level) {
      const p = gs.player;
      p.vortexActive = true;
      p.vortexTimer = (6 + level * 0.5) * 1000;
      p.vortexAngle = 0;
      p.vortexDamage = abilityDmg(gs, 3.6 + level * 0.5);
      Sounds.abilityUse();
    }
  },
  // ===== WELCOME 2027 · Winter Season (pass / calendar exclusive) =====
  snowball: {
    id: 'snowball', name: 'Palla di Neve Cosmica', rarity: 'rare', icon: 'snowball',
    season_exclusive: true, season_tag: '[[snow]] WELCOME 2027',
    description: 'Una palla di neve che cresce rotolando: 160 danni (+25/liv), rallenta i nemici colpiti per 1.5s (+0.1s/liv) e spegne i proiettili',
    maxLevel: 10,
    apply(gs, level) {
      gs.snowball = {
        x: gs.player.x,
        y: gs.player.y - 30,
        vy: -2.6,
        radius: 22,
        maxRadius: 58 + level * 2,
        damage: abilityDmg(gs, 160 + level * 25),
        slowMs: 1500 + level * 100,
        angle: 0,
        hit: new Set(),
        bossHit: false,
        timer: 6000
      };
      gs.particles.emit(gs.player.x, gs.player.y - 30, 24, '#e8f6ff', { speed: 4, decay: 0.025 });
      Sounds.abilityUse();
    }
  },
  orbit_garland: {
    id: 'orbit_garland', name: 'Ghirlanda Orbitale', rarity: 'rare', icon: 'orbit_garland',
    season_exclusive: true, season_tag: '[[snow]] WELCOME 2027', unlock_label: '[[gift]] CALENDARIO 25 DIC', unlock_hint: 'casella del 25 dicembre del calendario',
    description: '8 luci girano attorno alla nave per 7s (+0.4s/liv): 30 danni (+6/liv) a contatto e bloccano i proiettili',
    maxLevel: 10,
    apply(gs, level) {
      gs.garland = {
        timer: (7 + level * 0.4) * 1000,
        maxTimer: (7 + level * 0.4) * 1000,
        angle: 0,
        radius: 58,
        count: 8,
        damage: abilityDmg(gs, 30 + level * 6),
        cooldowns: new Map()
      };
      gs.particles.emit(gs.player.x, gs.player.y, 26, '#ffd23f', { speed: 4, decay: 0.02 });
      Sounds.abilityUse();
    }
  },
  midnight_fireworks: {
    id: 'midnight_fireworks', name: 'Fuochi di Mezzanotte', rarity: 'epic', icon: 'midnight_fireworks',
    season_exclusive: true, season_tag: '[[snow]] WELCOME 2027',
    description: '7 razzi (+1 ogni 2 liv) esplodono sui nemici: 120 danni (+20/liv) ad area per ogni scoppio',
    maxLevel: 10,
    apply(gs, level) {
      const n = 7 + Math.floor(level / 2);
      const rockets = [];
      for (let i = 0; i < n; i++) {
        rockets.push({ delay: i * 130, launched: false, x: 0, y: 0, tx: 0, ty: 0, t: 0, color: ['#ffd23f', '#ff6ad5', '#46f0ff', '#4cffb0', '#ff5a3a'][i % 5] });
      }
      gs.fireworks = { rockets, damage: abilityDmg(gs, 120 + level * 20), radius: 70, elapsed: 0, bursts: [] };
      Sounds.abilityUse();
    }
  },
  stellar_toast: {
    id: 'stellar_toast', name: 'Brindisi Stellare', rarity: 'legendary', icon: 'stellar_toast',
    season_exclusive: true, season_tag: '[[snow]] WELCOME 2027',
    description: 'Cin cin! Cancella i proiettili nemici, poi per 6s (+0.3s/liv) bollicine dorate inseguono i nemici (26 danni +5/liv) e ripari 3 HP/s',
    maxLevel: 10,
    apply(gs, level) {
      clearEnemyBullets(gs, 5);
      const p = gs.player;
      const dur = (6 + level * 0.3) * 1000;
      gs.toast = { timer: dur, interval: 90, lastSpawn: 0, damage: abilityDmg(gs, 26 + level * 5) };
      p.regenTimer = Math.max(p.regenTimer || 0, dur); p.regenRate = Math.max(p.regenRate || 0, 3);
      gs.particles.emit(p.x, p.y - 20, 50, '#ffd23f', { speed: 7, decay: 0.015 });
      gs.screenFlash = Math.max(gs.screenFlash || 0, 0.35);
      Sounds.levelup();
    }
  },

  // ===== LEGENDARY =====
  god_mode: {
    id: 'god_mode', name: 'God Mode', rarity: 'legendary', icon: 'god_mode',
    unlock: 'Campagna · finale del Capitolo 2',
    description: 'Invulnerabile e danni x3 per 3s (+0.3s/livello)',
    maxLevel: 10,
    apply(gs, level) {
      const dur = (3 + level * 0.3) * 1000;
      gs.player.shielded = true;
      gs.player.shieldTimer = Math.max(gs.player.shieldTimer, dur);
      gs.player.overcharge = true;
      gs.player.overchargeMultiplier = 3;
      gs.player.overchargeTimer = dur;
      gs.particles.emit(gs.player.x, gs.player.y, 50, '#ffff00', { speed: 6, decay: 0.01 });
      Sounds.levelup();
    }
  },
  nuke: {
    id: 'nuke', name: 'Nuke', rarity: 'legendary', icon: 'nuke',
    unlock: 'Campagna · Capitolo 2, missione 4',
    description: 'Cancella i proiettili e infligge 400 danni (+60/liv) a tutti i nemici; al boss il 6% (+0.5%/liv) degli HP',
    cooldown: 36000,
    maxLevel: 10,
    apply(gs, level) {
      const damage = abilityDmg(gs, 400 + level * 60);
      for (const e of gs.enemies) {
        if (e.y < -20) continue;
        hurt(e, damage);
        gs.particles.emit(e.x, e.y, 10, '#ff8800', { speed: 5 });
      }
      if (gs.boss) {
        hurt(gs.boss, gs.boss.maxHp * (0.06 + level * 0.005));
        gs.particles.emit(gs.boss.x, gs.boss.y, 40, '#ff4400', { speed: 8 });
      }
      clearEnemyBullets(gs, 10);
      gs.screenFlash = 1;
      if (gs.explosions) gs.explosions.push(new Explosion(240, 350, 6, '#ffcc66'));
      gs.particles.emit(240, 350, 120, '#ffffff', { speed: 11, decay: 0.01 });
      Sounds.explosion(true);
    }
  },
  time_warp: {
    id: 'time_warp', name: 'Time Warp', rarity: 'legendary', icon: 'time_warp',
    unlock: 'Campagna · finale del Capitolo 1',
    description: 'Riavvolge i nemici in cima infliggendo 150 danni (+30/liv), cancella i proiettili e li rallenta al 50% per 6s (+0.4s/liv)',
    cooldown: 36000,
    maxLevel: 10,
    apply(gs, level) {
      const dur = (6 + level * 0.4) * 1000;
      const damage = abilityDmg(gs, 150 + level * 30);
      for (const e of gs.enemies) {
        if (e.y > -20) hurt(e, damage);
        if (e.slot) { e.state = 'enter'; e.y = Math.min(e.y, -20); }
        else e.y = Math.min(e.y, 30 + Math.random() * 60);
        e.slowMult = 0.5; e.slowTimer = dur;
      }
      if (gs.boss) { gs.boss.slowMult = 0.5; gs.boss.slowTimer = dur; }
      clearEnemyBullets(gs, 10);
      gs.particles.emit(240, 350, 70, '#aa44ff', { speed: 8, decay: 0.01 });
      gs.screenFlash = Math.max(gs.screenFlash || 0, 0.4);
      Sounds.abilityUse();
    }
  },
  phoenix: {
    id: 'phoenix', name: 'Phoenix', rarity: 'legendary', icon: 'phoenix',
    unlock: 'Incarichi di Bullone · ultimo incarico',
    description: 'Arma una rinascita: alla prossima morte torni con 50 HP (+5/liv)',
    cooldown: 60000,
    maxLevel: 10,
    apply(gs, level) {
      gs.player.phoenixReady = true;
      gs.player.phoenixHeal = 50 + level * 5;
      gs.particles.emit(gs.player.x, gs.player.y, 30, '#ff8800', { speed: 3, decay: 0.015 });
      Sounds.powerup();
    }
  },
  storm: {
    id: 'storm', name: 'Storm', rarity: 'legendary', icon: 'storm',
    unlock: 'Incarichi di Kira · ultimo incarico',
    description: 'Fulmini casuali per 6s (+0.5s/liv), 70 danni (+14/liv) ciascuno',
    maxLevel: 10,
    apply(gs, level) {
      gs.storm = { timer: (6 + level * 0.5) * 1000, interval: 220, lastStrike: 0, damage: abilityDmg(gs, 70 + level * 14) };
      Sounds.abilityUse();
    }
  }
};
