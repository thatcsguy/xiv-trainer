// V4S: Nocturne, the Unsleeping. Time and memory: echoes that act later, a clock that runs backwards, and at the end
// every boss of the tier at once.
import { compose, schedule, face, halfDisc, facingBoss, role, other, ROLE, SLOT_IDS, walk, norm, spreadHit, pairsHit, fourStack } from './lib.js';
import { bearing } from '../../shared/geometry.js';

const lengths = { steps: 31, clock: 47, moonset: 40, dream: 43 };
export const T = schedule(lengths);
export const AT = {
  steps: { shown: [0, 1, 2, 3, 4, 5].map((i) => 5 + 1.25 * i), hits: [16.5, 22, 27.5] },
  clock: { debuffs: 4.5, fires: [13, 23, 36], glass: [18, 31.5], mark: 27, rewind: 39.8, final: 42.8 },
  moonset: { debuffs: 4.5, lights: 6, stacks: [12, 35.5], hits: [16.5, 18.7, 20.9, 23.1, 25.3, 28.9], fall: 32.5 },
  dream: { shown: [6, 7.4, 8.8], guests: 10.5, hits: [17, 27, 34], mark: 21, rewind: 36.8, final: 39.4 },
};
const COURT = [0, 90, 180, 270];
const REACH = 18; // both echo attacks turn at this distance from the echo
const LP1 = ['T1', 'H1', 'M1', 'R1'];
const twin = (s) => s[0] + (s[1] === '1' ? '2' : '1'); // same job, other group

/** Close by an echo that keeps you close, away from one that pushes you out: always one of the four corners. */
const safeCorner = ({ at, kind }) => {
  const [x, z] = at.map((deg, i) => bearing(kind[i] === 'ring' ? 1 : -1, deg)).reduce((a, b) => [a[0] + b[0], a[1] + b[1]]);
  return norm(Math.round((Math.atan2(x, -z) * 180) / Math.PI));
};

/** Two in the same group means one of them trades places with the other group's player of the same job. */
function sides(targets) {
  const side = Object.fromEntries(SLOT_IDS.map((s) => [s, LP1.includes(s) ? 'west' : 'east']));
  if (side[targets[0]] === side[targets[1]]) {
    const order = ['T', 'H', 'M', 'R'];
    const mover = [...targets].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))[1];
    [side[mover], side[twin(mover)]] = [side[twin(mover)], side[mover]];
  }
  return side;
}
/** Of two opposite bearings, the western one. North counts as west, south as east. */
const western = (deg) => { const d = norm(deg); return d === 0 || d > 180 ? d : d + 180; };

const ghost = (add, when, dur) => add(when, { do: 'call', fn: (sim) => { for (const p of sim.players) sim.addFx({ fx: 'echo', dur, slot: p.slot, x: p.x, z: p.z, f: p.f }); } });

