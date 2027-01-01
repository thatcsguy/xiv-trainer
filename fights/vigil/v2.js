// V2S: the Undertow. Built on the tide: orbs that travel along chains, and waves that carry you somewhere on purpose.
import { compose, schedule, face, role, other, ROLE } from './lib.js';
import { bearing } from '../../shared/geometry.js';

const lengths = { chain: 25, anchors: 41, pearls: 28, tide: 29 };
export const T = schedule(lengths);
export const AT = {
  chain: { shown: 4.5, hits: [11.5, 16.5, 21.5] },
  anchors: { debuffs: 4.5, waves: [15, 25.5], surge: 35.5, land: 1.6 },
  pearls: { hits: [0, 1, 2, 3].map((i) => 8 + 2.6 * i), hold: 6.2 },
  tide: { shown: 4.5, hits: [13, 15.4, 21, 23.4], waves: [13.4, 21.4] },
};
const SAFE = 6; // inside a ring orb
const SPEED = 1.7; // how fast orbs run along their chains
const OUT = 9; // how far from the middle the outer pearls sit

/** One orb on its chain. It reaches (x, z) exactly when the effect ends. */
const orb = (add, from, to, kind, [x, z], deg, lift = 0) => add(from, { do: 'fx', fx: 'chain', dur: to - from, x, z, deg, kind, lift, speed: SPEED });
const ring = ([x, z]) => ({ do: 'hit', name: 'Ring Pearl', shape: { k: 'donut', x, z, ri: SAFE, ro: 45 }, dmg: 999, kind: 'magic', style: 'tide', warn: 1.5 });
const disc = ([x, z], r) => ({ do: 'hit', name: 'Burst Pearl', shape: { k: 'circle', x, z, r }, dmg: 999, kind: 'magic', style: 'tide', warn: 1.5 });
/** What the second orb does on arrival: a narrow cone at each of eight players, or at four who each need a partner. */
const payload = (kind, at, on) => (kind === 'spread'
  ? { do: 'hit', name: 'Scattered Spray', select: 'all', from: at, cone: { r: 45, a: Math.PI / 6 }, dmg: 45, others: 999, kind: 'magic', style: 'spray' }
  : { do: 'hit', name: 'Shared Spray', select: on, from: at, cone: { r: 45, a: Math.PI / 6 }, dmg: 120, split: true, kind: 'magic', style: 'spray' });
const KINDS = ['spread', 'pairs'];

/** Everyone who can be moved goes `d` yalms, all in one direction. `deg` is the side the wave comes from. */
const wave = (deg, d) => ({ do: 'hit', name: 'Breaker', dmg: 0, kind: 'magic', style: 'wave', boom: false, knock: { dir: face(deg + 180), d } });
/** [right, downstream] while looking at the incoming wave. */
const inWave = (deg, [right, down]) => { const [a, b] = bearing(down, deg + 180); const [c, d] = bearing(right, deg + 90); return [a + c, b + d]; };
export const LANDINGS = [-12, -4, 4, 12]; // four wells, this far across the wave and 8y downstream

const well = (add, t, [x, z], r, dur, extra = {}, fx = {}) => {
  add(t - dur, { do: 'fx', fx: 'tower', dur, x, z, r, color: 'water', need: 1, ...fx });
  add(t, {
    do: 'hit', name: 'Tide Well', shape: { k: 'circle', x, z, r }, dmg: 40, kind: 'magic', element: 'water', style: 'tower', warn: 0.1,
    empty: { after: 0.8, min: fx.need ?? 1, hit: { name: 'Well Overflowing', because: 'a well was short of people', dmg: 999, kind: 'magic', style: 'eternal' } }, ...extra,
  });
};

