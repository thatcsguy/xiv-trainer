// V3S: Justicars Verity and Censure. Everything is judged in white or black, and the colour you carry keeps changing.
import { compose, schedule, face, half, facingBoss, role, other, ROLE, SLOT_IDS, walk, norm } from './lib.js';
import { bearing, dist } from '../../shared/geometry.js';

const lengths = { weighing: 32, order: 36, custody: 34, appeal: 29 };
export const T = schedule(lengths);
export const AT = {
  weighing: { debuffs: 4.5, hits: [13, 20.5, 28], paint: 5.8, retrial: 21.4 },
  order: { debuffs: 4.5, hits: [0, 1, 2, 3].map((i) => 13.5 + 5.2 * i), warn: 4.7 },
  custody: { debuffs: 4.5, hits: [14, 27.5], again: 18, gap: 1.3 },
  appeal: { debuffs: 3, shown: [5.5, 7.3, 9.1], hits: [14.5, 19, 25] },
};
const FLIP = { white: 'black', black: 'white' };
const colourOf = (p) => (p.statuses.some((s) => s.id === 'white') ? 'white' : 'black');

/** Two supports and two DPS in each colour. */
function colours(rng) {
  const out = {};
  for (const r of ['sup', 'dps']) rng.shuffle(ROLE[r]).forEach((s, i) => { out[s] = i < 2 ? 'white' : 'black'; });
  return out;
}
const wearing = (v, c) => SLOT_IDS.filter((s) => v.colour[s] === c);
/** First or second of the two people who share both your role and your colour. */
const rank = (v, slot) => ROLE[role(slot)].filter((s) => v.colour[s] === v.colour[slot]).indexOf(slot);
const giveColours = ({ v, t, add }, at, until) => { for (const c of ['white', 'black']) add(t + at, { do: 'status', select: wearing(v, c), id: c, dur: until - at }); };

/** Verity burns one half in white and Censure the other in black. Your own colour does nothing to you. */
const judge = (add, when, white, extra = {}) => {
  add(when, { do: 'hit', name: 'White Judgment', shape: half(white), dmg: 0, versus: { black: 999 }, kind: 'magic', style: 'white', warn: 1, ...extra });
  add(when, { do: 'hit', name: 'Black Judgment', shape: half(white + 180), dmg: 0, versus: { white: 999 }, kind: 'magic', style: 'black', warn: 1, ...extra });
};
/** The judges walk to the halves they are about to burn. */
function preside(add, when, white, dur) {
  const [x, z] = bearing(15, white);
  const [a, b] = bearing(15, white + 180);
  add(when, { do: 'boss', x, z, f: face(white + 180), anim: 'mercy', blink: true });
  add(when, { do: 'enemy', id: 'censure', x: a, z: b, f: face(white), anim: 'mercy', blink: true });
  add(when, { do: 'fx', fx: 'verdict', dur, white });
}
const censure = (add, when) => add(when, { do: 'enemy', id: 'censure', name: 'Justicar Censure', model: 'censure', x: 0, z: -17, f: 0, anim: 'guard' });
const pillar = (add, when, dur, [x, z], colour, need, extra = {}) => {
  add(when - dur, { do: 'fx', fx: 'tower', dur, x, z, r: 4, color: colour, need });
  add(when, {
    do: 'hit', name: colour === 'white' ? 'White Pillar' : 'Black Pillar', shape: { k: 'circle', x, z, r: 4 }, dmg: 30, versus: { [FLIP[colour]]: 999 }, kind: 'magic', style: colour, warn: 0.1,
    empty: { after: 0.8, min: need, hit: { name: 'Mistrial', because: 'a pillar was short of people', dmg: 999, kind: 'magic', style: 'eternal' } }, ...extra,
  });
};

/** [right, back] on the half that matches the colour you are wearing right now. */
const mine = (sideOf) => (v, p, { player }) => facingBoss(sideOf(v) + (colourOf(player) === 'white' ? 0 : 180), p);

