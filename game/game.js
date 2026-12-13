'use strict';
/* Ember Banner — a turn-based tactics campaign.
   Five heroes, three chapters, terrain, abilities, counterattacks and an
   enemy commander that picks its tiles and targets by scoring every option. */
const TILE = 80, COLS = 11, ROWS = 8;
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const key = (x, y) => x + ',' + y;
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TERRAIN = {
  '.': { name: 'Plains', cost: 1, def: 0, evade: 0 },
  '=': { name: 'Road', cost: 1, def: 0, evade: 0 },
  'F': { name: 'Forest', cost: 2, def: 2, evade: 15 },
  'H': { name: 'Hill', cost: 2, def: 1, evade: 10 },
  '+': { name: 'Fort', cost: 1, def: 2, evade: 10, heal: 4 },
  '~': { name: 'River', cost: 99, def: 0, evade: 0 },
  '^': { name: 'Peaks', cost: 99, def: 0, evade: 0 },
};

/* Class table: hp, attack, defence, move, weapon range, crit %, ability. */
const CLASSES = {
  knight: { label: 'Knight', icon: '🛡', hp: 34, atk: 11, def: 5, mov: 4, rng: [1, 1], crit: 5,
    cloak: '#3a6ea8', ability: { name: 'Shield Wall', cd: 3, desc: 'Gain a 10-point shield and +2 defence until your next turn.' } },
  archer: { label: 'Archer', icon: '🏹', hp: 24, atk: 10, def: 2, mov: 5, rng: [2, 3], crit: 15,
    cloak: '#4a7c3a', ability: { name: 'Volley', cd: 3, desc: 'Rain arrows on a 3×3 area at range 2–4 for 60% damage.' } },
  mage: { label: 'Mage', icon: '🔥', hp: 22, atk: 13, def: 1, mov: 4, rng: [1, 3], crit: 10,
    cloak: '#7a3a8c', ability: { name: 'Fireball', cd: 3, desc: 'Blast a 3×3 area at range 1–3; survivors burn for 3 a turn.' } },
  cleric: { label: 'Cleric', icon: '✚', hp: 26, atk: 8, def: 3, mov: 4, rng: [1, 2], crit: 5,
    cloak: '#c8b060', ability: { name: 'Mend', cd: 2, desc: 'Restore 14 HP to an ally within 3 tiles (or yourself).' } },
  rogue: { label: 'Rogue', icon: '🗡', hp: 26, atk: 10, def: 2, mov: 6, rng: [1, 1], crit: 30,
    cloak: '#3a3f4a', ability: { name: 'Venom Strike', cd: 3, desc: 'Strike an adjacent foe and poison it for 4 a turn.' } },
  goblin: { label: 'Goblin', icon: '👺', hp: 18, atk: 8, def: 1, mov: 5, rng: [1, 1], crit: 10, cloak: '#5a7a2e' },
  brute: { label: 'Orc Brute', icon: '👹', hp: 38, atk: 13, def: 4, mov: 3, rng: [1, 1], crit: 5, cloak: '#8c4a2e' },
  darkarcher: { label: 'Dark Archer', icon: '🎯', hp: 22, atk: 10, def: 2, mov: 5, rng: [2, 3], crit: 15, cloak: '#4a2e3a' },
  shaman: { label: 'Shaman', icon: '🪬', hp: 24, atk: 11, def: 2, mov: 4, rng: [1, 2], crit: 5, cloak: '#2e6a6a' },
  wraith: { label: 'Wraith', icon: '👻', hp: 24, atk: 12, def: 2, mov: 6, rng: [1, 1], crit: 20, cloak: '#6a7a9c' },
  warlord: { label: 'Warlord', icon: '👑', hp: 52, atk: 15, def: 6, mov: 4, rng: [1, 1], crit: 15, cloak: '#8c1f1f' },
};

const CHAPTERS = [
  { title: 'Chapter I · The Ford of Ashes',
    objective: 'Rout the raiders holding the ford. <b>Defeat every enemy.</b>',
    map: [
      '..F....F...',
      '.F..H...F..',
      '....~~.....',
      '.H..~~..F..',
      '....==.....',
      '..F.~~..H..',
      '.F..~~.....',
      '....~~..F..',
    ],
    heroes: [[1, 3], [0, 2], [0, 5], [1, 5], [2, 4]],
    foes: [['goblin', 8, 2], ['goblin', 9, 4], ['darkarcher', 10, 3], ['brute', 8, 5], ['goblin', 7, 6]],
  },
  { title: 'Chapter II · Pines and Ambush',
    objective: 'A shaman\'s warband waits in the pines. <b>Defeat every enemy</b> — mind the wraith\'s speed.',
    map: [
      '.FF..^..FF.',
      '.F...^...F.',
      '..F.HH.F...',
      '...F..F.H..',
      '.H..++..F..',
      '..F....F...',
      '.F..HH...F.',
      '....F..FF..',
    ],
    heroes: [[0, 3], [0, 2], [0, 5], [1, 4], [1, 6]],
    foes: [['goblin', 9, 1], ['wraith', 8, 3], ['shaman', 10, 4], ['brute', 8, 5], ['darkarcher', 10, 6], ['goblin', 7, 2]],
  },
  { title: 'Chapter III · The Warlord\'s Fort',
    objective: 'Storm the fort and <b>bring down the Warlord</b>. His guard will not yield the gate.',
    map: [
      '..F..^^..F.',
      '.F...++..F.',
      '....F++....',
      '.H...==..H.',
      '.....==....',
      '..F..==.F..',
      '.F...==....',
      '....F....F.',
    ],
    heroes: [[4, 7], [3, 7], [6, 7], [5, 7], [2, 6]],
    foes: [['warlord', 5, 1], ['brute', 4, 2], ['brute', 6, 2], ['shaman', 6, 1], ['darkarcher', 3, 1], ['wraith', 7, 3], ['goblin', 3, 3]],
  },
];
const HERO_NAMES = { knight: 'Ser Branna', archer: 'Wren', mage: 'Ilse', cleric: 'Father Tam', rogue: 'Pip' };
const HERO_ORDER = ['knight', 'archer', 'mage', 'cleric', 'rogue'];
const DIFF = { story: { foeHp: 0.8, foeAtk: -2 }, normal: { foeHp: 1, foeAtk: 0 }, hard: { foeHp: 1.2, foeAtk: 2 } };

let G = null;            // whole game state
let difficulty = 'normal';
let soundOn = true;
let uid = 1;

function makeUnit(cls, side, x, y, chapterIdx) {
  const c = CLASSES[cls];
  const scale = side === 'foe' ? DIFF[difficulty] : { foeHp: 1, foeAtk: 0 };
  const bonus = side === 'foe' ? chapterIdx : 0;
  const maxHp = Math.round((c.hp + bonus * 2) * scale.foeHp);
  return {
    id: uid++, cls, side, x, y, px: x, py: y, name: HERO_NAMES[cls] || c.label,
    maxHp, hp: maxHp, atk: c.atk + scale.foeAtk + bonus, def: c.def, mov: c.mov,
    rng: c.rng.slice(), crit: c.crit, acted: false, moved: false,
    cd: 0, shield: 0, burn: 0, poison: 0, stun: 0, guard: 0, flash: 0, dead: false,
  };
}

