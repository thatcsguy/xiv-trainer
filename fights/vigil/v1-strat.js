// The bots' plan for V1S, and the text behind the Explain button.
import { T, AT } from './v1.js';
import { LINEUP, MARKS, CLOCK, SLOT_IDS, way, clump } from './lib.js';

// Light party 1 (T1 H1 M1 R1) left, light party 2 right, facing the boss. A tight group just past the middle, so every sweep is a few steps away.
const group = { T1: [-1, 3], M1: [-2.2, 3.2], H1: [-1, 5], R1: [-2.2, 5], T2: [1, 3], M2: [2.2, 3.2], H2: [1, 5], R2: [2.2, 5] };
const spread = { M1: [-15, 3.2], T1: [-5, 3.2], T2: [5, 3.2], M2: [15, 3.2], R1: [-15, 14], H1: [-5, 14], H2: [5, 14], R2: [15, 14] };
const pairs = { T1: [-6.5, 3], M1: [-7.5, 3.5], T2: [6.5, 3], M2: [7.5, 3.5], H1: [-6.5, 14], R1: [-7.5, 14], H2: [6.5, 14], R2: [7.5, 14] };

const P = T.procession;
const p = AT.procession;
const R = T.rounds;
const r = AT.rounds;
const V = T.vigil;
const w = AT.vigil;
const L = T.last;
const l = AT.last;

// Candlelight Vigil: everyone owns a cardinal. DPS take the one clockwise of their clock spot.
const CARDINAL = { T1: 0, H2: 90, T2: 180, H1: 270, R1: 0, R2: 90, M2: 180, M1: 270 };

const steps = [
  { id: 'start', at: 0, spots: LINEUP },

  { id: 'pro', at: P - 1, spots: LINEUP },
  ...[0, 1, 2].map((k) => ({ id: `pro${k}`, at: P + (k ? p.hits[k - 1] + 0.1 : p.shown[3] + 0.8), by: P + p.hits[k], frame: `procession.safe${k}`, spots: group })),
  { id: 'proend', at: P + p.hits[2] + 0.1, by: P + p.hits[3], frame: 'procession.safe3', key: ['procession.last', 'slot'], spots: Object.fromEntries(SLOT_IDS.flatMap((s) => [[`spread-${s}`, spread[s]], [`pairs-${s}`, pairs[s]]])) },

  { id: 'rounds', at: R - 1, spots: LINEUP },
  ...[0, 1, 2, 3].map((k) => ({
    id: `round${k}`, at: R + (k ? r.hits[k - 1] + 0.1 : r.beam + 1), by: R + r.hits[k], frame: `rounds.beat${k}`, key: [`rounds.turn${k}`, 'slot'],
    spots: Object.fromEntries(SLOT_IDS.flatMap((s) => [[`odd-${s}`, [18.5, 50]], [`even-${s}`, [18.5, -50]], [`rest-${s}`, [3.2 + (CLOCK[s] % 90 ? 1.5 : 0), (CLOCK[s] - 180) / 8]]])),
  })),

  { id: 'roundsend', at: R + r.hits[3] + 0.1, spots: clump(2.5) },

  { id: 'vigil', at: V - 1, spots: LINEUP },
  ...[0, 1, 2, 3].map((k) => ({
    id: `vigil${k}`, at: V + (k ? w.hits[k - 1] + 0.1 : w.shown[3] + 0.8), by: V + w.hits[k], key: [`vigil.job${k}`, 'slot'],
    spots: Object.fromEntries(SLOT_IDS.flatMap((s) => [
      [`tower-${s}`, { frame: `vigil.tower${k}`, at: [CARDINAL[s]] }],
      [`wick-${s}`, { frame: `vigil.spread${k}`, at: [CARDINAL[s], CARDINAL[s] % 180 ? 7.2 : 24] }],
    ])),
  })),

  { id: 'last', at: L - 1, spots: LINEUP },
  ...[0, 1, 2, 3].map((k) => ({
    id: `last${k}`, at: L + (k ? l.hits[k - 1] + 0.1 : l.shown[3] + 0.8), by: L + l.hits[k], frame: `last.safe${k}`, key: [`last.turn${k}`, 'slot'],
    spots: Object.fromEntries(SLOT_IDS.flatMap((s) => [[`odd-${s}`, [-17.5, 9]], [`even-${s}`, [17.5, 9]], [`rest-${s}`, group[s]]])),
  })),
  { id: 'over', at: T.end - 1, spots: LINEUP },
];

const list = (dirs) => dirs.map(way).join(', ');
const DIAG = ['north-east and south-west', 'north-west and south-east'];

