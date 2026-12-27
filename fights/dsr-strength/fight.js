// Dragonsong's Reprise (Ultimate), phase 2 - Strength of the Ward, from its castbar through the tower soaks.
//
// Cast times come from cactbot's timeline, AoE sizes from BossMod's action notes, and spawn spots from
// Thordinnx, a phase 2 sim built from recorded pulls. docs/dsr-strength-accuracy.md lists what is
// sourced and what is an estimate ("est" below).
import { bearing, facing, dist } from '../../shared/geometry.js';

const S = 1; // the castbar starts this long after the pull button

// Seconds since the pull, also used by the strat.
export const T = {
  cast: S, vanish: S + 7.1, knights: S + 8.45, charge: S + 10.6,
  rings: [16.6, 18.5, 20.4, 22.3, 24.2].map((t) => S + t),
  // Ascalon's Mercy aims and lands between the third and fourth quake rings (Patrick), 1.15s ahead of the logs.
  middle: S + 17, mercy: S + 17.55, paladins: S + 18.8, mercyLock: S + 20.55, mercyHit: S + 22.15,
  marks: S + 23.7, wall: S + 24.45, towersUp: S + 25.4, rage: S + 27, tethers: S + 28,
  leaps: S + 32.6, puddles: S + 32.7, bash: S + 33, rageHit: S + 33.1, dance: S + 35.1, towers: S + 36.4, end: S + 40,
};

export const NON_TANKS = ['H1', 'H2', 'M1', 'M2', 'R1', 'R2'];
const GROUP_1 = ['T1', 'H1', 'M1', 'R1'];
export const DRAGOONS = [['ignasse', 'Ser Ignasse'], ['vellguine', 'Ser Vellguine'], ['paulecrain', 'Ser Paulecrain']];

// Bearings from Thordan's landing spot. Outer puddles sit between the wall spots, inner ones in front of them.
export const PUDDLES = [[18, 45], [18, 135], [18, 225], [18, 315], [8.5, 0], [8.5, 90], [8.5, 180], [8.5, 270]];
export const TOWERS = [[12, -90], [12, -45], [12, 0], [12, 45], [12, 90], [12, 180]];
const PALADIN = [10, 120];

function roll(rng) {
  // Four lines run through the middle. Three get a dragoon at one end; the fourth is safe.
  const safe = rng.pick([0, 1, 2, 3]) * 45;
  const divers = rng.shuffle(NON_TANKS).slice(0, 3);
  const others = NON_TANKS.filter((s) => !divers.includes(s));
  const seeds = rng.shuffle(others);
  return {
    safe,
    dragoons: rng.shuffle([0, 45, 90, 135].filter((b) => b !== safe).map((b) => b + (rng.flip() ? 180 : 0))),
    guerrique: rng.pick([0, 90, 180, 270]),
    thordan: rng.pick([0, 45, 90, 135, 180, 225, 270, 315]),
    divers, others,
    seeds: { left: seeds[0], right: seeds[1] },
    rageOn: rng.pick(others),
    paladins: rng.shuffle([['adelphel', 'Ser Adelphel'], ['janlenoux', 'Ser Janlenoux']]),
  };
}

const inward = ([x, z]) => ({ x, z, f: facing(x, z) });