const mechs = {
  chain: {
    name: 'Tidechain',
    roll: (rng) => {
      const first = rng.pick([0, 90, 180, 270]);
      return { at: [first, first + rng.pick([90, 270])], kinds: [0, 1, 2].map(() => rng.pick(KINDS)), mid: rng.pick(['ring', 'disc']), on: rng.pick(['sup', 'dps']) };
    },
    run({ v, t, add, cast }) {
      const at = AT.chain;
      cast(t, 'Tidechain', 4);
      v.at.forEach((deg, k) => {
        const good = bearing(OUT, deg);
        const bad = bearing(OUT, deg + 180);
        orb(add, t + at.shown, t + at.hits[k], 'ring', good, deg);
        orb(add, t + at.shown, t + at.hits[k], v.kinds[k], good, deg, 2.4);
        orb(add, t + at.shown, t + at.hits[k], 'disc', bad, deg + 180);
        add(t + at.hits[k], ring(good));
        add(t + at.hits[k], disc(bad, 11));
        add(t + at.hits[k], payload(v.kinds[k], good, v.on));
      });
      const side = v.at[1] + 180 + (v.at[0] - v.at[1]) / 2; // in from a corner nothing else uses
      orb(add, t + at.shown, t + at.hits[2], v.mid, [0, 0], side);
      orb(add, t + at.shown, t + at.hits[2], v.kinds[2], [0, 0], side, 2.4);
      add(t + at.hits[2], v.mid === 'ring' ? ring([0, 0]) : disc([0, 0], 9));
      add(t + at.hits[2], payload(v.kinds[2], [0, 0], v.on));
    },
    frames: {
      ...Object.fromEntries([0, 1].map((k) => [`orb${k}`, (v, [r, deg]) => { const [x, z] = bearing(OUT, v.at[k]); const [a, b] = bearing(r, deg); return [x + a, z + b]; }])),
      orb2: (v, [r, deg]) => bearing(v.mid === 'ring' ? r : 12, deg),
    },
    tags: (v) => ({ k0: v.kinds[0], k1: v.kinds[1], k2: v.kinds[2] }),
  },

  anchors: {
    name: 'Anchors Aweigh',
    roll: (rng) => {
      const a = rng.pick([0, 90, 180, 270]);
      return { sides: [a, a + rng.pick([90, 180, 270])], first: rng.pick(['sup', 'dps']), corner: rng.pick([0, 45]) };
    },
    run({ v, t, add, cast }) {
      const at = AT.anchors;
      cast(t, 'Anchors Aweigh', 4);
      const give = (from, heavy, until) => {
        add(t + from, { do: 'status', select: heavy, id: 'anchored', dur: until - from });
        add(t + from, { do: 'status', select: other(heavy), id: 'adrift', dur: until - from });
      };
      give(at.debuffs, v.first, at.waves[0]);
      give(at.waves[0] + 2.2, other(v.first), at.waves[1]);
      at.waves.forEach((w, k) => {
        add(t + w - 8, { do: 'boss', f: face(v.sides[k]), anim: 'guard' });
        add(t + w - 7, { do: 'cast', name: 'Breaker', dur: 7 });
        add(t + w - 8, { do: 'fx', fx: 'wave', dur: 8, deg: v.sides[k] });
        add(t + w, { ...wave(v.sides[k], 16) });
        for (const x of LANDINGS) well(add, t + w + at.land, inWave(v.sides[k], [x, 8]), 3, 7.6);
      });
      add(t + at.waves[1] + 2.2, { do: 'status', select: 'all', id: 'adrift', dur: at.surge - at.waves[1] - 2.2 });
      add(t + at.surge - 6, { do: 'boss', f: 0, anim: 'raise' });
      add(t + at.surge - 6, { do: 'cast', name: 'Surge', dur: 6 });
      add(t + at.surge - 6, { do: 'fx', fx: 'surge', dur: 6 });
      add(t + at.surge, { do: 'hit', name: 'Surge', dmg: 0, kind: 'magic', style: 'wave', boom: false, knock: { from: [0, 0], d: 13 } });
      add(t + at.surge, { do: 'boss', anim: 'slam' });
      for (const deg of [0, 90, 180, 270]) well(add, t + at.surge + at.land, bearing(15, deg + v.corner), 4, 7.6, {}, { need: 2 });
    },
    frames: {
      wave0: (v, p) => inWave(v.sides[0], p),
      wave1: (v, p) => inWave(v.sides[1], p),
      surge: (v, [r, deg]) => bearing(r, deg + v.corner),
    },
    tags: (v, p) => ({ j0: role(p.slot) === v.first ? 'heavy' : 'light', j1: role(p.slot) === v.first ? 'light' : 'heavy' }),
  },

  pearls: {
    name: 'Falling Pearls',
    roll: (rng) => ({
      order: { sup: rng.shuffle(ROLE.sup), dps: rng.shuffle(ROLE.dps) },
      wells: { sup: rng.shuffle([0, 1, 2]), dps: rng.shuffle([0, 1, 2]) },
    }),
    run({ v, t, add, cast }) {
      const at = AT.pearls;
      cast(t, 'Falling Pearls', 5);
      at.hits.forEach((h, k) => {
        add(t + h - 0.2, { do: 'boss', anim: 'swing' });
        add(t + h, {
          do: 'hit', name: 'Falling Pearl', select: [v.order.sup[k], v.order.dps[k]], shape: { k: 'circle', r: 6 }, dmg: 45, others: 999,
          kind: 'magic', style: 'tide', dive: 'drop', inflict: [{ id: 'pearl', dur: at.hold + 0.6 }],
        });
        for (const r of ['sup', 'dps']) well(add, t + h + at.hold, wellSpot(r, v.wells[r][k % 3]), 3, at.hold - 0.4, { needs: 'pearl' });
      });
    },
    frames: {
      /** [across, south] on your own side of the room: supports west, DPS east. */
      side: (_v, [x, z], { player }) => [player.group === 'sup' ? -x : x, z],
      mine: (v, _p, { player }) => wellSpot(player.group, v.wells[player.group][v.order[player.group].indexOf(player.slot) % 3]),
    },
    tags: (v, p) => { const n = v.order[role(p.slot)].indexOf(p.slot); return Object.fromEntries([0, 1, 2, 3].map((k) => [`s${k}`, n > k ? 'hold' : k === 3 && n === 0 ? 'done' : 'well'])); },
  },

  tide: {
    name: 'High Tide',
    roll: (rng) => { const a = rng.pick([0, 90, 180, 270]); return { from: [a, a + rng.pick([90, 270])], kinds: [rng.pick(KINDS), rng.pick(KINDS)], on: rng.pick(['sup', 'dps']) }; },
    run({ v, t, add, cast }) {
      const at = AT.tide;
      cast(t, 'High Tide', 4);
      v.from.forEach((deg, k) => {
        const [h0, h1] = [at.hits[2 * k], at.hits[2 * k + 1]];
        const a = bearing(OUT, deg);
        const b = bearing(OUT, deg + 180);
        orb(add, t + at.shown, t + h0, 'ring', a, deg);
        orb(add, t + at.shown, t + h1, 'ring', b, deg + 180);
        orb(add, t + at.shown, t + h1, v.kinds[k], b, deg + 180, 2.4);
        add(t + h0, ring(a));
        add(t + h1, ring(b));
        add(t + h1, payload(v.kinds[k], b, v.on));
        const w = at.waves[k];
        add(t + w - 5, { do: 'fx', fx: 'wave', dur: 5, deg });
        add(t + w - 5, { do: 'boss', f: face(deg), anim: 'guard' });
        add(t + w - 5, { do: 'cast', name: 'Breaker', dur: 5 });
        add(t + w, { ...wave(deg, 2 * OUT) });
      });
    },
    frames: Object.fromEntries([0, 1].flatMap((k) => [['a', 0], ['b', 180]].map(([n, turn]) => [`${n}${k}`, (v, [r, deg]) => {
      const [x, z] = bearing(OUT, v.from[k] + turn);
      const [a, b] = bearing(r, deg);
      return [x + a, z + b];
    }]))),
    tags: (v) => ({ k0: v.kinds[0], k1: v.kinds[1] }),
  },
};

/** Three places a well can appear on each side, all well inside the ring of people still waiting. */
function wellSpot(group, i) {
  const [x, z] = [[4.2, -6.4], [8, 0], [4.2, 6.4]][i];
  return [group === 'sup' ? -x : x, z];
}

export default compose({
  id: 'v2s', name: 'V2S: The Undertow', boss: 'The Undertow', model: 'undertow',
  arena: { shape: 'circle', half: 20, wall: 'the drowning wall', look: 'tide' },
  T, lengths, mechs,
  onExpire: {
    // The weight bursts just after the wave has passed, and leaves the bearer unfit to hold a well.
    anchored: () => ({ name: 'Dropped Anchor', shape: { k: 'circle', r: 5 }, dmg: 25, others: 999, kind: 'magic', style: 'tide', inflict: [{ id: 'waterdown', dur: 4 }] }),
  },
});
