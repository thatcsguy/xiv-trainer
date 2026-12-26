// AAC Light-heavyweight M4 (Savage) - Wicked Thunder, pull to Ion Cluster.
//
// `roll` picks everything random once per pull. `timeline` turns that into a flat list of timed
// entries. Nothing here moves players or knows about any strat.
//
// Times and sizes marked "est" are estimates that still need checking against a real pull.
import { quarterTurn } from '../../shared/geometry.js';

const HALF = 20;
const PHYS_VULN = { id: 'physvuln', dur: 12 };
const MAGIC_VULN = { id: 'magvuln', dur: 5 };

// Section start times, also used by the strat.
export const T = {
  flight: 18, hunt: 30, narrow: 47, zeus2: 72, edge1: 84, edge2: 131, condenser: 135,
  cage1: 157, stars1: 101, stars2: 158, cage2: 177, bolt: 181, end: 194,
};
export const DANCE_HITS = [57.5, 61, 64.5, 68]; // est: 3.5s apart

const lane = (x, w) => ({ k: 'rect', x, z: 0, w, h: 2 * HALF });
const row = (z, h) => ({ k: 'rect', x: 0, z, w: 2 * HALF, h });
const square = (x, z, size) => ({ k: 'rect', x, z, w: size, h: size });

const LANES = [-16, -8, 0, 8, 16];            // est: 5 wing beams, 8y apart
const CORNERS = { NW: [-15, -15], NE: [15, -15], SW: [-15, 15], SE: [15, 15] };

// Lightning Cage, drawn with the safe tile to the north. X = hit.
// est: guides agree on the safe tiles the strat uses, the rest of the pattern is a placeholder.
export const CAGE = [
  'XX.XX',
  '..X..',
  'X.X.X',
  '.X.X.',
  '.XXX.',
];
const cageTiles = (turns) => {
  const out = [];
  CAGE.forEach((line, r) => [...line].forEach((c, col) => {
    if (c === 'X') out.push(quarterTurn([(col - 2) * 8, (r - 2) * 8], turns));
  }));
  return out;
};

/** Row n (0 = north) is 10y tall; `half` 0 means its upper half gets hit. */
const hitZ = (n, half) => -15 + n * 10 + (half ? 2.5 : -2.5);

/** Centre of each row's safe band, nudged apart where two safe bands touch. */
function safeBands(halves) {
  return halves.map((h, n) => {
    const z = hitZ(n, 1 - h);
    if (h === 0 && halves[n + 1] === 1) return z - 1.6;
    if (h === 1 && halves[n - 1] === 0) return z + 1.6;
    return z;
  });
}

function roll(rng) {
  const halves = () => [0, 1, 2, 3].map(() => (rng.flip() ? 1 : 0));

  // Electrope Edge 1: three volleys, each hitting one west and one east mine.
  const west = rng.flip() ? ['NW', 'SW'] : ['SW', 'NW'];
  const east = [rng.pick(['NE', 'SE'])];
  east.push(east[0] === 'NE' ? 'SE' : 'NE', rng.pick(['NE', 'SE']));
  const volleys = [[west[0], east[0]], [west[0], east[1]], [west[1], east[2]]];
  const zaps = { NW: 0, NE: 0, SW: 0, SE: 0 };
  volleys.flat().forEach((m) => { zaps[m]++; });
  const cleave1 = rng.pick(['west', 'east']);
  const safeQuad = Object.keys(zaps).find((m) => zaps[m] === 1 && m[1] === (cleave1 === 'west' ? 'E' : 'W'));

  // Electrope Edge 2: in each group of four, two short (2 and 3 zaps) and two long (1 and 2 zaps).
  const cond = {};
  for (const group of [['T1', 'T2', 'H1', 'H2'], ['M1', 'M2', 'R1', 'R2']]) {
    const [a, b, c, d] = rng.shuffle(group);
    cond[a] = { len: 'short', n: 2 };
    cond[b] = { len: 'short', n: 3 };
    cond[c] = { len: 'long', n: 1 };
    cond[d] = { len: 'long', n: 2 };
  }

  return {
    rows1: halves(), rows2: halves(),
    burst: rng.pick(['inner', 'outer']),
    huntRole: rng.pick(['sup', 'dps']),
    huntBait: rng.pick(['closest', 'farthest']),
    dance: rng.pick(['narrowing', 'widening']),
    danceBait: rng.pick(['closest', 'farthest']),
    volleys, zaps, cleave1, safeQuad,
    starRole: rng.pick(['sup', 'dps']),
    stars1: rng.pick(['spread', 'pairs']),
    cond, zapOrder: zapVolleys(cond, rng),
    cage1: Math.floor(rng.next() * 4), cage2: Math.floor(rng.next() * 4),
    cleave2: rng.pick(['west', 'east']),
    stars2: rng.pick(['spread', 'pairs']),
    boltTarget: rng.pick(['H1', 'H2']),
  };
}

