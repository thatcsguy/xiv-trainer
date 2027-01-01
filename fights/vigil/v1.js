// V1S: the Lamplighter. An opener built on memory: everything it does is shown once, early, and lands later.
import { compose, schedule, walk, face, half, facingBoss, role, other, SLOT_IDS, spreadHit, pairsHit } from './lib.js';
import { bearing } from '../../shared/geometry.js';

const lengths = { procession: 27, rounds: 26, vigil: 39, last: 32 };
export const T = schedule(lengths);

// Seconds into each mechanic.
export const AT = {
  procession: { shown: [0, 1, 2, 3].map((i) => 5 + 1.4 * i), hits: [13, 16.2, 19.4, 24] },
  rounds: { marks: 4.5, beam: 7, hits: [0, 1, 2, 3].map((i) => 12.5 + 3.2 * i) },
  vigil: { debuffs: 5.5, shown: [0, 1, 2, 3].map((i) => 6 + 1.5 * i), hits: [0, 1, 2, 3].map((i) => 16.5 + 6 * i) },
  last: { marks: 3, shown: [0, 1, 2, 3].map((i) => 5.5 + 1.4 * i), hits: [0, 1, 2, 3].map((i) => 14.5 + 4.2 * i) },
};
const POSTS = [[10, -10], [-10, 10], [-10, -10], [10, 10]]; // north-east and south-west, then north-west and south-east

const sweep = (dir) => ({ do: 'hit', name: 'Snuff', shape: half(dir), dmg: 999, kind: 'magic', style: 'lamp', warn: 1.2 });

/** Four half-room sweeps, shown one after another and carried out later in that order, or backwards. */
function sweeps({ v, t, add }, at) {
  at.shown.forEach((s, i) => {
    add(t + s, { do: 'boss', f: face(v.shown[i]), anim: 'swing' });
    add(t + s, { do: 'fx', fx: 'swing', dur: 1.15, deg: v.shown[i], n: i + 1 });
  });
  add(t + at.shown[3] + 1.5, { do: 'boss', f: 0, anim: 'crouch' });
  add(t + at.shown[3] + 1.6, { do: 'cast', name: 'Snuff', dur: at.hits[0] - at.shown[3] - 1.7 });
  at.hits.forEach((h, i) => {
    add(t + h, { do: 'boss', f: face(v.order[i]), anim: 'slam' });
    add(t + h, sweep(v.order[i]));
  });
}
function rollSweeps(rng) {
  const shown = walk(rng, 4);
  const backwards = rng.flip();
  return { shown, backwards, order: backwards ? [...shown].reverse() : shown };
}
const safeFrames = Object.fromEntries([0, 1, 2, 3].map((i) => [`safe${i}`, (v, p) => facingBoss(v.order[i] + 180, p)]));

const numbers = (rng) => Object.fromEntries(rng.shuffle(SLOT_IDS).map((s, i) => [s, i + 1]));
const inLine = (v, n) => SLOT_IDS.filter((s) => v.line[s] === n);
function giveNumbers({ v, t, add, sign }, at) {
  for (const s of SLOT_IDS) {
    const n = v.line[s];
    add(t + at.marks, { do: 'status', select: [s], id: `line${n}`, dur: at.hits[Math.ceil(n / 2) - 1] - at.marks });
    sign(t + at.marks, `n${n}`, 5, { slot: s });
  }
}
/** At hit k: whether this player is the odd or even half of the pair being dropped on, or nobody yet. */
const turns = (v, p) => Object.fromEntries([0, 1, 2, 3].map((k) => [`turn${k}`, Math.ceil(v.line[p.slot] / 2) - 1 === k ? (v.line[p.slot] % 2 ? 'odd' : 'even') : 'rest']));