function newGame(chapterIdx, carryHp) {
  const ch = CHAPTERS[chapterIdx];
  uid = 1;
  const heroes = HERO_ORDER.map((cls, i) => {
    const u = makeUnit(cls, 'hero', ch.heroes[i][0], ch.heroes[i][1], chapterIdx);
    if (carryHp && carryHp[cls] != null) u.hp = clamp(Math.round(carryHp[cls] + u.maxHp * 0.4), 1, u.maxHp);
    return u;
  });
  const foes = ch.foes.map(([cls, x, y]) => makeUnit(cls, 'foe', x, y, chapterIdx));
  G = {
    chapter: chapterIdx, map: ch.map, units: heroes.concat(foes),
    turn: 1, phase: 'player', selected: null, mode: 'idle', // idle|moved|attack|ability
    reachable: new Map(), targets: [], hover: null, busy: false,
    undo: null, floaters: [], particles: [], projectiles: [], shake: 0,
    log: [], over: false, startedAt: Date.now(),
  };
  $('chapter-label').textContent = ch.title;
  $('objective').innerHTML = '🎯 ' + ch.objective;
  log('— ' + ch.title + ' —', 'sys');
  log('Your move. Blue banners first.', 'sys');
  refresh();
}

const terrainAt = (x, y) => TERRAIN[G.map[y][x]];
const unitAt = (x, y) => G.units.find(u => !u.dead && u.x === x && u.y === y) || null;
const alive = side => G.units.filter(u => !u.dead && u.side === side);
function log(text, cls) {
  G.log.push({ text, cls: cls || '' });
  if (G.log.length > 60) G.log.shift();
  $('log').innerHTML = G.log.map(e => '<div class="' + e.cls + '">' + e.text + '</div>').join('');
  $('log').scrollTop = $('log').scrollHeight;
}

/* ---------- movement & targeting ---------- */
function reachableTiles(u) {
  // Dijkstra over terrain costs; foes block, allies can be passed but not shared.
  const best = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, path: [{ x: u.x, y: u.y }] }]]);
  const queue = [{ x: u.x, y: u.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const t = terrainAt(x, y);
      if (t.cost > 90) continue;
      const occ = unitAt(x, y);
      if (occ && occ.side !== u.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > u.mov) continue;
      const prev = best.get(key(x, y));
      if (!prev || cost < prev.cost) {
        // Keep the whole path on the node: tiles occupied by allies are
        // dropped from the final map, which would break a parent chain.
        const parent = best.get(key(cur.x, cur.y));
        best.set(key(x, y), { x, y, cost, path: parent.path.concat([{ x, y }]) });
        queue.push({ x, y, cost });
      }
    }
  }
  for (const [k, v] of best) {
    const occ = unitAt(v.x, v.y);
    if (occ && occ !== u) best.delete(k);
  }
  return best;
}
function pathTo(u, tx, ty) {
  const node = G.reachable.get(key(tx, ty));
  return node ? node.path : null;
}
function rangeOf(u, x, y) {
  // Ranged units on a hill shoot one tile farther.
  const hill = terrainAt(x == null ? u.x : x, y == null ? u.y : y).name === 'Hill';
  return [u.rng[0], u.rng[1] + (hill && u.rng[1] > 1 ? 1 : 0)];
}
function targetsFrom(u, x, y, range, side) {
  return G.units.filter(v => !v.dead && v.side === side && dist({ x, y }, v) >= range[0] && dist({ x, y }, v) <= range[1]);
}
function abilityRange(u) {
  switch (u.cls) {
    case 'archer': return [2, 4];
    case 'mage': return [1, 3];
    case 'cleric': return [0, 3];
    case 'rogue': return [1, 1];
    default: return [0, 0];
  }
}