function timeline(v) {
  const L = [];
  const add = (t, entry) => L.push({ t, ...entry });
  const rel = ([r, b]) => bearing(r, v.thordan + b);
  const appear = (t, id, name, model, at, anim) => add(t, { do: 'enemy', id, name, model, ...inward(at), anim, blink: true });

  add(T.cast, { do: 'cast', name: 'Strength of the Ward', dur: 4 });
  add(T.cast, { do: 'boss', anim: 'raise' });
  add(T.cast + 4, { do: 'boss', anim: 'idle' });
  add(T.vanish, { do: 'boss', targetable: false, hidden: true, blink: true });

  // ---- Spiral Thrust, Lightning Storm and the first Heavy Impact ring --------------------------
  DRAGOONS.forEach(([id, name], i) => {
    const from = bearing(22, v.dragoons[i]);
    appear(T.knights, id, name, 'dragoon', from, 'crouch');
    add(T.charge, { do: 'cast', who: id, name: 'Spiral Thrust', dur: 6 });
    add(T.rings[0], {
      do: 'hit', name: 'Spiral Thrust', dmg: 999, kind: 'phys', style: 'thrust', warn: 6,
      shape: { k: 'rect', x: 0, z: 0, w: 16, h: 52, rot: (-v.dragoons[i] * Math.PI) / 180 },
    });
    const [x, z] = bearing(22, v.dragoons[i] + 180);
    add(T.rings[0], { do: 'enemy', id, x, z, glide: 0.4, anim: 'dash' });
  });
  add(T.charge, { do: 'cast', name: 'Lightning Storm', dur: 5.7 });
  add(T.rings[0], {
    do: 'hit', name: 'Lightning Storm', select: 'all', shape: { k: 'circle', r: 5 }, dmg: 45, kind: 'magic', lightning: true, style: 'storm',
    inflict: [{ id: 'lightningdown', dur: 4 }], // est. duration
  });
  add(T.rings[0] + 2.85, { do: 'leave', ids: DRAGOONS.map(([id]) => id) });

  // ---- Heavy Impact: five rings, each starting where the last one ended -------------------------
  const quake = bearing(7, v.guerrique);
  appear(T.knights, 'guerrique', 'Ser Guerrique', 'axe', quake, 'raise');
  add(T.charge, { do: 'cast', who: 'guerrique', name: 'Heavy Impact', dur: 4.3 });
  add(T.charge + 4.3, { do: 'enemy', id: 'guerrique', anim: 'slam' });
  T.rings.forEach((at, i) => {
    const [x, z] = quake;
    add(at, {
      do: 'hit', name: 'Heavy Impact', dmg: 75, kind: 'phys', avoidable: true, style: 'quake', warn: 1.9,
      shape: i ? { k: 'donut', x, z, ri: 6 * i, ro: 6 * (i + 1) } : { k: 'circle', x, z, r: 6 },
      inflict: [{ id: 'stun', dur: 3 }], // est. duration
    });
  });
  add(T.rings[4] + 0.7, { do: 'leave', ids: ['guerrique'] });

  // ---- Ascalon's Mercy Concealed: aimed when the castbar ends, lands 1.6s later -----------------
  add(T.middle, { do: 'boss', x: 0, z: 0, f: Math.PI, hidden: false, blink: true, anim: 'idle' });
  add(T.mercy, { do: 'cast', name: "Ascalon's Mercy Concealed", dur: 3 });
  add(T.mercy, { do: 'boss', anim: 'mercy' });
  add(T.mercyLock, { do: 'boss', anim: 'swing' });
  add(T.mercyLock, {
    do: 'hit', name: "Ascalon's Mercy Concealed", select: 'all', cone: { r: 50, a: Math.PI / 6 }, lock: T.mercyHit - T.mercyLock,
    dmg: 999, kind: 'magic', style: 'mercy',
  });

  // ---- The knights for the second half ----------------------------------------------------------
  const sides = ['left', 'right'];
  v.paladins.forEach(([id, name], i) => appear(T.paladins, id, name, 'paladin', rel([PALADIN[0], (i ? 1 : -1) * PALADIN[1]]), 'guard'));
  appear(T.paladins, 'hermenost', 'Ser Hermenost', 'axe', rel([23, 180]), 'idle');
  appear(T.paladins, 'grinnaux', 'Ser Grinnaux', 'axe', rel([23, 150]), 'idle'); // est. spot

  for (const slot of v.divers) add(T.marks, { do: 'fx', fx: 'leapmark', dur: T.leaps - T.marks, slot });
  add(T.marks, { do: 'cast', who: 'grinnaux', name: 'Dimensional Collapse', dur: 8 });
  add(T.marks, { do: 'enemy', id: 'grinnaux', anim: 'raise' });
  for (const p of PUDDLES) {
    const [x, z] = rel(p);
    add(T.marks, { do: 'fx', fx: 'puddle', dur: T.puddles - T.marks, x, z, from: 3, to: 9 });
    add(T.puddles, {
      do: 'hit', name: 'Dimensional Collapse', shape: { k: 'circle', x, z, r: 9 }, dmg: 80, kind: 'magic', avoidable: true, style: 'collapse', warn: 9,
      inflict: [{ id: 'heavy', dur: 10 }], // est. duration
    });
  }

  add(T.marks + 0.2, { do: 'boss', hidden: true, blink: true, anim: 'idle' });
  const [wx, wz] = rel([23, 0]);
  add(T.wall, { do: 'boss', x: wx, z: wz, f: facing(wx, wz), hidden: false, blink: true });

  add(T.towersUp, { do: 'cast', who: 'hermenost', name: 'Conviction', dur: 8.2 });
  add(T.towersUp, { do: 'enemy', id: 'hermenost', anim: 'raise' });
  for (const p of TOWERS) {
    const [x, z] = rel(p);
    add(T.towersUp, { do: 'fx', fx: 'tower', dur: T.towers - T.towersUp, x, z, r: 3 });
    add(T.towers, {
      do: 'hit', name: 'Conviction', shape: { k: 'circle', x, z, r: 3 }, dmg: 6, kind: 'magic', style: 'tower', warn: 0.1,
      empty: {
        after: 2,
        hit: { name: 'Eternal Conviction', dmg: 140, tanks: 65, kind: 'magic', style: 'eternal', inflict: [{ id: 'damagedown', dur: 30 }, { id: 'paralysis', dur: 10 }] },
      },
    });
  }

  add(T.rage, { do: 'cast', name: "The Dragon's Rage", dur: 4.7 });
  add(T.rage, { do: 'boss', anim: 'mercy' });
  sides.forEach((side, i) => {
    const [id] = v.paladins[i];
    add(T.tethers, { do: 'tether', id: side, from: id, to: v.seeds[side] });
    // The longer the tether, the weaker the hit. Distances and curve are est.
    add(T.bash, {
      do: 'hit', name: 'Holy Shield Bash', select: { tether: side }, from: id, line: 8, toTarget: true, charge: 0.25,
      dmg: 40, falloff: { near: 8, far: 20, dmg: 180 }, others: 60, nonTanks: 999, kind: 'phys', style: 'bash', inflict: [{ id: 'downed', dur: 4 }],
    });
    for (let n = 0; n < 3; n++) {
      add(T.dance + n * 0.5, {
        do: 'hit', name: 'Holy Bladedance', from: id, cone: { r: 16, a: Math.PI / 2 }, dmg: 12, nonTanks: 999, kind: 'phys', style: 'dance',
      });
    }
    add(T.dance - 0.2, { do: 'enemy', id, anim: 'swing' });
  });

  add(T.leaps, {
    do: 'hit', name: 'Skyward Leap', select: v.divers, shape: { k: 'circle', r: 24 }, dmg: 70, kind: 'magic', style: 'leap', dive: 'drop',
    inflict: [{ id: 'physvuln', dur: 6 }, { id: 'magvuln', dur: 6 }], // est. duration
    arrive: DRAGOONS.map(([id, name]) => ({ id, name, model: 'dragoon', anim: 'land', f: 0 })),
  });
  // Five people share this: the three without a marker and both tanks.
  add(T.rageHit, { do: 'boss', anim: 'swing' });
  add(T.rageHit, { do: 'hit', name: "The Dragon's Rage", select: [v.rageOn], shape: { k: 'circle', r: 8 }, dmg: 225, split: true, tankShare: 0.4, kind: 'magic', style: 'rage' });

  add(T.end, { do: 'end' });
  return L;
}