/** Split 16 zaps into 4 volleys of 4 different players. */
function zapVolleys(cond, rng) {
  const left = Object.fromEntries(Object.entries(cond).map(([s, c]) => [s, c.n]));
  const out = [];
  for (let v = 0; v < 4; v++) {
    const order = rng.shuffle(Object.keys(left)).sort((a, b) => left[b] - left[a]);
    const hit = order.slice(0, 4);
    hit.forEach((s) => { left[s]--; });
    out.push(hit);
  }
  return rng.shuffle(out);
}

function timeline(v) {
  const L = [];
  const add = (t, entry) => L.push({ t, ...entry });
  const cast = (t, name, dur, anim) => {
    add(t, { do: 'cast', name, dur });
    if (anim) add(t, { do: 'boss', anim });
  };
  const zeus = (t) => {
    cast(t, 'Wrath of Zeus', 5, 'raidwide');
    add(t + 5, { do: 'hit', name: 'Wrath of Zeus', dmg: 55, kind: 'magic', style: 'raidwide' });
  };
  const batteries = (t, dur, side, halves) => halves.forEach((h, n) =>
    add(t, { do: 'fx', fx: 'battery', dur, x: side * 23, z: hitZ(n, h), dir: -side }));
  const electray = (t, halves) => halves.forEach((h, n) =>
    add(t, { do: 'hit', name: 'Electray', shape: row(hitZ(n, h), 5), dmg: 65, kind: 'magic', avoidable: true, style: 'electray' }));

  zeus(5);

  // ---- Bewitching Flight --------------------------------------------------------------------
  let t = T.flight;
  add(t, { do: 'boss', wings: true, anim: 'wings' });
  add(t + 2.5, { do: 'boss', x: 0, z: -18, f: 0, faceAggro: false, blink: true, anim: 'flight' });
  cast(t + 3, 'Bewitching Flight', 6);
  batteries(t + 3.5, 6, -1, v.rows1);
  for (const x of LANES) add(t + 4, { do: 'fx', fx: 'wingbeam', dur: 5, x });
  for (const x of LANES) {
    add(t + 9, { do: 'hit', name: 'Bewitching Flight', shape: lane(x, 5), dmg: 65, kind: 'magic', avoidable: true, style: 'flight' });
    const glows = (Math.abs(x) <= 8) === (v.burst === 'inner');
    add(t + 9, { do: 'fx', fx: 'ember', dur: T.hunt + 6.5 - (t + 9), x, hotAfter: glows ? 4 : null });
  }
  electray(t + 9, v.rows1);

  // ---- Electrifying Witch Hunt + Burst ------------------------------------------------------
  t = T.hunt;
  add(t - 1.5, { do: 'boss', x: 0, z: 0, blink: true, faceAggro: true, anim: 'idle' });
  cast(t + 0.5, 'Electrifying Witch Hunt', 6, 'hunt');
  batteries(t + 0.5, 6, 1, v.rows2);
  add(t + 0.5, { do: 'fx', fx: 'battery', dur: 6, x: 0, z: -23, dir: 0, north: true });
  electray(t + 6.5, v.rows2);
  add(t + 6.5, { do: 'hit', name: 'Electray', shape: lane(0, 5), dmg: 65, kind: 'magic', avoidable: true, style: 'electray' });
  for (const x of LANES) {
    if ((Math.abs(x) <= 8) !== (v.burst === 'inner')) continue;
    add(t + 6.5, { do: 'hit', name: 'Burst', shape: lane(x, 16), dmg: 65, kind: 'magic', avoidable: true, style: 'flight' });
  }
  add(t + 6.5, {
    do: 'hit', name: 'Electrifying Witch Hunt', select: v.huntRole, shape: { k: 'circle', r: 6 }, dive: true,
    dmg: 35, kind: 'phys', style: 'dive', inflict: [PHYS_VULN, { id: 'forked', dur: 7 }],
  });
  // Witch Hunt
  add(t + 8, { do: 'fx', fx: 'diamonds', dur: 5.2, seq: [v.huntBait] });
  cast(t + 8, 'Witch Hunt', 5, 'hunt');
  add(t + 13.2, {
    do: 'hit', name: 'Witch Hunt', select: { [v.huntBait]: 4 }, shape: { k: 'circle', r: 6 }, dive: true,
    dmg: 35, kind: 'phys', pierce: true, style: 'dive', inflict: [PHYS_VULN],
  });

  // ---- Narrowing / Widening Witch Hunt ------------------------------------------------------
  t = T.narrow;
  const narrowing = v.dance === 'narrowing';
  const other = { closest: 'farthest', farthest: 'closest' };
  const baits = [0, 1, 2, 3].map((i) => (i % 2 ? other[v.danceBait] : v.danceBait));
  cast(t, narrowing ? 'Narrowing Witch Hunt' : 'Widening Witch Hunt', 10, narrowing ? 'narrowing' : 'widening');
  add(t + 1, { do: 'fx', fx: 'diamonds', dur: DANCE_HITS[3] - t - 1, seq: baits, hits: DANCE_HITS });
  add(t + 1, { do: 'fx', fx: 'ringtell', dur: DANCE_HITS[0] - t - 1, shape: narrowing ? 'donut' : 'circle' });
  DANCE_HITS.forEach((at, i) => {
    const donut = narrowing === (i % 2 === 0);
    add(at, {
      do: 'hit', name: donut ? 'Thundering' : 'Lightning Vortex', dmg: 70, kind: 'magic', avoidable: true, style: 'vortex',
      shape: donut ? { k: 'donut', x: 0, z: 0, ri: 10, ro: 30 } : { k: 'circle', x: 0, z: 0, r: 10 },
    });
    add(at, {
      do: 'hit', name: 'Witch Hunt', select: { [baits[i]]: 2 }, shape: { k: 'circle', r: 6 }, dive: true,
      dmg: 35, kind: 'phys', pierce: true, style: 'dive', inflict: [{ ...PHYS_VULN, dur: 15 }],
    });
    add(at + 0.1, { do: 'boss', anim: i === 3 ? 'idle' : (donut ? 'widening' : 'narrowing') });
  });
  add(T.zeus2 - 2, { do: 'boss', wings: false });
  zeus(T.zeus2);

  // ---- Electrope Edge 1 ---------------------------------------------------------------------
  t = T.edge1;
  cast(t, 'Electrope Edge', 3, 'conjure');
  for (const [id, [x, z]] of Object.entries(CORNERS)) add(t + 3, { do: 'fx', fx: 'mine', dur: 24.8, mine: id, x, z });
  cast(t + 6, 'Witchgleam', 3, 'conjure');
  v.volleys.forEach((mines, i) => {
    const at = t + 9.5 + i * 2;
    add(at - 0.3, { do: 'boss', anim: 'gleam' });
    for (const id of mines) {
      const [x, z] = CORNERS[id];
      add(at, { do: 'fx', fx: 'zap', dur: 0.7, x, z });
      add(at, {
        do: 'hit', name: 'Witchgleam', dmg: 60, kind: 'magic', avoidable: true, style: 'gleam', boom: false, warn: 1.2,
        shape: { k: 'rect', x: x / 2 * 1.3, z: z / 2 * 1.3, w: 6, h: 28, rot: Math.atan2(x, z) },
      });
    }
  });
  starsAndCleave(T.stars1, v.stars1, v.cleave1, v.starRole);
  for (const [id, n] of Object.entries(v.zaps)) {
    const [x, z] = CORNERS[id];
    const big = n === 2;
    add(t + 27.8, {
      do: 'hit', name: big ? 'Spark II' : 'Spark', dmg: 999, kind: 'magic', style: 'spark',
      shape: big ? square(x / 1.5, z / 1.5, 20) : square(x, z, 10),
    });
  }

  function starsAndCleave(at, stars, cleave, pairTargets) {
    cast(at, 'Symphony Fantastique', 3, 'conjure');
    add(at + 3, { do: 'fx', fx: 'orbs', dur: 8.1, n: stars === 'spread' ? 8 : 4 });
    add(at + 3.2, { do: 'boss', f: Math.PI, faceAggro: false });
    cast(at + 3.5, 'Sidewise Spark', 7, cleave === 'west' ? 'swipeL' : 'swipeR');
    add(at + 10.5, {
      do: 'hit', name: 'Sidewise Spark', dmg: 999, kind: 'magic', style: 'cleave', warn: 4,
      shape: { k: 'rect', x: cleave === 'west' ? -10 : 10, z: 0, w: 20, h: 40 },
    });
    add(at + 11.1, stars === 'spread'
      ? { do: 'hit', name: 'Eight Star', select: 'all', shape: { k: 'circle', r: 6 }, dmg: 40, kind: 'magic', charges: true, style: 'star', inflict: [MAGIC_VULN] }
      : { do: 'hit', name: 'Four Star', select: pairTargets, shape: { k: 'circle', r: 6 }, dmg: 110, split: true, kind: 'magic', charges: true, style: 'star', inflict: [MAGIC_VULN] });
    add(at + 12, { do: 'boss', faceAggro: true, anim: 'idle' });
  }

  // ---- Wicked Jolt --------------------------------------------------------------------------
  t = 118;
  cast(t, 'Wicked Jolt', 5, 'jolt');
  add(t + 1, { do: 'fx', fx: 'busterline', dur: 7.2 });
  for (const at of [t + 5, t + 8]) {
    add(at, {
      do: 'hit', name: 'Wicked Jolt', select: 'aggro', line: 5, dmg: 60, others: 999, kind: 'magic', style: 'jolt',
      inflict: [MAGIC_VULN],
    });
  }

  // ---- Electrope Edge 2 ---------------------------------------------------------------------
  t = T.edge2;
  cast(t, 'Electrope Edge', 3, 'conjure');
  add(t + 3, { do: 'grid', n: 5 });
  for (const [slot, c] of Object.entries(v.cond)) {
    add(T.condenser, { do: 'status', select: [slot], id: 'condenser', dur: c.len === 'short' ? 22 : 42, data: { count: 0 } });
  }
  cast(t + 6, 'Witchgleam', 3, 'conjure');
  v.zapOrder.forEach((slots, i) => {
    add(t + 9 + i * 2, { do: 'boss', anim: 'gleam' });
    add(t + 9.3 + i * 2, { do: 'hit', name: 'Witchgleam', select: slots, only: true, dmg: 12, kind: 'magic', charges: true, style: 'gleam', beam: true, boom: false });
  });
  const cage = (at, turns) => {
    cast(at - 7, 'Lightning Cage', 6.5, 'cage');
    for (const [x, z] of cageTiles(turns)) {
      add(at, { do: 'hit', name: 'Lightning Cage', shape: square(x, z, 8), dmg: 75, kind: 'magic', avoidable: true, charges: true, style: 'cage', warn: 6.4, telegraph: true });
    }
  };
  cage(T.cage1, v.cage1);
  const longs = Object.keys(v.cond).filter((s) => v.cond[s].len === 'long');
  starsAndCleave(T.stars2, v.stars2, v.cleave2, longs);
  cage(T.cage2 + 0.05, v.cage2);

  // ---- Wicked Bolt, then out ----------------------------------------------------------------
  t = T.bolt;
  cast(t, 'Wicked Bolt', 5, 'raidwide');
  add(t, { do: 'fx', fx: 'stackmark', dur: 8.3, slot: v.boltTarget });
  for (let i = 0; i < 5; i++) {
    add(t + 5 + i * 0.8, { do: 'hit', name: 'Wicked Bolt', select: [v.boltTarget], shape: { k: 'circle', r: 6 }, dmg: 110, split: true, kind: 'magic', style: 'bolt' });
  }
  cast(T.end - 3, 'Ion Cluster', 4, 'raidwide');
  add(T.end, { do: 'end' });
  return L;
}