const guide = {
  procession: {
    idea: 'A memory test. The Lamplighter swings at four halves of the room without hurting anyone, then does all four for real with no warning.',
    tells: [
      'The castbar gives the order. Evening Procession plays the swings back in the order shown. Evening Recession plays them backwards.',
      'The sign over its head while it casts is stored for the very end: eight single markers are a spread, four linked pairs are stacks of two.',
      'Each practice swing flashes the half it will hit, with its number.',
    ],
    steps: [
      { at: P + p.shown[3] + 1, text: 'Watch all four swings and remember the sides as one phrase. If the castbar said Recession, read it from the back.', now: (v) => `Shown: ${list(v.procession.shown)}. It was ${v.procession.backwards ? 'Recession, so backwards' : 'Procession, so in order'}. Hits: ${list(v.procession.order)}.` },
      ...[0, 1, 2].map((k) => ({ at: P + p.hits[k], text: ['Stand together a few yalms from the middle, opposite the first swing.', 'Step through the middle to the next safe side as soon as the hit lands.', 'And again. Staying close to the middle keeps every move short.'][k], now: (v) => `${way(v.procession.order[k])} is hit, stand ${way(v.procession.order[k] + 180)}.` })),
      { at: P + p.hits[3], text: 'The last swing comes with the stored marker. You have longer for this move. Facing the boss, T1 H1 M1 R1 go left and T2 H2 M2 R2 go right. Tanks and melees stay close, healers and ranged go far. For pairs, tank with melee and healer with ranged.', now: (v) => `${way(v.procession.order[3] + 180)} side, ${v.procession.last === 'spread' ? 'spread' : 'pairs'}.` },
    ],
    wrong: 'Being in a swung half is a KO. Two spread circles overlapping, or a pair marker with one person in it, is a KO.',
  },
  rounds: {
    idea: 'A limit cut inside a turning beam. Half the room is always being burned, the burn turns 45 degrees every hit, and two numbered players at a time have to take a big lantern away from everyone.',
    tells: [
      'A number from 1 to 8 over your head and in your debuffs. 1 and 2 are dropped on with the first beam, 3 and 4 with the second, and so on.',
      'The first beam is drawn on the floor. The arrows circling the boss show which way it will turn.',
    ],
    steps: [
      { at: R + r.beam + 1.5, text: 'Read your number and the arrows. The party lives close to the boss, on the side opposite the beam.', now: (v) => `The beam starts ${way(v.rounds.from)} and turns ${v.rounds.turn > 0 ? 'clockwise' : 'counter-clockwise'}.` },
      ...[0, 1, 2, 3].map((k) => ({
        at: R + r.hits[k],
        text: k ? 'Everyone takes one step round with the beam. The next pair runs out, the last pair comes back in.' : 'Your turn? Go to the edge of the room while staying out of the beam. The odd number goes ahead, the way the beam turns. The even number goes behind. Everyone else stays in close.',
        now: (v) => { const on = (n) => SLOT_IDS.find((s) => v.rounds.line[s] === n); return `${on(2 * k + 1)} ahead, ${on(2 * k + 2)} behind. Party ${way(v.rounds.from + 180 + 45 * v.rounds.turn * k)}.`; },
      })),
    ],
    wrong: 'The lantern covers 9 yalms and kills anyone else it touches. It leaves burning oil for a few seconds, so do not run back through where you dropped it.',
  },
  vigil: {
    idea: 'The body check of the fight. Half the party holds four towers while the other half carries fire, then they swap, four times. Each time only two opposite quarters of the room are safe, and you were only shown which once.',
    tells: [
      'Four lamp posts flare in pairs, four times. Each flare is a pair of quarters that will burn, in that order.',
      'Everyone gets Kindled Wick. The timer tells you your half: the short ones burst with the first fire, the long ones with the second.',
      'Towers always stand on the cardinals, right on the line between two quarters. They never tell you which half is safe.',
    ],
    steps: [
      { at: V + w.shown[3] + 1, text: 'Remember the four flares as which diagonal burns. Check your wick: short means spread first, long means tower first.', now: (v) => `Burning: ${v.vigil.order.map((d) => ['NE/SW', 'NW/SE'][d]).join(', ')}. ${v.vigil.first === 'sup' ? 'Supports' : 'DPS'} have the short wick.` },
      ...[0, 1, 2, 3].map((k) => ({
        at: V + w.hits[k],
        text: k ? 'Swap jobs. If the same diagonal burns again, stay in your quarter; if not, cross your cardinal line into the next one.' : 'Tower players stand in the safe half of their own cardinal: T1 or R1 north, H2 or R2 east, T2 or M2 south, H1 or M1 west. Wick players go into the safe quarter touching their cardinal. North and south owners take the far corner, east and west owners stand close to the boss.',
        now: (v) => `${DIAG[v.vigil.order[k]]} burn. ${(v.vigil.first === 'sup') === (k % 2 === 0) ? 'DPS' : 'Supports'} in towers.`,
      })),
    ],
    wrong: 'An empty tower kills everyone. A tower leaves Fire Resistance Down, so taking two in a row kills you. A wick bursting near someone kills them.',
  },
  last: {
    idea: 'The first two mechanics at once: four remembered swings, and with each one a numbered pair has to carry a lantern to the edge.',
    tells: ['Numbers over heads, as in Night Rounds.', 'Four practice swings, as in Evening Procession. The castbar again says Procession (in order) or Recession (backwards).'],
    steps: [
      { at: L + l.shown[3] + 1, text: 'Work out the order of safe sides, then find which one is yours from your number.', now: (v) => `Hits: ${list(v.last.order)}.` },
      ...[0, 1, 2, 3].map((k) => ({
        at: L + l.hits[k],
        text: k ? 'The party steps to the next safe side, the next pair leaves for its edges straight away.' : 'Facing the boss from the safe side, the odd number runs to the left edge and the even number to the right edge. Everyone else groups near the middle.',
        now: (v) => { const on = (n) => SLOT_IDS.find((s) => v.last.line[s] === n); return `Safe ${way(v.last.order[k] + 180)}. ${on(2 * k + 1)} left, ${on(2 * k + 2)} right.`; },
      })),
    ],
    wrong: 'The lantern has a 9 yalm radius. If you are late, going straight sideways is safer than running through the group.',
  },
};

export default {
  id: 'vigil-v1', name: 'The Long Vigil strat',
  notes: 'Main tank north, off tank south, healers west and east, melee south corners, ranged north corners. Light party 1 is T1 H1 M1 R1 and goes left facing the boss. Tank pairs with melee, healer with ranged.',
  lineup: LINEUP, waymarks: MARKS, steps, guide,
};