const mechs = {
  procession: {
    name: 'Evening Procession',
    roll: (rng) => ({ ...rollSweeps(rng), last: rng.pick(['spread', 'pairs']), on: rng.pick(['sup', 'dps']) }),
    run(c) {
      const { v, t, add, cast, sign } = c;
      const at = AT.procession;
      cast(t, v.backwards ? 'Evening Recession' : 'Evening Procession', 4);
      sign(t + 0.5, v.last, 4, { boss: true });
      sweeps(c, at);
      add(t + at.hits[3], v.last === 'spread' ? spreadHit('Falling Ember', 5, { style: 'ember' }) : pairsHit('Shared Ember', 5, v.on, { style: 'ember' }));
    },
    frames: safeFrames,
    tags: (v) => ({ last: v.last }),
  },

  rounds: {
    name: 'Night Rounds',
    roll: (rng) => ({ line: numbers(rng), turn: rng.pick([1, -1]), from: rng.pick([0, 90, 180, 270]) }),
    run(c) {
      const { v, t, add, cast } = c;
      const at = AT.rounds;
      cast(t, 'Night Rounds', 4);
      giveNumbers(c, at);
      add(t + at.beam - 0.5, { do: 'boss', f: face(v.from), anim: 'guard' });
      add(t + at.beam, { do: 'cast', name: 'Lighthouse', dur: at.hits[0] - at.beam });
      add(t + at.beam, { do: 'fx', fx: 'tele', shape: half(v.from), dur: at.hits[0] - at.beam });
      add(t + at.beam, { do: 'fx', fx: 'spin', turn: v.turn, dur: at.hits[0] - at.beam });
      at.hits.forEach((h, k) => {
        const dir = v.from + 45 * v.turn * k;
        add(t + h, { do: 'boss', f: face(dir) });
        add(t + h, { do: 'hit', name: 'Lighthouse', shape: half(dir, 29), dmg: 999, kind: 'magic', style: 'lamp', warn: 1 });
        add(t + h, {
          do: 'hit', name: 'Falling Lantern', select: [...inLine(v, 2 * k + 1), ...inLine(v, 2 * k + 2)], shape: { k: 'circle', r: 9 },
          dmg: 45, others: 999, kind: 'phys', style: 'ember', dive: 'drop', pool: { name: 'Burning Oil', r: 7.5, dur: 4 },
        });
      });
    },
    // [yalms out, degrees past the middle of the safe half, counted the way the light turns]
    frames: Object.fromEntries([0, 1, 2, 3].map((k) => [`beat${k}`, (v, [r, off]) => bearing(r, v.from + 180 + 45 * v.turn * k + off * v.turn)])),
    tags: turns,
  },

  vigil: {
    name: 'Candlelight Vigil',
    roll: (rng) => {
      let order;
      do order = [0, 1, 2, 3].map(() => (rng.flip() ? 1 : 0)); while (new Set(order).size === 1);
      return { order, first: rng.pick(['sup', 'dps']) };
    },
    run({ v, t, add, cast }) {
      const at = AT.vigil;
      const last = t + at.hits[3];
      cast(t, 'Candlelight Vigil', 4);
      POSTS.forEach(([x, z], i) => add(t + 1, {
        do: 'fx', fx: 'lantern', x, z, dur: last + 0.6 - (t + 1), lit: v.order.flatMap((d, k) => (d === (i >> 1) ? [t + at.shown[k]] : [])),
      }));
      const wick = (from, who, k) => add(t + from, { do: 'status', select: who, id: 'wick', dur: at.hits[k] - from });
      wick(at.debuffs, v.first, 0);
      wick(at.debuffs, other(v.first), 1);
      wick(at.hits[0] + 0.6, v.first, 2);
      wick(at.hits[1] + 0.6, other(v.first), 3);
      add(t + at.shown[3] + 1.6, { do: 'cast', name: 'Conflagration', dur: at.hits[0] - at.shown[3] - 1.6 });
      at.hits.forEach((h, k) => {
        for (const [x, z] of POSTS.slice(v.order[k] * 2, v.order[k] * 2 + 2)) {
          add(t + h, { do: 'hit', name: 'Conflagration', shape: { k: 'rect', x, z, w: 20, h: 20 }, dmg: 999, kind: 'magic', style: 'lamp', warn: 1 });
        }
        for (const deg of [0, 90, 180, 270]) {
          const [x, z] = bearing(13, deg);
          add(t + h - 5, { do: 'fx', fx: 'tower', dur: 5, x, z, r: 4, color: 'fire', need: 1 });
          add(t + h, {
            do: 'hit', name: 'Votive Flame', shape: { k: 'circle', x, z, r: 4 }, dmg: 40, kind: 'magic', element: 'fire', style: 'ember', warn: 0.1,
            inflict: [{ id: 'firedown', dur: 8 }],
            empty: { after: 0.8, hit: { name: 'Unattended Flame', because: 'a tower was left empty', dmg: 999, kind: 'magic', style: 'eternal' } },
          });
        }
      });
    },
    // Each player owns a cardinal. `tower` stands in the safe half of it; `in` and `out` are the spread spots of the safe quadrant beside it.
    frames: Object.fromEntries([0, 1, 2, 3].flatMap((k) => {
      // The safe quadrant touching a cardinal: clockwise of it, or the other way.
      const safeTurn = (v, deg) => { const diag = deg % 180 === 0 ? 1 : 0; return v.order[k] === diag ? 1 : -1; };
      return [
        [`tower${k}`, (v, [deg]) => { const s = safeTurn(v, deg); const [a, b] = bearing(13, deg); const [c, d] = bearing(2.3, deg + 90 * s); return [a + c, b + d]; }],
        [`spread${k}`, (v, [deg, r]) => bearing(r, deg + 45 * safeTurn(v, deg))],
      ];
    })),
    tags: (v, p) => Object.fromEntries([0, 1, 2, 3].map((k) => [`job${k}`, (role(p.slot) === v.first) === (k % 2 === 0) ? 'wick' : 'tower'])),
  },

  last: {
    name: 'Last Light',
    roll: (rng) => ({ ...rollSweeps(rng), line: numbers(rng) }),
    run(c) {
      const { v, t, add } = c;
      const at = AT.last;
      c.cast(t, v.backwards ? 'Last Light: Recession' : 'Last Light: Procession', 4);
      giveNumbers(c, at);
      sweeps(c, at);
      at.hits.forEach((h, k) => add(t + h, {
        do: 'hit', name: 'Falling Lantern', select: [...inLine(v, 2 * k + 1), ...inLine(v, 2 * k + 2)], shape: { k: 'circle', r: 9 },
        dmg: 45, others: 999, kind: 'phys', style: 'ember', dive: 'drop',
      }));
    },
    frames: safeFrames,
    tags: turns,
  },
};

export default compose({
  id: 'v1s', name: 'V1S: The Lamplighter', boss: 'The Lamplighter', model: 'lamplighter',
  arena: { shape: 'square', half: 20, grid: 4, look: 'lamplight' },
  T, lengths, mechs,
  onExpire: {
    wick: () => ({ name: 'Kindled Wick', shape: { k: 'circle', r: 6 }, dmg: 20, others: 999, kind: 'magic', style: 'ember' }),
  },
});