/* ---------- combat ---------- */
function forecast(att, def) {
  const t = terrainAt(def.x, def.y);
  const dmg = Math.max(1, att.atk - def.def - t.def - (def.guard || 0));
  const hit = clamp(92 - t.evade - (def.cls === 'rogue' || def.cls === 'wraith' ? 8 : 0), 45, 100);
  const r = rangeOf(def);
  const d = dist(att, def);
  const counter = d >= r[0] && d <= r[1]
    ? Math.max(1, def.atk - att.def - terrainAt(att.x, att.y).def - (att.guard || 0)) : 0;
  return { dmg, hit, crit: att.crit, counter };
}
function floater(u, text, color) {
  G.floaters.push({ x: u.x, y: u.y, text, color, t: 0 });
}
function burst(x, y, color, n) {
  for (let i = 0; i < (n || 14); i++) {
    const a = Math.random() * Math.PI * 2, s = 0.6 + Math.random() * 2.2;
    G.particles.push({ x: x * TILE + 40, y: y * TILE + 40, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, t: 0, color });
  }
}
function hurt(u, amount, sourceLabel) {
  let left = amount;
  if (u.shield > 0) { const soaked = Math.min(u.shield, left); u.shield -= soaked; left -= soaked; }
  u.hp -= left;
  u.flash = 1;
  floater(u, '-' + amount, '#ffd34d');
  burst(u.x, u.y, '#e2622b', 10);
  if (u.hp <= 0 && !u.dead) {
    u.hp = 0; u.dead = true;
    floater(u, '✝', '#ffffff');
    burst(u.x, u.y, u.side === 'hero' ? '#4aa3df' : '#e04a3a', 26);
    log((u.side === 'hero' ? '💙 ' : '☠ ') + u.name + ' has fallen!', u.side === 'hero' ? 'bad' : 'good');
    sfx('fall');
  }
  return left;
}
async function strike(att, def, opts) {
  opts = opts || {};
  const f = forecast(att, def);
  const ranged = dist(att, def) > 1;
  if (ranged) {
    G.projectiles.push({ x0: att.x, y0: att.y, x1: def.x, y1: def.y, t: 0, kind: att.cls === 'mage' || att.cls === 'shaman' ? 'bolt' : 'arrow' });
    sfx(att.cls === 'mage' || att.cls === 'shaman' ? 'bolt' : 'arrow');
    await sleep(300);
  } else {
    att.lunge = { dx: Math.sign(def.x - att.x), dy: Math.sign(def.y - att.y), t: 0 };
    sfx('swing');
    await sleep(180);
  }
  if (Math.random() * 100 >= f.hit && !opts.sure) {
    floater(def, 'MISS', '#cfd8e3');
    log(att.name + ' misses ' + def.name + '.', '');
    sfx('miss');
    await sleep(260);
    return { hit: false, killed: false };
  }
  const crit = Math.random() * 100 < f.crit;
  const dmg = Math.round(f.dmg * (opts.mult || 1) * (crit ? 1.6 : 1));
  hurt(def, dmg);
  if (crit) { floater(def, 'CRIT!', '#ffdf6b'); G.shake = 6; sfx('crit'); }
  else sfx('hit');
  log(att.name + ' hits ' + def.name + ' for ' + dmg + (crit ? ' (critical!)' : '') + '.', att.side === 'hero' ? 'good' : 'bad');
  await sleep(340);
  return { hit: true, killed: def.dead, dmg };
}
async function attack(att, def) {
  const res = await strike(att, def);
  if (!def.dead && !att.dead) {
    const r = rangeOf(def), d = dist(att, def);
    if (d >= r[0] && d <= r[1]) {
      log(def.name + ' counterattacks!', 'sys');
      await strike(def, att);
    }
  }
  return res;
}
async function useAbility(u, tx, ty) {
  const c = CLASSES[u.cls];
  u.cd = c.ability.cd;
  if (u.cls === 'knight') {
    u.shield += 10; u.guard = 2;
    floater(u, '🛡 +10', '#9fd0ff'); burst(u.x, u.y, '#9fd0ff', 18); sfx('heal');
    log(u.name + ' raises a Shield Wall.', 'good');
    await sleep(380);
  } else if (u.cls === 'cleric') {
    const ally = unitAt(tx, ty);
    const healed = Math.min(14, ally.maxHp - ally.hp);
    ally.hp += healed; ally.burn = 0; ally.poison = 0;
    floater(ally, '+' + healed, '#a8d97a'); burst(ally.x, ally.y, '#a8d97a', 18); sfx('heal');
    log(u.name + ' mends ' + ally.name + ' for ' + healed + '.', 'good');
    await sleep(380);
  } else if (u.cls === 'rogue') {
    const foe = unitAt(tx, ty);
    const res = await strike(u, foe, { sure: true });
    if (res.hit && !foe.dead) { foe.poison = 3; floater(foe, '☠ poisoned', '#b5d94e'); log(foe.name + ' is poisoned!', 'good'); }
    if (!foe.dead) {
      const r = rangeOf(foe);
      if (dist(u, foe) >= r[0] && dist(u, foe) <= r[1]) await strike(foe, u);
    }
  } else { // archer volley / mage fireball: 3x3 area
    const isFire = u.cls === 'mage';
    G.projectiles.push({ x0: u.x, y0: u.y, x1: tx, y1: ty, t: 0, kind: isFire ? 'bolt' : 'arrow' });
    sfx(isFire ? 'bolt' : 'arrow');
    await sleep(320);
    G.shake = isFire ? 7 : 3;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (inBoard(tx + dx, ty + dy)) burst(tx + dx, ty + dy, isFire ? '#f07a35' : '#d9c98a', 8);
    }
    sfx(isFire ? 'boom' : 'hit');
    const victims = G.units.filter(v => !v.dead && v.side !== u.side && Math.abs(v.x - tx) <= 1 && Math.abs(v.y - ty) <= 1);
    log(u.name + ' unleashes ' + c.ability.name + '!', u.side === 'hero' ? 'good' : 'bad');
    for (const v of victims) {
      const dmg = Math.max(1, Math.round((u.atk - v.def - terrainAt(v.x, v.y).def) * (isFire ? 0.85 : 0.6)));
      hurt(v, dmg);
      if (isFire && !v.dead) { v.burn = 2; floater(v, '🔥 burning', '#f0a35e'); }
    }
    if (!victims.length) log('…but it catches no one.', '');
    await sleep(420);
  }
}

/* ---------- turn flow ---------- */
function checkEnd() {
  if (G.over) return true;
  if (!alive('foe').length) { chapterWon(); return true; }
  if (!alive('hero').length) { campaignLost(); return true; }
  return false;
}
function tickStatuses(side) {
  for (const u of alive(side)) {
    if (u.burn > 0) { u.burn--; log(u.name + ' burns for 3.', 'bad'); hurt(u, 3); }
    if (!u.dead && u.poison > 0) { u.poison--; log(u.name + ' suffers 4 poison damage.', 'bad'); hurt(u, 4); }
    const t = terrainAt(u.x, u.y);
    if (!u.dead && t.heal && u.hp < u.maxHp) {
      const healed = Math.min(t.heal, u.maxHp - u.hp);
      u.hp += healed; floater(u, '+' + healed, '#a8d97a');
      log(u.name + ' rests at the fort (+' + healed + ').', 'good');
    }
    u.guard = 0;
    if (u.cd > 0) u.cd--;
  }
}
async function endPlayerTurn() {
  if (G.busy || G.over || G.phase !== 'player') return;
  G.selected = null; G.mode = 'idle'; G.reachable.clear(); G.targets = [];
  G.phase = 'enemy'; G.busy = true;
  refresh();
  log('— Enemy turn ' + G.turn + ' —', 'sys');
  await sleep(450);
  tickStatuses('foe');
  if (checkEnd()) { G.busy = false; return; }
  for (const foe of alive('foe')) {
    if (G.over) break;
    if (foe.dead) continue;
    if (foe.stun > 0) { foe.stun--; log(foe.name + ' is stunned and loses its turn.', 'good'); continue; }
    await enemyAct(foe);
    refresh();
    await sleep(160);
  }
  if (checkEnd()) { G.busy = false; return; }
  G.turn++;
  G.phase = 'player'; G.busy = false;
  for (const h of alive('hero')) { h.acted = false; h.moved = false; }
  tickStatuses('hero');
  if (checkEnd()) return;
  log('— Turn ' + G.turn + ': your move —', 'sys');
  sfx('turn');
  refresh();
}
function finishUnit(u) {
  u.acted = true;
  G.selected = null; G.mode = 'idle'; G.reachable.clear(); G.targets = []; G.undo = null;
  if (checkEnd()) return;
  if (alive('hero').every(h => h.acted)) { log('All heroes have acted.', 'sys'); endPlayerTurn(); return; }
  refresh();
}
async function animateMove(u, path) {
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    for (let s = 1; s <= 6; s++) {
      u.px = from.x + (to.x - from.x) * s / 6;
      u.py = from.y + (to.y - from.y) * s / 6;
      await sleep(26);
    }
    u.x = to.x; u.y = to.y; u.px = to.x; u.py = to.y;
    sfx('step');
  }
}

