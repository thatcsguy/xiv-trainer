// Shared pieces for The Long Vigil, an original four-fight tier. Each fight is a row of mechanics that stand on
// their own, so every one of them can be practised alone. docs/the-long-vigil.md explains the design.
import { bearing } from '../../shared/geometry.js';

export const SLOT_IDS = ['T1', 'T2', 'H1', 'H2', 'M1', 'M2', 'R1', 'R2'];
export const SUP = ['T1', 'T2', 'H1', 'H2'];
export const DPS = ['M1', 'M2', 'R1', 'R2'];
export const ROLE = { sup: SUP, dps: DPS };
/** Clock spots: main tank north, off tank south, healers west and east, melee south-west and south-east, ranged north-west and north-east. */
export const CLOCK = { T1: 0, R2: 45, H2: 90, M2: 135, T2: 180, M1: 225, H1: 270, R1: 315 };
/** A tank with a melee, a healer with a ranged, on the four cardinals. */
export const PAIR = { T1: 0, M1: 0, H2: 90, R2: 90, T2: 180, M2: 180, H1: 270, R1: 270 };
export const LINEUP = { T1: [0, -5], T2: [3.5, -4], M1: [-4, 3], M2: [4, 3], H1: [-6, 6], H2: [6, 6], R1: [-8, 1], R2: [8, 1] };
/** Waymarks: letters on the cardinals, numbers on the intercardinals, clockwise from the north-west. */
export const MARKS = Object.fromEntries([['A', 0], ['B', 90], ['C', 180], ['D', 270], ['1', 315], ['2', 45], ['3', 135], ['4', 225]].map(([m, d]) => [m, bearing(12, d)]));

export const COMPASS = { 0: 'north', 45: 'north-east', 90: 'east', 135: 'south-east', 180: 'south', 225: 'south-west', 270: 'west', 315: 'north-west' };
export const norm = (deg) => ((deg % 360) + 360) % 360;
export const way = (deg) => COMPASS[norm(deg)];

/** Facing, in radians, for a compass bearing. */
export const face = (deg) => Math.PI - (deg * Math.PI) / 180;
/** The half of the arena on a compass bearing. */
export const half = (deg, reach = 20) => { const [x, z] = bearing(reach / 2, deg); return { k: 'rect', x, z, w: 2 * reach, h: reach, rot: face(deg) }; };
/** The same on a round arena. */
export const halfDisc = (deg, r = 20) => ({ k: 'cone', x: 0, z: 0, r, f: face(deg), a: Math.PI });
/** A spot described while looking at the boss from a safe side: how far to your right, how far back from the middle. */
export const facingBoss = (safe, [right, back]) => {
  const [a, b] = bearing(back, safe);
  const [c, d] = bearing(right, safe - 90);
  return [a + c, b + d];
};
export const role = (slot) => (SUP.includes(slot) ? 'sup' : 'dps');
export const other = (r) => (r === 'sup' ? 'dps' : 'sup');
/** n bearings in a row, never the same one twice running. */
export function walk(rng, n, from = [0, 90, 180, 270]) {
  const out = [];
  while (out.length < n) { const d = rng.pick(from); if (d !== out[out.length - 1]) out.push(d); }
  return out;
}

/** Near the boss but not all in one point: a tight clump around a local origin. */
export const clump = (r = 1.3) => Object.fromEntries(SLOT_IDS.map((s) => [s, bearing(r, CLOCK[s])]));

/** Start time of every mechanic, given how long each one is. */
export function schedule(lengths) {
  const T = {};
  let t = 1.5;
  for (const [id, len] of Object.entries(lengths)) { T[id] = t; t += len; }
  T.end = t;
  return T;
}

/**
 * Put mechanics together into a fight the engine can run.
 * A mechanic is { name, roll(rng), run({ v, t, add, cast, sign }), frames, tags(v, player, sim) }; everything it rolls
 * lives in vars under its own id, and its frames and tags are called `id.name`.
 */
export function compose({ T, lengths, mechs, ...fight }) {
  const ids = Object.keys(mechs);
  return {
    tier: 'The Long Vigil (Savage)',
    bossStart: { f: 0, faceAggro: false },
    ...fight,
    checkpoints: [
      { id: 'full', name: 'Full fight', t: 0 },
      ...ids.map((id) => ({ id, name: mechs[id].name, t: T[id] - 1, end: T[id] + lengths[id] - 1.2 })),
    ],
    roll: (rng) => Object.fromEntries(ids.map((id) => [id, mechs[id].roll(rng)])),
    timeline(vars) {
      const L = [];
      const add = (t, entry) => L.push({ t, ...entry });
      const cast = (t, name, dur, anim = 'raise', who) => {
        add(t, { do: 'cast', name, dur, who });
        add(t, who ? { do: 'enemy', id: who, anim } : { do: 'boss', anim });
        add(t + dur + 0.1, who ? { do: 'enemy', id: who, anim: 'idle' } : { do: 'boss', anim: 'idle' });
      };
      const sign = (t, kind, dur, at = {}) => add(t, { do: 'fx', fx: 'sign', kind, dur, ...at });
      for (const id of ids) {
        add(T[id] - 0.9, { do: 'boss', x: 0, z: 0, f: 0, anim: 'idle', hidden: false, targetable: true, faceAggro: false });
        mechs[id].run({ v: vars[id], t: T[id], add, cast, sign });
      }
      add(T.end, { do: 'end' });
      return L;
    },
    frames: {
      arena: (_v, p) => p,
      clock: (_v, [r, deg]) => bearing(r, deg),
      ...Object.fromEntries(ids.flatMap((id) => Object.entries(mechs[id].frames || {}).map(([n, f]) => [`${id}.${n}`, (v, p, ctx) => f(v[id], p, ctx)]))),
    },
    tags: (vars, p, sim) => Object.fromEntries(ids.flatMap((id) => Object.entries(mechs[id].tags?.(vars[id], p, sim) || {}).map(([k, x]) => [`${id}.${k}`, x]))),
  };
}

/** Spots on the clock at one radius per job letter. */
export const clockSpots = (radii, clock = CLOCK) => Object.fromEntries(Object.entries(clock).map(([s, deg]) => [s, bearing(typeof radii === 'number' ? radii : radii[s[0]], deg)]));

export const spreadHit = (name, r, extra = {}) => ({ do: 'hit', name, select: 'all', shape: { k: 'circle', r }, dmg: 45, others: 999, kind: 'magic', style: 'star', ...extra });
/** Shared by two: one circle on each of four players. Alone, it kills. */
export const pairsHit = (name, r, select, extra = {}) => ({ do: 'hit', name, select, shape: { k: 'circle', r }, dmg: 120, split: true, kind: 'magic', style: 'star', inflict: [{ id: 'magvuln', dur: 2 }], ...extra });
/** Shared by four. Fewer than four, or standing in two, kills. */
export const fourStack = (name, r, select, extra = {}) => ({ do: 'hit', name, select, shape: { k: 'circle', r }, dmg: 200, split: true, kind: 'magic', style: 'bolt', inflict: [{ id: 'magvuln', dur: 2 }], ...extra });