/** Everything already on the field when starting from the second half. */
function secondHalf(v) {
  const rel = ([r, b]) => bearing(r, v.thordan + b);
  return [
    { do: 'boss', x: 0, z: 0, f: Math.PI, targetable: false, anim: 'swing' },
    { do: 'enemy', id: 'guerrique', name: 'Ser Guerrique', model: 'axe', ...inward(bearing(7, v.guerrique)), anim: 'slam' },
    ...v.paladins.map(([id, name], i) => ({ do: 'enemy', id, name, model: 'paladin', ...inward(rel([PALADIN[0], (i ? 1 : -1) * PALADIN[1]])), anim: 'guard' })),
    { do: 'enemy', id: 'hermenost', name: 'Ser Hermenost', model: 'axe', ...inward(rel([23, 180])) },
    { do: 'enemy', id: 'grinnaux', name: 'Ser Grinnaux', model: 'axe', ...inward(rel([23, 150])) },
  ];
}

const groupEnd = (v, p) => v.safe + (GROUP_1.includes(p.slot) ? 180 : 0);
const compassGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

const frames = {
  /** [east, south] in yalms from the middle. */
  arena: (_v, p) => p,
  /** [yalms out, degrees clockwise] from your group's end of the safe line. */
  wedge: (v, [r, b], { player }) => bearing(r, groupEnd(v, player) + b),
  /** [yalms out, degrees clockwise] with Thordan's wall spot as north. */
  thordan: (v, [r, b]) => bearing(r, v.thordan + b),
  /**
   * [side, share, r, b]: stand that share of the way along the tether from the left (-1) or right (1)
   * paladin to whoever holds it. Once you hold one, or before they are out, use the line to the stack and
   * then the spot [r, b] from Thordan.
   */
  tether: (v, [side, share, r, b], { sim, player }) => {
    if (sim.tethers.some((t) => t.to === player.slot)) return bearing(r, v.thordan + b);
    const [px, pz] = bearing(PALADIN[0], v.thordan + side * PALADIN[1]);
    const t = sim.tethers.find((x) => x.id === (side < 0 ? 'left' : 'right'));
    const holder = t && sim.player(t.to);
    // Someone who has reached the other tank's job keeps it; otherwise go and take it off them.
    const [hx, hz] = holder ? [holder.x, holder.z] : bearing(19.3, v.thordan);
    const k = Math.min(share, Math.max(0.12, (dist(px, pz, hx, hz) - 1.5) / (dist(px, pz, hx, hz) || 1)));
    return [px + (hx - px) * k, pz + (hz - pz) * k];
  },
};

/**
 * What a strat may key spots on: `kind` T, H, M or R; `near` 0 to 4, how many eighths of the arena separate
 * Ser Guerrique from your group's end; `mark` leap, stack or tank; `place` the spot the strat's split gave you.
 */
function tags(v, p, sim) {
  const mark = v.divers.includes(p.slot) ? 'leap' : v.others.includes(p.slot) ? 'stack' : 'tank';
  return { kind: p.slot[0], near: compassGap(v.guerrique, groupEnd(v, p)) / 45, mark, place: mark === 'tank' ? p.slot : sim.places[p.slot] };
}

export default {
  id: 'dsr-strength',
  name: 'DSR: Strength of the Ward',
  boss: 'King Thordan',
  model: 'thordan',
  arena: { shape: 'circle', half: 21, wall: 'the death wall', look: 'cathedral' },
  bossStart: { f: Math.PI, faceAggro: false },
  checkpoints: [
    { id: 'pull', name: 'Strength of the Ward (start)', t: 0 },
    { id: 'wall', name: 'Thordan at the wall', t: T.marks - 0.3, setup: secondHalf },
  ],
  roll, timeline, frames, tags,
};