/* ---------- enemy commander ---------- */
async function enemyAct(foe) {
  // Score every reachable tile against every hero it could strike from there,
  // weighing kills, damage taken on the counter, terrain and closing distance.
  G.reachable = reachableTiles(foe);
  const tiles = [...G.reachable.values()];
  let best = null;
  const consider = (score, tile, target, kind) => {
    if (!best || score > best.score) best = { score, tile, target, kind };
  };
  if (foe.cls === 'shaman') {
    for (const ally of alive('foe')) {
      if (ally === foe || ally.hp > ally.maxHp * 0.55) continue;
      for (const tile of tiles) {
        const d = dist(tile, ally);
        if (d <= 3) consider(60 + (ally.maxHp - ally.hp), tile, ally, 'heal');
      }
    }
  }
  for (const tile of tiles) {
    const range = rangeOf(foe, tile.x, tile.y);
    const terrainBonus = terrainAt(tile.x, tile.y).def * 3 + terrainAt(tile.x, tile.y).evade / 5;
    for (const hero of alive('hero')) {
      const d = dist(tile, hero);
      if (d < range[0] || d > range[1]) continue;
      const ghost = { ...foe, x: tile.x, y: tile.y };
      const f = forecast(ghost, hero);
      let score = f.dmg * f.hit / 10 + terrainBonus;
      if (f.dmg >= hero.hp + hero.shield) score += 90;          // secure the kill
      if (hero.cls === 'cleric' || hero.cls === 'mage') score += 9; // hunt the fragile
      score -= f.counter * 0.55;                                 // respect counterattacks
      if (f.counter >= foe.hp) score -= 70;                      // do not suicide
      consider(score, tile, hero, 'attack');
    }
    // No shot from here: value closing on the nearest hero, holding good ground.
    const nearest = Math.min(...alive('hero').map(h => dist(tile, h)));
    consider(terrainBonus - nearest * 2.2 + (foe.cls === 'warlord' ? -Math.abs(tile.y - 2) : 0), tile, null, 'move');
  }
  if (!best) return;
  const path = pathTo(foe, best.tile.x, best.tile.y);
  if (path && path.length > 1) await animateMove(foe, path);
  G.reachable.clear();
  if (best.kind === 'attack' && best.target && !best.target.dead) await attack(foe, best.target);
  else if (best.kind === 'heal' && best.target && !best.target.dead) {
    const healed = Math.min(12, best.target.maxHp - best.target.hp);
    best.target.hp += healed;
    floater(best.target, '+' + healed, '#a8d97a'); burst(best.target.x, best.target.y, '#a8d97a', 14); sfx('heal');
    log(foe.name + ' mends ' + best.target.name + ' for ' + healed + '.', 'bad');
    await sleep(360);
  }
}

/* ---------- player input ---------- */
function select(u) {
  G.selected = u; G.mode = 'idle'; G.targets = [];
  G.reachable = u.moved ? new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, from: null }]]) : reachableTiles(u);
  sfx('select');
  refresh();
}
function armMode(mode) {
  const u = G.selected;
  if (!u) return;
  G.mode = G.mode === mode ? 'moved' : mode;
  if (G.mode === 'attack') G.targets = targetsFrom(u, u.x, u.y, rangeOf(u), 'foe');
  else if (G.mode === 'ability') {
    if (u.cls === 'knight') { doAbility(u, u.x, u.y); return; }
    const side = u.cls === 'cleric' ? 'hero' : 'foe';
    G.targets = u.cls === 'archer' || u.cls === 'mage'
      ? tilesInRange(u, abilityRange(u))
      : targetsFrom(u, u.x, u.y, abilityRange(u), side);
  } else G.targets = [];
  refresh();
}
function tilesInRange(u, range) {
  const out = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = dist(u, { x, y });
    if (d >= range[0] && d <= range[1]) out.push({ x, y, tile: true });
  }
  return out;
}
async function doAttack(u, foe) {
  G.busy = true; G.targets = []; refresh();
  await attack(u, foe);
  G.busy = false;
  finishUnit(u);
}
async function doAbility(u, tx, ty) {
  G.busy = true; G.targets = []; refresh();
  await useAbility(u, tx, ty);
  G.busy = false;
  finishUnit(u);
}
async function onTile(x, y) {
  if (!G || G.busy || G.over || G.phase !== 'player') return;
  const clicked = unitAt(x, y);
  const u = G.selected;
  if (u && (G.mode === 'attack' || G.mode === 'ability')) {
    const hit = G.targets.find(t => t.x === x && t.y === y);
    if (hit) {
      if (G.mode === 'attack') doAttack(u, clicked);
      else doAbility(u, x, y);
      return;
    }
    G.mode = 'moved'; G.targets = []; refresh();
    return;
  }
  if (clicked && clicked.side === 'hero' && !clicked.acted) { select(clicked); return; }
  if (u && !u.moved && G.reachable.has(key(x, y)) && !(x === u.x && y === u.y)) {
    G.undo = { unit: u, x: u.x, y: u.y };
    const path = pathTo(u, x, y);
    G.busy = true; G.reachable.clear(); refresh();
    await animateMove(u, path);
    u.moved = true; G.busy = false; G.mode = 'moved';
    G.reachable = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, from: null }]]);
    refresh();
    return;
  }
  if (u && x === u.x && y === u.y && !u.moved) { u.moved = true; G.mode = 'moved'; G.reachable.clear(); refresh(); return; }
  if (clicked) { G.inspect = clicked; refresh(); }
}
canvas.addEventListener('click', e => {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * COLS);
  const y = Math.floor((e.clientY - r.top) / r.height * ROWS);
  if (inBoard(x, y)) onTile(x, y);
});
canvas.addEventListener('mousemove', e => {
  if (!G) return;
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * COLS);
  const y = Math.floor((e.clientY - r.top) / r.height * ROWS);
  const h = inBoard(x, y) ? { x, y } : null;
  if (JSON.stringify(h) !== JSON.stringify(G.hover)) { G.hover = h; refreshForecast(); }
});
document.addEventListener('keydown', e => {
  if (!G || G.busy || G.over) return;
  if (e.key === 'Escape' && G.selected) { G.selected = null; G.mode = 'idle'; G.reachable.clear(); G.targets = []; refresh(); }
  else if (e.key === 'Tab') {
    e.preventDefault();
    const ready = alive('hero').filter(h => !h.acted);
    if (ready.length) select(ready[(ready.indexOf(G.selected) + 1) % ready.length]);
  } else if ((e.key === 'e' || e.key === 'E') && G.phase === 'player') endPlayerTurn();
});

/* ---------- sound (synthesised, no assets) ---------- */
let audio = null;
function sfx(kind) {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime;
    const tone = (freq, dur, type, vol, slide) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol || 0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
    };
    if (kind === 'select') tone(660, 0.07, 'triangle', 0.05);
    else if (kind === 'step') tone(180, 0.05, 'triangle', 0.03);
    else if (kind === 'swing') tone(900, 0.12, 'sawtooth', 0.03, 300);
    else if (kind === 'hit') tone(140, 0.16, 'square', 0.07, 70);
    else if (kind === 'crit') { tone(1200, 0.2, 'square', 0.06, 2400); tone(160, 0.25, 'square', 0.08, 60); }
    else if (kind === 'miss') tone(500, 0.14, 'sine', 0.04, 900);
    else if (kind === 'arrow') tone(1400, 0.16, 'sine', 0.03, 500);
    else if (kind === 'bolt') tone(300, 0.3, 'sawtooth', 0.05, 1200);
    else if (kind === 'boom') tone(90, 0.45, 'square', 0.1, 40);
    else if (kind === 'heal') { tone(523, 0.18, 'sine', 0.06); setTimeout(() => tone(784, 0.25, 'sine', 0.06), 110); }
    else if (kind === 'fall') tone(392, 0.5, 'triangle', 0.07, 98);
    else if (kind === 'turn') tone(440, 0.12, 'triangle', 0.05);
    else if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.08), i * 150));
    else if (kind === 'lose') [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.08), i * 180));
  } catch (e) { /* audio is decoration */ }
}