// What happens when a status runs out. `room: true` hits everyone wherever they stand.
const onExpire = {
  forked: () => ({ name: 'Forked Lightning', shape: { k: 'circle', r: 5 }, dmg: 25, others: 999, kind: 'magic', style: 'star' }),
  condenser: (s) => {
    if (s.count >= 4) return { name: 'an overcharged Electrical Condenser', room: true, dmg: 999, kind: 'magic', style: 'raidwide' };
    const size = s.count === 3 ? 40 : s.count === 2 ? 24 : 8;
    const name = s.count === 3 ? 'Spark III' : s.count === 2 ? 'Spark II' : 'Spark';
    return { name, shape: { k: 'rect', w: size, h: size }, dmg: 30, others: 999, kind: 'magic', style: 'spark' };
  },
};

// Coordinate systems a strat can place people in, so one set of spots covers every variation.
const QUAD = { NW: [-1, -1], NE: [1, -1], SW: [-1, 1], SE: [1, 1] };
const frames = {
  /** [east, south] in yalms from centre. */
  arena: (_v, p) => p,
  /** [column -1 or 1, row 0-3 from north]: the safe squares while the wing beams go off. */
  flight1: (v, [c, r]) => [c * 4, safeBands(v.rows1)[r]],
  /** The same for the second set: middle or outside depending on which embers glow. */
  flight2: (v, [c, r]) => [c * (v.burst === 'inner' ? 18.2 : 5.5), safeBands(v.rows2)[r]],
  /** [left, right] along the two arms of the safe quadrant, facing the boss from its corner. */
  quad: (v, [l, r]) => {
    const [sx, sz] = QUAD[v.safeQuad];
    return sx * sz > 0 ? [sx * r, sz * l] : [sx * l, sz * r];
  },
  /** [east, south] from the middle of the safe half in Electrope Edge 2. */
  half: (v, [x, z]) => [(v.cleave2 === 'west' ? 10 : -10) + x, z],
  /** [distance out from the boss, south] on the safe half. */
  halfOut: (v, [u, z]) => [(v.cleave2 === 'west' ? 1 : -1) * u, z],
  /** [column -2..2, row -2..2] with the cage's safe tile as north. */
  cage1: (v, p) => quarterTurn([p[0] * 8, p[1] * 8], v.cage1),
  cage2: (v, p) => quarterTurn([p[0] * 8, p[1] * 8], v.cage2),
};

/** Per-player facts a strat may key spots on. `n` counts the zap a long debuff is about to gain. */
function tags(v, p) {
  const c = v.cond[p.slot];
  return { len: c.len, n: c.len === 'long' ? c.n + 1 : c.n };
}

export default {
  id: 'm4s-p1',
  name: 'AAC Light-heavyweight M4 (Savage)',
  boss: 'Wicked Thunder',
  arena: { half: HALF, grid: 4 },
  checkpoints: [
    { id: 'pull', name: 'From the pull', t: 0 },
    { id: 'flight', name: 'Bewitching Flight', t: T.flight },
    { id: 'narrow', name: 'Narrowing / Widening', t: T.narrow, setup: [{ do: 'boss', wings: true }] },
    { id: 'edge1', name: 'Electrope Edge 1', t: T.edge1 },
    { id: 'edge2', name: 'Electrope Edge 2', t: T.edge2 },
  ],
  roll, timeline, onExpire, frames, tags,
};