const mechs = {
  steps: {
    name: 'Echoing Steps',
    roll: (rng) => ({
      waves: [0, 1, 2].map(() => { const a = rng.pick(COURT); return { at: [a, norm(a + rng.pick([90, 270]))], kind: [rng.pick(['ring', 'disc']), rng.pick(['ring', 'disc'])] }; }),
    }),
    run({ v, t, add, cast, sign }) {
      const at = AT.steps;
      cast(t, 'Echoing Steps', 4);
      v.waves.forEach((w, n) => w.at.forEach((deg, i) => {
        const when = t + at.shown[2 * n + i];
        const [x, z] = bearing(18, deg);
        add(when, { do: 'boss', x, z, f: face(deg + 180), anim: w.kind[i] === 'ring' ? 'guard' : 'raise', blink: true });
        add(when, { do: 'fx', fx: 'ringtell', shape: w.kind[i] === 'ring' ? 'donut' : 'circle', dur: 1.15, x, z });
        sign(when, `n${n + 1}`, 1.15, { x, z, y: 7.5 });
        const id = `echo${n}${i}`;
        add(t + at.hits[n] - 0.5, { do: 'enemy', id, name: 'Echo of Nocturne', model: 'echo', x, z, f: face(deg + 180), anim: w.kind[i] === 'ring' ? 'guard' : 'slam', blink: true });
        add(t + at.hits[n] + 1, { do: 'leave', ids: [id] });
        add(t + at.hits[n], {
          do: 'hit', name: w.kind[i] === 'ring' ? 'Echoed Embrace' : 'Echoed Rejection', dmg: 999, kind: 'magic', style: 'night', warn: 1.5,
          shape: w.kind[i] === 'ring' ? { k: 'donut', x, z, ri: REACH, ro: 60 } : { k: 'circle', x, z, r: REACH },
        });
      }));
      add(t + at.shown[5] + 1.4, { do: 'boss', x: 0, z: 0, f: 0, anim: 'raise', blink: true });
      add(t + at.shown[5] + 1.6, { do: 'cast', name: 'Recollection', dur: at.hits[0] - at.shown[5] - 1.6 });
      for (const h of at.hits) {
        for (const s of ['H1', 'H2']) sign(t + h - 4, 'stack', 4, { slot: s });
        add(t + h, fourStack('Hushed Company', 4, ['H1', 'H2']));
      }
      add(t + at.hits[2] - 4, { do: 'cast', name: 'Waking Gaze', dur: 4 });
      add(t + at.hits[2] - 4, { do: 'fx', fx: 'sign', kind: 'eye', dur: 4, x: 0, z: 0, y: 8 });
      add(t + at.hits[2], { do: 'hit', name: 'Waking Gaze', gaze: 'boss', dmg: 999, kind: 'magic', style: 'gaze', inflict: [{ id: 'paralysis', dur: 5 }] });
    },
    frames: Object.fromEntries([0, 1, 2].map((n) => [`wave${n}`, (v, [r, off]) => bearing(r, safeCorner(v.waves[n]) + off)])),
  },

  clock: {
    name: 'Stopped Clock',
    roll: (rng) => {
      const fire = { sup: rng.shuffle(ROLE.sup), dps: rng.shuffle(ROLE.dps) }; // in order of their fires; the last has none
      const dark = rng.pick(['sup', 'dps']);
      return { fire, dark, lullaby: rng.pick(ROLE[other(dark)]), glass: [0, 1].map(() => western(rng.pick([0, 45, 90, 135]))) };
    },
    run({ v, t, add, cast, sign }) {
      const at = AT.clock;
      cast(t, 'Stopped Clock', 4);
      at.fires.forEach((h, k) => {
        add(t + at.debuffs, { do: 'status', select: [v.fire.sup[k], v.fire.dps[k]], id: 'nightfire', dur: h - at.debuffs });
        add(t + h - 5, { do: 'fx', fx: 'tower', dur: 5, x: 0, z: 0, r: 4, color: 'gold', need: 6 });
        add(t + h, {
          do: 'hit', name: 'Hearth', shape: { k: 'circle', x: 0, z: 0, r: 4 }, dmg: 120, split: true, kind: 'magic', style: 'bolt', warn: 0.1,
          empty: { after: 0.8, min: 6, hit: { name: 'Cold Hearth', because: 'fewer than six in the gold circle', dmg: 999, kind: 'magic', style: 'eternal' } },
        });
      });
      add(t + at.debuffs, { do: 'status', select: v.dark, id: 'nightmare', dur: at.final - at.debuffs });
      add(t + at.debuffs, { do: 'status', select: [v.lullaby], id: 'lullaby', dur: at.final - at.debuffs });
      at.glass.forEach((h, k) => {
        for (const turn of [0, 180]) {
          const [x, z] = bearing(10, v.glass[k] + turn);
          add(t + h - 7, { do: 'fx', fx: 'glass', dur: 7.4, x, z });
          add(t + h, { do: 'hit', name: 'Hourglass Ray', select: { closest: 1, to: [x, z] }, from: [x, z], cone: { r: 40, a: Math.PI / 3 }, dmg: 45, others: 999, kind: 'magic', style: 'night', inflict: [{ id: 'magvuln', dur: 4 }] });
        }
      });
      add(t + at.mark - 4, { do: 'cast', name: 'Recall', dur: 4 });
      add(t + at.mark, { do: 'mark' });
      ghost(add, t + at.mark, at.rewind - at.mark);
      add(t + at.mark, { do: 'status', select: 'all', id: 'recall', dur: at.rewind - at.mark });
      add(t + at.rewind, { do: 'rewind' });
      add(t + at.final - 5, { do: 'cast', name: 'Waking Gaze', dur: 5 });
      sign(t + at.final - 5, 'eye', 5, { x: 0, z: 0, y: 8 });
      add(t + at.final, { do: 'hit', name: 'Waking Gaze', gaze: 'boss', dmg: 999, kind: 'magic', style: 'gaze' });
    },
    frames: {
      // Supports burn west and DPS east. They take the hourglass on their own side, with north counting as west.
      side: (_v, [r, off], { player }) => bearing(r, (player.group === 'sup' ? 270 : 90) + off),
      glass0: (v, [r], { player }) => bearing(r, v.glass[0] + (player.group === 'sup' ? 0 : 180)),
      glass1: (v, [r], { player }) => bearing(r, v.glass[1] + (player.group === 'sup' ? 0 : 180)),
    },
    tags: (v, p) => {
      const n = v.fire[role(p.slot)].indexOf(p.slot);
      return { ...Object.fromEntries([0, 1, 2].map((k) => [`f${k}`, n === k ? 'burn' : 'hearth'])), end: role(p.slot) === v.dark ? 'dark' : 'rest' };
    },
  },

  moonset: {
    name: 'Moonset',
    roll: (rng) => {
      const s = rng.shuffle(SLOT_IDS);
      const targets = [s.slice(0, 2), s.slice(2, 4)];
      const line = rng.pick([0, 45, 90, 135]);
      const turn = rng.pick([1, -1]);
      return { targets, side: targets.map(sides), line, turn, arc: western(line + 135 * turn) };
    },
    run({ v, t, add, cast, sign }) {
      const at = AT.moonset;
      cast(t, 'Moonset', 4);
      v.targets.forEach((who, k) => {
        add(t + at.debuffs, { do: 'status', select: who, id: 'moonwater', dur: at.stacks[k] - at.debuffs });
        for (const slot of who) sign(t + at.stacks[k] - 4, 'stack', 4, { slot });
      });
      add(t + at.lights, { do: 'fx', fx: 'lights', dur: at.hits[5] - at.lights, line: v.line, turn: v.turn, hits: at.hits.map((h) => t + h) });
      add(t + at.lights, { do: 'fx', fx: 'spin', turn: v.turn, dur: at.hits[0] - at.lights });
      at.hits.forEach((h, k) => {
        for (const step of [k, k + 1]) for (const back of [0, 180]) {
          const [x, z] = bearing(13, v.line + 45 * v.turn * step + back);
          add(t + h, { do: 'hit', name: 'Moonburst', shape: { k: 'circle', x, z, r: 9 }, dmg: 80, kind: 'magic', avoidable: true, style: 'moon', warn: 1 });
        }
      });
      add(t + at.hits[5] - 4, { do: 'cast', name: 'Scattered Dreams', dur: 4 });
      sign(t + at.hits[5] - 4, 'spread', 4, { boss: true });
      add(t + at.hits[5], spreadHit('Scattered Dreams', 5));
      add(t + at.fall - 3.2, { do: 'cast', name: 'Moonfall', dur: 3.2 });
      add(t + at.fall - 3.2, { do: 'fx', fx: 'surge', dur: 3.2 });
      add(t + at.fall, { do: 'boss', anim: 'slam' });
      add(t + at.fall, { do: 'hit', name: 'Moonfall', dmg: 0, kind: 'magic', style: 'wave', boom: false, knock: { from: [0, 0], d: 12 } });
    },
    frames: {
      side0: (v, [r, off], { player }) => bearing(r, (v.side[0][player.slot] === 'west' ? 270 : 90) + off),
      side1: (v, [r, off], { player }) => bearing(r, (v.side[1][player.slot] === 'west' ? 270 : 90) + off),
      // [yalms out, degrees ahead of the spot right behind the lights, the way they turn]
      ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((k) => [`arc${k}`, (v, [r, off], { player }) => bearing(r, v.arc + (v.side[0][player.slot] === 'west' ? 0 : 180) + v.turn * (45 * k + off))])),
    },
  },

  dream: {
    name: 'The Long Vigil',
    roll: (rng) => {
      const colour = {};
      for (const r of ['sup', 'dps']) rng.shuffle(ROLE[r]).forEach((s, i) => { colour[s] = i < 2 ? 'white' : 'black'; });
      const pick = (c) => rng.pick(SLOT_IDS.filter((s) => colour[s] === c));
      return { sweeps: walk(rng, 3), orb: rng.pick(['ring', 'disc']), white: rng.pick(COURT), colour, stacks: [pick('white'), pick('black')], on: rng.pick(['sup', 'dps']) };
    },
    run({ v, t, add, cast, sign }) {
      const at = AT.dream;
      const guest = (when, id, name, model, x, z, anim) => add(t + when, { do: 'enemy', id, name, model, x, z, f: Math.atan2(-x, -z), anim, blink: true });
      cast(t, 'The Long Vigil', 5);

      // The Lamplighter shows three sweeps.
      guest(5, 'lamp', 'Dream of the Lamplighter', 'lamplighter', 0, -4, 'idle');
      at.shown.forEach((s, i) => {
        add(t + s, { do: 'enemy', id: 'lamp', f: face(v.sweeps[i]), anim: 'swing' });
        add(t + s, { do: 'fx', fx: 'swing', dur: 1.15, deg: v.sweeps[i], n: i + 1 });
      });
      add(t + at.shown[2] + 1.5, { do: 'enemy', id: 'lamp', f: 0, anim: 'crouch' });
      const sweep = (when, dir) => {
        add(t + when, { do: 'enemy', id: 'lamp', f: face(dir), anim: 'slam' });
        add(t + when, { do: 'hit', name: 'Snuff', shape: halfDisc(dir), dmg: 999, kind: 'magic', style: 'lamp', warn: 1.2 });
      };

      // The Undertow sends an orb to the middle, and the Justicars hand out their writs.
      guest(at.guests, 'tide', 'Dream of the Undertow', 'undertow', 17, 0, 'raise');
      for (const [kind, lift] of [[v.orb, 0]]) add(t + at.guests, { do: 'fx', fx: 'chain', dur: at.hits[1] - at.guests, x: 0, z: 0, deg: 90, kind, lift, speed: 1.1 });
      guest(at.guests, 'verity', 'Dream of Verity', 'verity', -3, -17, 'guard');
      guest(at.guests, 'censure', 'Dream of Censure', 'censure', 3, -17, 'guard');
      for (const c of ['white', 'black']) add(t + at.guests, { do: 'status', select: SLOT_IDS.filter((s) => v.colour[s] === c), id: c, dur: at.hits[2] + 0.5 - at.guests });

      // One: first sweep with pairs.
      add(t + at.hits[0] - 5, { do: 'cast', who: 'lamp', name: 'Snuff', dur: 5 });
      sign(t + at.hits[0] - 5, 'pairs', 5, { boss: true });
      sweep(at.hits[0], v.sweeps[0]);
      add(t + at.hits[0], pairsHit('Shared Ember', 5, v.on, { style: 'ember' }));

      // Recall: where you stand now is where you will be for the last sweep.
      add(t + at.mark - 3.8, { do: 'cast', name: 'Recall', dur: 3.8 });
      add(t + at.mark, { do: 'mark' });
      ghost(add, t + at.mark, at.rewind - at.mark);
      add(t + at.mark, { do: 'status', select: 'all', id: 'recall', dur: at.rewind - at.mark });

      // Two: second sweep with the orb.
      sweep(at.hits[1], v.sweeps[1]);
      add(t + at.hits[1], {
        do: 'hit', name: v.orb === 'ring' ? 'Ring Pearl' : 'Burst Pearl', dmg: 999, kind: 'magic', style: 'tide', warn: 1.5,
        shape: v.orb === 'ring' ? { k: 'donut', x: 0, z: 0, ri: 6, ro: 45 } : { k: 'circle', x: 0, z: 0, r: 9 },
      });
      add(t + at.hits[1] + 0.8, { do: 'leave', ids: ['tide'] });

      // Three: the Justicars judge both halves, with a stack in each.
      const [jx, jz] = bearing(16, v.white);
      guest(at.hits[1] + 1, 'verity', 'Dream of Verity', 'verity', jx, jz, 'mercy');
      guest(at.hits[1] + 1, 'censure', 'Dream of Censure', 'censure', -jx, -jz, 'mercy');
      add(t + at.hits[1] + 1, { do: 'fx', fx: 'verdict', dur: at.hits[2] - at.hits[1] - 1, white: v.white, round: true });
      add(t + at.hits[1] + 1, { do: 'cast', who: 'verity', name: 'White Judgment', dur: at.hits[2] - at.hits[1] - 1 });
      add(t + at.hits[1] + 1, { do: 'cast', who: 'censure', name: 'Black Judgment', dur: at.hits[2] - at.hits[1] - 1 });
      add(t + at.hits[2], { do: 'hit', name: 'White Judgment', shape: halfDisc(v.white), dmg: 0, versus: { black: 999 }, kind: 'magic', style: 'white', warn: 1 });
      add(t + at.hits[2], { do: 'hit', name: 'Black Judgment', shape: halfDisc(v.white + 180), dmg: 0, versus: { white: 999 }, kind: 'magic', style: 'black', warn: 1 });
      for (const slot of v.stacks) sign(t + at.hits[2] - 4.5, 'stack', 4.5, { slot });
      add(t + at.hits[2], fourStack('Joint Counsel', 6, v.stacks));
      add(t + at.hits[2] + 0.8, { do: 'leave', ids: ['verity', 'censure'] });

      // Last: back in time for the third sweep, spread, looking away from Nocturne.
      add(t + at.rewind, { do: 'rewind' });
      add(t + at.final - 5, { do: 'cast', name: 'Waking Gaze', dur: 5 });
      sign(t + at.final - 5, 'eye', 5, { x: 0, z: 0, y: 8 });
      sweep(at.final, v.sweeps[2]);
      add(t + at.final, spreadHit('Scattered Dreams', 5));
      add(t + at.final, { do: 'hit', name: 'Waking Gaze', gaze: 'boss', dmg: 999, kind: 'magic', style: 'gaze' });
      add(t + at.final + 1, { do: 'leave', ids: ['lamp'] });
    },
    frames: {
      ...Object.fromEntries([0, 1, 2].map((k) => [`safe${k}`, (v, p) => facingBoss(v.sweeps[k] + 180, p)])),
      orb: (v, [right, back]) => facingBoss(v.sweeps[1] + 180, [right, back + (v.orb === 'ring' ? 0 : 8.5)]),
      mine: (v, p, { player }) => facingBoss(v.white + (v.colour[player.slot] === 'white' ? 0 : 180), p),
    },
  },
};

export { safeCorner };
export default compose({
  id: 'v4s', name: 'V4S: Nocturne, the Unsleeping', boss: 'Nocturne', model: 'nocturne',
  arena: { shape: 'circle', half: 20, wall: 'the edge of the dream', look: 'night' },
  T, lengths, mechs,
  onExpire: {
    nightfire: () => ({ name: 'Nightfire', shape: { k: 'circle', r: 12 }, dmg: 30, others: 999, kind: 'magic', style: 'ember' }),
    nightmare: () => ({ name: 'Nightmare', shape: { k: 'circle', r: 6 }, dmg: 30, others: 999, kind: 'magic', style: 'black' }),
    lullaby: () => fourStack('Lullaby', 4, null),
    moonwater: () => fourStack('Moonwater', 6, null, { style: 'tide' }),
  },
});