/* ---------- drawing ---------- */
function tileRand(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 974634) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
function drawTile(x, y, time) {
  const px = x * TILE, py = y * TILE, ch = G.map[y][x];
  const checker = (x + y) % 2 === 0;
  let base = checker ? '#476b33' : '#40622e';
  if (ch === '~') base = '#2e5a7c';
  if (ch === '^') base = '#6a6258';
  if (ch === 'H') base = checker ? '#7a7a44' : '#71713e';
  if (ch === '=') base = checker ? '#9a855e' : '#91805a';
  if (ch === '+') base = '#8a7a62';
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  // speckles of grass / stone, fixed per tile so the board never shimmers
  for (let i = 0; i < 7; i++) {
    const sx = px + 6 + tileRand(x, y, i) * 68, sy = py + 6 + tileRand(x, y, i + 20) * 68;
    ctx.fillStyle = ch === '~' ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.13)';
    ctx.fillRect(sx, sy, 3, 2);
  }
  if (ch === 'F') {
    for (let i = 0; i < 3; i++) {
      const tx = px + 18 + i * 22 + tileRand(x, y, i + 40) * 8, ty = py + 52 - (i % 2) * 14;
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(tx - 2, ty, 5, 12);
      ctx.fillStyle = i % 2 ? '#2c5226' : '#35632c';
      ctx.beginPath(); ctx.moveTo(tx, ty - 34); ctx.lineTo(tx - 15, ty + 2); ctx.lineTo(tx + 15, ty + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.10)';
      ctx.beginPath(); ctx.moveTo(tx, ty - 34); ctx.lineTo(tx - 8, ty - 8); ctx.lineTo(tx + 2, ty - 8); ctx.closePath(); ctx.fill();
    }
  } else if (ch === 'H') {
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    ctx.beginPath(); ctx.ellipse(px + 40, py + 52, 30, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8f8f52';
    ctx.beginPath(); ctx.ellipse(px + 40, py + 44, 28, 15, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(60,50,20,.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 22, py + 38); ctx.lineTo(px + 34, py + 30); ctx.lineTo(px + 46, py + 38); ctx.stroke();
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(180,220,255,.55)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const wy = py + 18 + i * 22, off = Math.sin(time / 600 + x + i * 2) * 5;
      ctx.beginPath();
      ctx.moveTo(px + 8 + off, wy); ctx.quadraticCurveTo(px + 24 + off, wy - 6, px + 40 + off, wy);
      ctx.quadraticCurveTo(px + 56 + off, wy + 6, px + 72 + off, wy); ctx.stroke();
    }
  } else if (ch === '^') {
    ctx.fillStyle = '#7d756a';
    ctx.beginPath(); ctx.moveTo(px + 40, py + 8); ctx.lineTo(px + 12, py + 68); ctx.lineTo(px + 68, py + 68); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e4da';
    ctx.beginPath(); ctx.moveTo(px + 40, py + 8); ctx.lineTo(px + 30, py + 28); ctx.lineTo(px + 50, py + 28); ctx.closePath(); ctx.fill();
  } else if (ch === '+') {
    ctx.fillStyle = '#a08a6a'; ctx.fillRect(px + 14, py + 22, 52, 44);
    ctx.fillStyle = '#8a7558';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 14 + i * 14, py + 12, 9, 12);
    ctx.fillStyle = '#4a3826'; ctx.fillRect(px + 34, py + 42, 13, 24);
    ctx.fillStyle = '#e2622b';
    ctx.beginPath(); ctx.moveTo(px + 40, py + 2); ctx.lineTo(px + 58, py + 8); ctx.lineTo(px + 40, py + 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a2c1c'; ctx.fillRect(px + 39, py + 2, 2, 14);
  } else if (ch === '=') {
    ctx.fillStyle = 'rgba(70,55,35,.35)';
    ctx.fillRect(px + 6, py + 34, 68, 3); ctx.fillRect(px + 6, py + 46, 68, 3);
  }
  ctx.strokeStyle = 'rgba(20,26,14,.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}
function drawUnit(u, time) {
  const c = CLASSES[u.cls];
  let cx = u.px * TILE + 40, cy = u.py * TILE + 44;
  if (u.lunge) {
    u.lunge.t += 0.14;
    const s = Math.sin(Math.min(1, u.lunge.t) * Math.PI) * 20;
    cx += u.lunge.dx * s; cy += u.lunge.dy * s;
    if (u.lunge.t >= 1) u.lunge = null;
  }
  const bob = Math.sin(time / 480 + u.id * 1.7) * 1.6;
  const dim = u.side === 'hero' && u.acted && G.phase === 'player';
  ctx.save();
  if (dim) ctx.globalAlpha = 0.55;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 22, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#57b6f0' : '#f0563f';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 23, 23, 8, 0, 0, Math.PI * 2); ctx.stroke();
  // cloak body
  const flash = u.flash > 0;
  if (flash) u.flash = Math.max(0, u.flash - 0.06);
  ctx.fillStyle = flash ? '#ffffff' : c.cloak;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16 + bob);
  ctx.quadraticCurveTo(cx + 19, cy - 8 + bob, cx + 16, cy + 22);
  ctx.lineTo(cx - 16, cy + 22);
  ctx.quadraticCurveTo(cx - 19, cy - 8 + bob, cx, cy - 16 + bob);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath(); ctx.moveTo(cx, cy - 16 + bob); ctx.lineTo(cx + 16, cy + 22); ctx.lineTo(cx + 4, cy + 22); ctx.closePath(); ctx.fill();
  // belt + emblem
  ctx.fillStyle = '#e8b34b'; ctx.fillRect(cx - 13, cy + 8 + bob, 26, 4);
  ctx.font = '15px serif'; ctx.textAlign = 'center';
  ctx.fillText(c.icon, cx, cy + 4 + bob);
  // head
  ctx.fillStyle = flash ? '#fff' : (u.cls === 'wraith' ? '#dfe8f2' : '#eec39a');
  ctx.beginPath(); ctx.arc(cx, cy - 24 + bob, 11, 0, Math.PI * 2); ctx.fill();
  // hood / helm / crown by class
  ctx.fillStyle = flash ? '#fff' : c.cloak;
  if (u.cls === 'warlord') {
    ctx.fillStyle = '#e8b34b';
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy - 30 + bob); ctx.lineTo(cx - 11, cy - 40 + bob); ctx.lineTo(cx - 4, cy - 33 + bob);
    ctx.lineTo(cx, cy - 42 + bob); ctx.lineTo(cx + 4, cy - 33 + bob); ctx.lineTo(cx + 11, cy - 40 + bob);
    ctx.lineTo(cx + 11, cy - 30 + bob); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'knight' || u.cls === 'brute') {
    ctx.beginPath(); ctx.arc(cx, cy - 26 + bob, 11.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 11.5, cy - 27 + bob, 23, 4);
  } else {
    ctx.beginPath(); ctx.arc(cx, cy - 25 + bob, 12, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - 12, cy - 25 + bob); ctx.lineTo(cx, cy - 44 + bob); ctx.lineTo(cx + 12, cy - 25 + bob); ctx.closePath(); ctx.fill();
  }
  // eyes
  ctx.fillStyle = u.side === 'foe' ? '#c22' : '#26303a';
  ctx.fillRect(cx - 5, cy - 25 + bob, 3, 3); ctx.fillRect(cx + 2, cy - 25 + bob, 3, 3);
  // weapon hint
  ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath();
  if (u.cls === 'archer' || u.cls === 'darkarcher') { ctx.arc(cx + 17, cy - 6 + bob, 13, -1.2, 1.2); }
  else if (u.cls === 'mage' || u.cls === 'shaman' || u.cls === 'cleric') { ctx.moveTo(cx + 16, cy + 16); ctx.lineTo(cx + 20, cy - 22 + bob); }
  else { ctx.moveTo(cx + 14, cy + 8 + bob); ctx.lineTo(cx + 24, cy - 14 + bob); }
  ctx.stroke();
  if (u.cls === 'mage' || u.cls === 'shaman') {
    ctx.fillStyle = u.cls === 'mage' ? '#f07a35' : '#57d0c0';
    ctx.beginPath(); ctx.arc(cx + 20, cy - 25 + bob, 5 + Math.sin(time / 200 + u.id) * 1.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // HP bar + status pips
  const w = 46, frac = u.hp / u.maxHp;
  ctx.fillStyle = 'rgba(10,8,6,.75)'; ctx.fillRect(cx - w / 2 - 1, cy - 52, w + 2, 8);
  ctx.fillStyle = frac > 0.5 ? '#7fc24a' : frac > 0.25 ? '#e8b34b' : '#e04a3a';
  ctx.fillRect(cx - w / 2, cy - 51, w * frac, 6);
  if (u.shield > 0) { ctx.fillStyle = '#9fd0ff'; ctx.fillRect(cx - w / 2, cy - 51, Math.min(w, u.shield * 2), 2.5); }
  ctx.font = '11px serif'; ctx.textAlign = 'left';
  let sx = cx - w / 2;
  if (u.burn > 0) { ctx.fillText('🔥', sx, cy - 56); sx += 14; }
  if (u.poison > 0) { ctx.fillText('☠', sx, cy - 56); sx += 14; }
  if (u.stun > 0) { ctx.fillText('💫', sx, cy - 56); }
}
function draw(time) {
  requestAnimationFrame(draw);
  if (!G) return;
  ctx.save();
  if (G.shake > 0) { ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake); G.shake *= 0.82; if (G.shake < 0.4) G.shake = 0; }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y, time);
  // reachable tiles
  if (G.selected && G.phase === 'player' && !G.selected.moved) {
    for (const t of G.reachable.values()) {
      ctx.fillStyle = 'rgba(87,182,240,.30)';
      ctx.fillRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = 'rgba(160,220,255,.8)'; ctx.lineWidth = 2;
      ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
    }
    if (G.hover && G.reachable.has(key(G.hover.x, G.hover.y))) {
      const path = pathTo(G.selected, G.hover.x, G.hover.y);
      if (path) {
        ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4; ctx.setLineDash([8, 6]);
        ctx.beginPath();
        path.forEach((p, i) => i ? ctx.lineTo(p.x * TILE + 40, p.y * TILE + 40) : ctx.moveTo(p.x * TILE + 40, p.y * TILE + 40));
        ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }
  // target tiles
  for (const t of G.targets) {
    const pulse = 0.45 + Math.sin(time / 180) * 0.18;
    ctx.fillStyle = G.mode === 'ability' && G.selected && G.selected.cls === 'cleric'
      ? 'rgba(120,220,120,' + pulse + ')' : 'rgba(240,70,50,' + pulse + ')';
    ctx.fillRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
  }
  if ((G.mode === 'ability') && G.selected && (G.selected.cls === 'mage' || G.selected.cls === 'archer') && G.hover
      && G.targets.some(t => t.x === G.hover.x && t.y === G.hover.y)) {
    ctx.fillStyle = 'rgba(240,122,53,.35)';
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (inBoard(G.hover.x + dx, G.hover.y + dy)) ctx.fillRect((G.hover.x + dx) * TILE + 1, (G.hover.y + dy) * TILE + 1, TILE - 2, TILE - 2);
    }
  }
  if (G.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(G.hover.x * TILE + 2, G.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
  const sorted = G.units.filter(u => !u.dead).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(u, time);
  if (G.selected && !G.selected.dead) {
    const u = G.selected;
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(u.px * TILE + 40, u.py * TILE + 67, 27, 10, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    const bobY = Math.sin(time / 260) * 4;
    ctx.beginPath();
    ctx.moveTo(u.px * TILE + 40, u.py * TILE - 14 + bobY);
    ctx.lineTo(u.px * TILE + 31, u.py * TILE - 28 + bobY);
    ctx.lineTo(u.px * TILE + 49, u.py * TILE - 28 + bobY);
    ctx.closePath(); ctx.fill();
  }
  // projectiles
  G.projectiles = G.projectiles.filter(p => p.t <= 1);
  for (const p of G.projectiles) {
    p.t += 0.09;
    const x = (p.x0 + (p.x1 - p.x0) * p.t) * TILE + 40;
    const y = (p.y0 + (p.y1 - p.y0) * p.t) * TILE + 34 - Math.sin(p.t * Math.PI) * 34;
    if (p.kind === 'bolt') {
      const grad = ctx.createRadialGradient(x, y, 1, x, y, 15);
      grad.addColorStop(0, '#fff2c4'); grad.addColorStop(0.5, '#f07a35'); grad.addColorStop(1, 'rgba(240,80,30,0)');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3;
      const ang = Math.atan2((p.y1 - p.y0), (p.x1 - p.x0));
      ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * 13, y - Math.sin(ang) * 13); ctx.lineTo(x, y); ctx.stroke();
    }
  }
  // particles + floaters
  G.particles = G.particles.filter(p => p.t < 1);
  for (const p of G.particles) {
    p.t += 0.035; p.x += p.vx; p.y += p.vy; p.vy += 0.09;
    ctx.globalAlpha = 1 - p.t; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.4 * (1 - p.t) + 1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  G.floaters = G.floaters.filter(f => f.t < 1);
  ctx.font = 'bold 21px Georgia, serif'; ctx.textAlign = 'center';
  for (const f of G.floaters) {
    f.t += 0.018;
    const x = f.x * TILE + 40, y = f.y * TILE + 6 - f.t * 42;
    ctx.globalAlpha = 1 - f.t * f.t;
    ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 4; ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/* ---------- side panel ---------- */
function unitCard(u) {
  if (!u) return '<h3>No unit selected</h3><div class="sub">Click a hero — or any enemy to inspect it.</div>';
  const c = CLASSES[u.cls];
  const t = terrainAt(u.x, u.y);
  const status = [
    u.shield ? '🛡 shield ' + u.shield : '', u.burn ? '🔥 burning' : '',
    u.poison ? '☠ poisoned' : '', u.stun ? '💫 stunned' : '',
    u.side === 'hero' && u.acted ? '✓ acted' : '',
  ].filter(Boolean).join(' · ');
  return '<h3>' + c.icon + ' ' + u.name + '</h3>'
    + '<div class="sub">' + c.label + ' · ' + (u.side === 'hero' ? 'your banner' : 'enemy') + ' · on ' + t.name
    + (t.def ? ' (+' + t.def + ' def)' : '') + '</div>'
    + '<div class="hpbar' + (u.hp / u.maxHp <= 0.3 ? ' low' : '') + '"><i style="width:' + (u.hp / u.maxHp * 100) + '%"></i></div>'
    + '<div class="stat-grid">'
    + '<div><span>HP</span> ' + u.hp + '/' + u.maxHp + '</div>'
    + '<div><span>ATK</span> ' + u.atk + '</div>'
    + '<div><span>DEF</span> ' + u.def + '</div>'
    + '<div><span>MOV</span> ' + u.mov + '</div>'
    + '<div><span>RNG</span> ' + rangeOf(u).join('–') + '</div>'
    + '<div><span>CRIT</span> ' + u.crit + '%</div>'
    + (c.ability ? '<div style="grid-column:span 2"><span>ABILITY</span> ' + c.ability.name + (u.cd ? ' (' + u.cd + ')' : ' ✓') + '</div>' : '')
    + '</div><div class="status-line">' + status + '</div>';
}
function refreshForecast() {
  const box = $('forecast');
  const u = G && G.selected;
  if (!u || !G.hover || (G.mode !== 'attack' && G.mode !== 'ability')) { box.className = ''; box.innerHTML = ''; return; }
  const foe = unitAt(G.hover.x, G.hover.y);
  if (!foe || foe.side !== 'foe' || !G.targets.some(t => t.x === foe.x && t.y === foe.y)) {
    box.className = ''; box.innerHTML = ''; return;
  }
  const f = forecast(u, foe);
  box.className = 'show';
  box.innerHTML = '<h4>⚔ ' + u.name + ' → ' + foe.name + '</h4>'
    + '<div class="row"><span>Damage</span><b>' + f.dmg + (f.dmg >= foe.hp + foe.shield ? ' ☠ lethal' : '') + '</b></div>'
    + '<div class="row"><span>Hit chance</span><b>' + f.hit + '%</b></div>'
    + '<div class="row"><span>Critical</span><b>' + f.crit + '%</b></div>'
    + '<div class="row"><span>Counterattack</span><b>' + (f.counter ? f.counter + ' dmg' : 'none') + '</b></div>';
}
function refresh() {
  if (!G) return;
  $('turn-label').textContent = G.over ? 'Battle over'
    : 'Turn ' + G.turn + ' · ' + (G.phase === 'player' ? 'Your move' : 'Enemy move')
    + ' · ' + alive('hero').length + ' heroes vs ' + alive('foe').length + ' foes';
  const shown = G.selected || G.inspect || null;
  $('unit-card').innerHTML = unitCard(shown);
  const u = G.selected;
  const canAct = u && G.phase === 'player' && !G.busy && !u.acted;
  const atkTargets = canAct ? targetsFrom(u, u.x, u.y, rangeOf(u), 'foe').length : 0;
  const ability = u && CLASSES[u.cls].ability;
  $('actions').innerHTML = canAct
    ? '<button id="act-attack" class="' + (G.mode === 'attack' ? 'armed' : '') + '"' + (atkTargets ? '' : ' disabled') + '>⚔ Attack'
      + '<small>' + (atkTargets ? atkTargets + ' foe(s) in range ' + rangeOf(u).join('–') + ' — click a red tile' : 'No foe in range ' + rangeOf(u).join('–')) + '</small></button>'
      + '<button id="act-ability" class="' + (G.mode === 'ability' ? 'armed' : '') + '"' + (u.cd ? ' disabled' : '') + '>✦ ' + ability.name
      + '<small>' + (u.cd ? 'Ready in ' + u.cd + ' turn(s)' : ability.desc) + '</small></button>'
      + '<button id="act-wait">⏳ Wait<small>End ' + u.name + '\'s turn here</small></button>'
    : '';
  if (canAct) {
    $('act-attack').onclick = () => armMode('attack');
    $('act-ability').onclick = () => armMode('ability');
    $('act-wait').onclick = () => finishUnit(u);
  }
  $('undo-btn').disabled = !(G.undo && u && G.undo.unit === u && !G.busy);
  $('end-btn').disabled = G.phase !== 'player' || G.busy || G.over;
  const ready = alive('hero').filter(h => !h.acted).length;
  $('hint').textContent = G.over ? 'The battle is decided.'
    : G.phase === 'enemy' ? 'The enemy commander is moving… watch the red banners.'
    : !u ? 'Select a blue unit (' + ready + ' ready). Tab cycles, E ends the turn.'
    : G.mode === 'attack' ? 'Click a highlighted foe to strike. Hover shows the forecast.'
    : G.mode === 'ability' ? 'Choose a target tile for ' + ability.name + '.'
    : !u.moved ? u.name + ' can move to any glowing tile — or click Attack / Ability to act from here.'
    : u.name + ' has moved. Attack, use ' + ability.name + ', Wait, or Undo the move.';
  refreshForecast();
}
$('undo-btn').onclick = () => {
  if (!G.undo || G.busy) return;
  const u = G.undo.unit;
  u.x = u.px = G.undo.x; u.y = u.py = G.undo.y; u.moved = false;
  G.undo = null; select(u);
};
$('end-btn').onclick = () => endPlayerTurn();
$('sound-btn').onclick = () => { soundOn = !soundOn; $('sound-btn').textContent = soundOn ? '🔊 Sound' : '🔇 Muted'; };
$('restart-btn').onclick = () => { $('overlay').classList.add('hidden'); newGame(G ? G.chapter : 0); };
$('help-btn').onclick = () => showOverlay('help');

/* ---------- chapter endings ---------- */
function stars() {
  const heroesLeft = alive('hero').length;
  return 1 + (heroesLeft >= 4 ? 1 : 0) + (G.turn <= 7 ? 1 : 0);
}
function showOverlay(kind, extra) {
  const ov = $('overlay');
  ov.classList.remove('hidden');
  const card = ov.querySelector('.panel-card');
  if (kind === 'help') {
    card.innerHTML = '<div class="crest">⚑</div><h1 style="font-size:34px">How to command</h1>'
      + '<p class="howto" style="font-size:15px;text-align:left">'
      + '1. Click a hero: glowing tiles are where it can move (forests and hills cost 2, rivers and peaks block).<br>'
      + '2. After moving, Attack, use its Ability, or Wait. Undo takes the move back before it acts.<br>'
      + '3. Hover a foe while targeting to see damage, hit chance and the counterattack coming back.<br>'
      + '4. Terrain matters: forest +2 defence and evasion, hill +1 defence and +1 range for archers and mages, fort +2 defence and heals 4 each turn.<br>'
      + '5. Abilities recharge over turns. Fire burns, venom poisons, the cleric mends, the knight shields.<br>'
      + '6. The enemy scores every tile it can reach — it hunts your mage and cleric and avoids suicidal counters. Bait it onto open ground.<br>'
      + 'Keys: Tab next hero · E end turn · Esc cancel.</p>'
      + '<button id="start-btn">Back to battle ▸</button>';
    $('start-btn').onclick = () => ov.classList.add('hidden');
    return;
  }
  if (kind === 'won') {
    const last = G.chapter >= CHAPTERS.length - 1;
    card.innerHTML = '<div class="crest">🏆</div><h1>' + (last ? 'The banner stands!' : 'Victory!') + '</h1>'
      + '<p class="tagline">' + '★'.repeat(stars()) + '☆'.repeat(3 - stars()) + '<br>'
      + (last ? 'The Warlord has fallen and the ford, the pines and the fort fly the Ember Banner. Campaign complete in '
              : CHAPTERS[G.chapter].title + ' is yours — won in ')
      + G.turn + ' turns with ' + alive('hero').length + ' heroes standing.</p>'
      + '<div style="height:14px"></div><button id="start-btn">'
      + (last ? 'Play again ▸' : 'March to ' + CHAPTERS[G.chapter + 1].title.split('·')[0].trim() + ' ▸') + '</button>';
    $('start-btn').onclick = () => {
      ov.classList.add('hidden');
      if (last) { newGame(0); return; }
      const carry = {};
      for (const h of G.units) if (h.side === 'hero') carry[h.cls] = h.dead ? h.maxHp * 0.35 : h.hp;
      newGame(G.chapter + 1, carry);
    };
    return;
  }
  card.innerHTML = '<div class="crest">💀</div><h1>The banner falls</h1>'
    + '<p class="tagline">' + extra + '<br>Hold the forests and hills, keep Wren and Ilse behind Branna, and let the fort mend your wounded.</p>'
    + '<div style="height:14px"></div><button id="start-btn">Try the chapter again ▸</button>';
  $('start-btn').onclick = () => { ov.classList.add('hidden'); newGame(G.chapter); };
}
function chapterWon() {
  G.over = true; G.selected = null; G.targets = []; G.reachable.clear();
  log('🏆 Victory in ' + G.turn + ' turns!', 'good');
  sfx('win'); refresh();
  setTimeout(() => showOverlay('won'), 900);
}
function campaignLost() {
  G.over = true; G.selected = null; G.targets = []; G.reachable.clear();
  log('💀 All heroes have fallen.', 'bad');
  sfx('lose'); refresh();
  setTimeout(() => showOverlay('lost', 'Your five heroes lie where they stood.'), 900);
}

/* ---------- boot, roster portraits, screenshot scenes ---------- */
function portrait(cls) {
  // A small hooded-figure portrait in the class colour, drawn the same way
  // the board draws its units.
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const clsDef = CLASSES[cls];
  g.fillStyle = '#476b33'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,.3)';
  g.beginPath(); g.ellipse(32, 58, 18, 5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = clsDef.cloak;
  g.beginPath(); g.moveTo(32, 22); g.quadraticCurveTo(50, 30, 47, 58); g.lineTo(17, 58);
  g.quadraticCurveTo(14, 30, 32, 22); g.fill();
  g.fillStyle = '#eec39a'; g.beginPath(); g.arc(32, 16, 11, 0, Math.PI * 2); g.fill();
  g.fillStyle = clsDef.cloak;
  g.beginPath(); g.moveTo(20, 15); g.lineTo(32, -4); g.lineTo(44, 15); g.closePath(); g.fill();
  g.fillStyle = '#26303a'; g.fillRect(27, 15, 3, 3); g.fillRect(34, 15, 3, 3);
  g.font = '16px serif'; g.textAlign = 'center'; g.fillText(clsDef.icon, 32, 44);
  return c;
}
function buildRoster() {
  $('roster').innerHTML = '';
  for (const cls of HERO_ORDER) {
    const fig = document.createElement('figure');
    fig.appendChild(portrait(cls));
    const cap = document.createElement('figcaption');
    cap.innerHTML = '<b>' + HERO_NAMES[cls] + '</b><br>' + CLASSES[cls].label + ' · ' + CLASSES[cls].ability.name;
    fig.appendChild(cap);
    $('roster').appendChild(fig);
  }
}
document.querySelectorAll('.diff-row button').forEach(b => {
  b.onclick = () => {
    difficulty = b.dataset.diff;
    document.querySelectorAll('.diff-row button').forEach(x => x.classList.toggle('on', x === b));
    newGame(0);
  };
});
$('start-btn').onclick = () => { $('overlay').classList.add('hidden'); sfx('turn'); };

newGame(0);
buildRoster();
requestAnimationFrame(draw);

/* Deep-link scenes (also used for the entry screenshots):
   #battle starts chapter I with the knight selected;
   #clash stages a mid-battle fireball about to land. */
(function scene() {
  const hash = location.hash;
  if (hash === '#battle') {
    $('overlay').classList.add('hidden');
    select(G.units.find(u => u.cls === 'knight'));
    G.hover = { x: 4, y: 4 };
    refresh();
  } else if (hash === '#clash') {
    newGame(1);
    $('overlay').classList.add('hidden');
    G.turn = 4;
    const mage = G.units.find(u => u.cls === 'mage');
    mage.x = mage.px = 6; mage.y = mage.py = 4; mage.moved = true;
    const knight = G.units.find(u => u.cls === 'knight');
    knight.x = knight.px = 7; knight.y = knight.py = 5; knight.hp = 21; knight.shield = 6;
    const archer = G.units.find(u => u.cls === 'archer');
    archer.x = archer.px = 5; archer.y = archer.py = 6;
    const brute = G.units.find(u => u.cls === 'brute');
    brute.hp = 19; brute.burn = 1;
    const wraith = G.units.find(u => u.cls === 'wraith');
    wraith.hp = 13;
    log('Ilse raises her staff — the pines are about to burn.', 'sys');
    select(mage);
    G.mode = 'ability';
    G.targets = tilesInRange(mage, abilityRange(mage));
    G.hover = { x: brute.x, y: brute.y };
    refresh();
  }
})();