const COURT = [0, 90, 180, 270];

// Chain of Custody, drawn with the pillar in the north-east. Turned with the pillar.
export const CUSTODY = { near0: [-9, 13], near1: [0, 13], near2: [9, 13], far0: [-18, -18], far1: [18, 18], far2: [-18, -8], pillar: [10, -10] };
const turned = ([x, z], turn) => { const r = Math.hypot(x, z); const deg = (Math.atan2(x, -z) * 180) / Math.PI; return bearing(r, deg + turn); };

/** A summons strikes its bearer, then twice jumps on: to the nearest or the farthest person it has not struck yet. */
function summons(add, when, kind, bearer) {
  const hit = [];
  const strike = (sim, slot) => {
    hit.push(slot);
    sim.resolveHit({ name: kind === 'near' ? 'Summons: Near' : 'Summons: Far', select: [slot], shape: { k: 'circle', r: 6 }, dmg: 45, others: 999, kind: 'magic', style: kind, inflict: [{ id: 'magvuln', dur: 8 }] });
  };
  add(when, { do: 'call', fn: (sim) => { hit.length = 0; strike(sim, bearer); } });
  for (const n of [1, 2]) {
    add(when + AT.custody.gap * n, { do: 'call', fn: (sim) => {
      const from = sim.player(hit[hit.length - 1]);
      const left = sim.players.filter((p) => !hit.includes(p.slot)).sort((a, b) => dist(a.x, a.z, from.x, from.z) - dist(b.x, b.z, from.x, from.z));
      const to = kind === 'near' ? left[0] : left[left.length - 1];
      sim.addFx({ fx: 'hop', dur: 0.8, from: from.slot, to: to.slot, color: kind });
      strike(sim, to.slot);
    } });
  }
}

const mechs = {
  weighing: {
    name: 'Weighing of Hearts',
    roll: (rng) => ({ colour: colours(rng), white: walk(rng, 3), middle: rng.pick(['spread', 'pairs']), on: rng.pick(['sup', 'dps']), retried: rng.pick(['sup', 'dps']) }),
    run(c) {
      const { v, t, add, cast, sign } = c;
      const at = AT.weighing;
      censure(add, t - 0.8);
      cast(t, 'Weighing of Hearts', 4);
      giveColours(c, at.debuffs, at.hits[2] + 1.5);
      at.hits.forEach((h, k) => {
        preside(add, t + h - at.paint, v.white[k], at.paint);
        add(t + h - at.paint + 0.3, { do: 'cast', name: 'White Judgment', dur: at.paint - 0.3 });
        add(t + h - at.paint + 0.3, { do: 'cast', who: 'censure', name: 'Black Judgment', dur: at.paint - 0.3 });
        judge(add, t + h, v.white[k]);
        if (k === 1) {
          sign(t + h - at.paint, v.middle, at.paint, { boss: true });
          sign(t + h - at.paint, v.middle, at.paint, { foe: 'censure' });
          const share = { name: v.middle === 'spread' ? 'Separate Counsel' : 'Joint Counsel', select: v.middle === 'spread' ? 'all' : v.on, shape: { k: 'circle', r: 5 }, kind: 'magic', style: 'star' };
          add(t + h, v.middle === 'spread' ? { do: 'hit', ...share, dmg: 40, others: 999 } : { do: 'hit', ...share, dmg: 120, split: true });
          return;
        }
        for (const [side, colour] of [[v.white[k], 'white'], [v.white[k] + 180, 'black']]) {
          for (const right of [-9, 9]) pillar(add, t + h, at.paint, facingBoss(side, [right, 10]), colour, 2, { flip: ['white', 'black'] });
        }
      });
      add(t + at.retrial - 3, { do: 'fx', fx: 'sign', kind: v.retried === 'sup' ? 'flipsup' : 'flipdps', dur: 3, x: 0, z: 0, y: 6 });
      add(t + at.retrial, { do: 'call', fn: (sim) => { for (const s of ROLE[v.retried]) sim.flip(sim.player(s), ['white', 'black']); } });
    },
    frames: Object.fromEntries([0, 1, 2].map((k) => [`mine${k}`, mine((v) => v.white[k])])),
    tags: (v, p) => ({ job: `${role(p.slot)}${rank(v, p.slot)}`, middle: v.middle }),
  },

  order: {
    name: 'Order in the Court',
    roll: (rng) => {
      const line = {};
      const colour = {};
      for (const r of ['sup', 'dps']) rng.shuffle(ROLE[r]).forEach((s, i) => { line[s] = i; });
      for (let n = 0; n < 4; n++) {
        const [a, b] = rng.shuffle(SLOT_IDS.filter((s) => line[s] === n));
        colour[a] = 'white';
        colour[b] = 'black';
      }
      return { line, colour, pillars: [0, 1, 2, 3].map(() => rng.shuffle(COURT).slice(0, 2)) }; // white's, then black's
    },
    run(c) {
      const { v, t, add, cast } = c;
      const at = AT.order;
      const end = at.hits[3] + 1.5;
      censure(add, t - 0.8);
      cast(t, 'Order in the Court', 4);
      giveColours(c, at.debuffs, end);
      for (const s of SLOT_IDS) {
        add(t + at.debuffs, { do: 'status', select: [s], id: `line${v.line[s] + 1}`, dur: end - at.debuffs });
        add(t + at.debuffs, { do: 'fx', fx: 'sign', kind: `n${v.line[s] + 1}`, dur: 4, slot: s });
      }
      at.hits.forEach((h, k) => {
        add(t + h - at.warn, { do: 'cast', name: 'Contempt of Court', dur: at.warn });
        add(t + h - at.warn, { do: 'boss', anim: 'raise' });
        add(t + h, { do: 'boss', anim: 'slam' });
        ['white', 'black'].forEach((colour, i) => pillar(add, t + h, at.warn, bearing(12, v.pillars[k][i]), colour, 1, { inflict: [{ id: 'magvuln', dur: 8 }] }));
        add(t + h, { do: 'hit', name: 'Contempt of Court', select: { farthest: 2 }, shape: { k: 'circle', r: 8 }, dmg: 45, others: 999, kind: 'magic', style: 'bolt', dive: true, inflict: [{ id: 'magvuln', dur: 8 }] });
      });
    },
    frames: Object.fromEntries([0, 1, 2, 3].flatMap((k) => [
      [`pillar${k}`, (v, [r], { player }) => bearing(r, v.pillars[k][v.colour[player.slot] === 'white' ? 0 : 1])],
      // The two sides without a pillar. White takes the first one clockwise from north.
      [`bait${k}`, (v, [r], { player }) => bearing(r, COURT.filter((d) => !v.pillars[k].includes(d))[v.colour[player.slot] === 'white' ? 0 : 1])],
    ])),
    tags: (v, p) => Object.fromEntries([0, 1, 2, 3].map((k) => [`j${k}`, v.line[p.slot] === k ? 'pillar' : (v.line[p.slot] + 2) % 4 === k ? 'bait' : 'rest'])),
  },

  custody: {
    name: 'Chain of Custody',
    roll: (rng) => {
      const a = rng.pick(['sup', 'dps']);
      const [n0, f1] = rng.shuffle(ROLE[a]);
      const [f0, n1] = rng.shuffle(ROLE[other(a)]);
      return { near: [n0, n1], far: [f0, f1], turn: [rng.pick(COURT), rng.pick(COURT)] };
    },
    run({ v, t, add, cast }) {
      const at = AT.custody;
      censure(add, t - 0.8);
      cast(t, 'Chain of Custody', 4);
      at.hits.forEach((h, k) => {
        const from = k ? at.again : at.debuffs;
        for (const kind of ['near', 'far']) {
          add(t + from, { do: 'status', select: [v[kind][k]], id: kind, dur: h - from });
          add(t + from, { do: 'fx', fx: 'sign', kind, dur: 4, slot: v[kind][k] });
          summons(add, t + h, kind, v[kind][k]);
        }
        add(t + from + 0.5, { do: 'cast', who: 'censure', name: 'Summary Judgment', dur: h - from - 0.5 });
        const [x, z] = turned(CUSTODY.pillar, v.turn[k]);
        add(t + from + 0.5, { do: 'fx', fx: 'tower', dur: h - from - 0.5, x, z, r: 4, color: 'gold', need: 2 });
        add(t + h, {
          do: 'hit', name: 'Summary Judgment', shape: { k: 'circle', x, z, r: 4 }, dmg: 70, split: true, kind: 'magic', style: 'bolt', warn: 0.1,
          empty: { after: 0.8, min: 2, hit: { name: 'Mistrial', because: 'a pillar was short of people', dmg: 999, kind: 'magic', style: 'eternal' } },
        });
      });
    },
    frames: Object.fromEntries([0, 1].map((k) => [`set${k}`, (v, p) => turned(p, v.turn[k])])),
    /** The bearer, or your place among the other three of the bearer's role. The third one joins the pillar. */
    tags: (v, p) => Object.fromEntries([0, 1].map((k) => {
      const kind = role(v.near[k]) === role(p.slot) ? 'near' : 'far';
      if (v[kind][k] === p.slot) return [`j${k}`, `${kind}0`];
      const n = ROLE[role(p.slot)].filter((s) => s !== v[kind][k]).indexOf(p.slot);
      return [`j${k}`, n < 2 ? `${kind}${n + 1}` : `pillar-${role(p.slot)}`];
    })),
  },

  appeal: {
    name: 'The Appeal',
    roll: (rng) => {
      const shown = walk(rng, 3);
      const overturned = rng.flip();
      return { colour: colours(rng), shown, overturned, white: shown.map((d) => norm(d + (overturned ? 180 : 0))) };
    },
    run(c) {
      const { v, t, add, cast } = c;
      const at = AT.appeal;
      censure(add, t - 0.8);
      cast(t, v.overturned ? 'Appeal: Overturned' : 'Appeal: Upheld', 4);
      giveColours(c, at.debuffs, at.hits[2] + 1);
      at.shown.forEach((s, k) => {
        preside(add, t + s, v.shown[k], 1.5);
        add(t + s, { do: 'fx', fx: 'sign', kind: `n${k + 1}`, dur: 1.5, x: 0, z: 0, y: 5 });
      });
      const back = t + at.shown[2] + 1.7;
      add(back, { do: 'boss', x: 0, z: 0, f: 0, anim: 'raise', blink: true });
      censure(add, back);
      add(back + 0.3, { do: 'cast', name: 'Final Verdict', dur: t + at.hits[0] - back - 0.4 });
      at.hits.forEach((h, k) => {
        judge(add, t + h, v.white[k], k < 2 ? { flip: ['white', 'black'] } : {});
        add(t + h, { do: 'boss', anim: 'slam' });
      });
      add(t + at.hits[2], { do: 'hit', name: 'Separate Counsel', select: 'all', shape: { k: 'circle', r: 5 }, dmg: 40, others: 999, kind: 'magic', style: 'star' });
    },
    frames: Object.fromEntries([0, 1, 2].map((k) => [`mine${k}`, mine((v) => v.white[k])])),
    tags: (v, p) => ({ job: `${role(p.slot)}${rank(v, p.slot)}` }),
  },
};

export default compose({
  id: 'v3s', name: 'V3S: Justicars Verity and Censure', boss: 'Justicar Verity', model: 'verity',
  arena: { shape: 'square', half: 20, grid: 4, look: 'court' },
  T, lengths, mechs,
});
