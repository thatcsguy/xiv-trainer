// The bots' plan for V3S, and the text behind the Explain button.
import { T, AT, CUSTODY } from './v3.js';
import { LINEUP, MARKS, CLOCK, SLOT_IDS, way, clump } from './lib.js';
import { bearing } from '../../shared/geometry.js';

const W = T.weighing;
const w = AT.weighing;
const O = T.order;
const o = AT.order;
const C = T.custody;
const c = AT.custody;
const A = T.appeal;
const a = AT.appeal;

// On your colour's half, facing the boss: supports left, DPS right. Of two with the same role, the one earlier in T1 T2 H1 H2 or M1 M2 R1 R2 is first.
const pillars = { sup0: [-8.4, 9.6], sup1: [-9.6, 10.4], dps0: [8.4, 9.6], dps1: [9.6, 10.4] };
const spread = { sup0: [-5.5, 4], sup1: [-14, 12], dps0: [5.5, 4], dps1: [14, 12] };
const pairs = { sup0: [-7, 7], dps0: [-6.4, 7.6], sup1: [7, 7], dps1: [6.4, 7.6] };
const close = { sup0: [-1, 3.2], sup1: [-2.2, 4], dps0: [1, 3.2], dps1: [2.2, 4] };

const rest = Object.fromEntries(SLOT_IDS.map((s) => [`rest-${s}`, { frame: 'arena', at: bearing(3.2, CLOCK[s]) }]));
const custody = {
  ...CUSTODY,
  'pillar-sup': [CUSTODY.pillar[0] - 0.8, CUSTODY.pillar[1]], 'pillar-dps': [CUSTODY.pillar[0] + 0.8, CUSTODY.pillar[1]],
};

const steps = [
  { id: 'start', at: 0, spots: LINEUP },
  { id: 'weigh', at: W - 1, spots: LINEUP },
  { id: 'weigh0', at: W + w.hits[0] - w.paint + 0.7, by: W + w.hits[0], frame: 'weighing.mine0', key: ['weighing.job'], spots: pillars },
  {
    id: 'weigh1', at: W + w.hits[1] - w.paint + 0.7, by: W + w.hits[1], frame: 'weighing.mine1', key: ['weighing.middle', 'weighing.job'],
    spots: Object.fromEntries([['spread', spread], ['pairs', pairs]].flatMap(([k, set]) => Object.entries(set).map(([j, at]) => [`${k}-${j}`, at]))),
  },
  { id: 'weigh2', at: W + w.hits[2] - w.paint + 0.7, by: W + w.hits[2], frame: 'weighing.mine2', key: ['weighing.job'], spots: pillars },

  { id: 'order', at: O - 1, spots: LINEUP },
  { id: 'orderwait', at: O + 5, spots: clump(3.2) },
  ...[0, 1, 2, 3].map((k) => ({
    id: `order${k}`, at: O + o.hits[k] - o.warn + 0.5, by: O + o.hits[k], key: [`order.j${k}`, 'slot'],
    spots: { ...rest, ...Object.fromEntries(SLOT_IDS.flatMap((s) => [[`pillar-${s}`, { frame: `order.pillar${k}`, at: [11.5] }], [`bait-${s}`, { frame: `order.bait${k}`, at: [18.5] }]])) },
  })),

  { id: 'custody', at: C - 1, spots: LINEUP },
  ...[0, 1].map((k) => ({ id: `custody${k}`, at: C + (k ? c.again : c.debuffs) + 1, by: C + c.hits[k], frame: `custody.set${k}`, key: [`custody.j${k}`], spots: custody })),
  { id: 'custodyend', at: C + c.hits[1] + 2 * c.gap + 0.3, spots: LINEUP },

  { id: 'appeal', at: A - 1, spots: LINEUP },
  ...[0, 1, 2].map((k) => ({ id: `appeal${k}`, at: A + (k ? a.hits[k - 1] + 0.1 : a.shown[2] + 1.2), by: A + a.hits[k], frame: `appeal.mine${k}`, key: ['appeal.job'], spots: k < 2 ? close : spread })),
  { id: 'over', at: T.end - 1, spots: LINEUP },
];

const who = (v, colour) => SLOT_IDS.filter((s) => v.colour[s] === colour).join(' ');
const guide = {
  weighing: {
    idea: 'You are wearing white or black, and half the room is about to be judged in each. Your own colour does nothing to you; the other one kills. Almost everything you do swaps your colour, so the real skill is checking your debuff again every time.',
    tells: [
      'Writ of Innocence is white, Writ of Guilt is black. There are always two supports and two DPS in each.',
      'The floor is painted before each judgment. Verity stands in the white half, Censure in the black half.',
      'Pillars swap the colour of everyone who soaks them. Between the second and third judgment, a Retrial swaps one role\'s colours.',
    ],
    steps: [
      { at: W + w.hits[0], text: 'Stand on your own colour. Each half has two pillars that need two people. Facing the boss, supports take the left one and DPS the right one.', now: (v) => `White ${way(v.weighing.white[0])}: ${who(v.weighing, 'white')}. Black ${way(v.weighing.white[0] + 180)}: ${who(v.weighing, 'black')}.` },
      { at: W + w.hits[1], text: 'The pillars swapped you, so look again and go to the half you match now. No pillars this time: the sign over the judges says spread or pairs. In pairs, the first support and first DPS of your colour go left, the second ones go right.', now: (v) => `White is ${way(v.weighing.white[1])}, ${v.weighing.middle}.` },
      { at: W + w.hits[2], text: 'Retrial has just swapped one role. Check once more, then pillars again: supports left, DPS right.', now: (v) => `${v.weighing.retried === 'sup' ? 'Supports' : 'DPS'} were retried. White is ${way(v.weighing.white[2])}.` },
    ],
    wrong: 'The other colour is a KO, from the floor or from a pillar. A pillar with fewer than two people kills everyone.',
  },
  order: {
    idea: 'A loop of four jobs. Each beat, one numbered pair soaks pillars, another stands at the wall to draw two big bolts, and four people wait in the middle. Everyone does each job once.',
    tells: [
      'Your number, 1 to 4, and your colour. Every number is one white and one black player.',
      'Two pillars rise on two of the four cardinals, one white and one black.',
      'The bolts always go to the two people farthest from the boss. Nothing marks them.',
    ],
    steps: [
      ...[0, 1, 2, 3].map((k) => ({
        at: O + o.hits[k],
        text: [
          'Number 1s soak the pillar of their own colour. Number 3s go to the walls on the two cardinals without a pillar: counting clockwise from north, white takes the first and black the second. Everyone else stays in the middle.',
          'Number 2s soak, number 4s go to the walls.',
          'Number 3s soak, number 1s go to the walls.',
          'Number 4s soak, number 2s go to the walls. Your wall job is always two beats away from your pillar.',
        ][k],
        now: (v) => { const on = (n, col) => SLOT_IDS.find((s) => v.order.line[s] === n && v.order.colour[s] === col); return `Pillars: ${on(k, 'white')} ${way(v.order.pillars[k][0])}, ${on(k, 'black')} ${way(v.order.pillars[k][1])}. Walls: ${on((k + 2) % 4, 'white')} and ${on((k + 2) % 4, 'black')}.`; },
      })),
    ],
    wrong: 'Bolts cover 8 yalms. Both jobs leave Magic Vulnerability, so taking a second one too soon kills you. If someone is late to the wall, the bolt goes to whoever is next farthest.',
  },
  custody: {
    idea: 'Two people carry a strike that jumps. One jumps to the nearest person, one to the farthest, twice each. You solve it by choosing in advance who will be nearest and farthest.',
    tells: [
      'Summons: Near on one role, Summons: Far on the other. Everyone else has no debuff, and that is your clue: you help the bearer from your own role.',
      'One pillar in a corner needs two people. Treat that corner as north-east and turn the whole layout with it.',
    ],
    steps: [
      { at: C + c.hits[0], text: 'With the pillar in the north-east: the Near bearer stands south-west of the middle, and the first two of their role continue that line east, 9 yalms apart. The Far bearer goes to the north-west corner, the first of their role to the opposite corner, and the second back to the west wall below the bearer. The last of each role soaks the pillar. "First" means T1 T2 H1 H2, or M1 M2 R1 R2.', now: (v) => `Near ${v.custody.near[0]}, far ${v.custody.far[0]}. Pillar ${way(v.custody.turn[0] + 45)}.` },
      { at: C + c.hits[0] + c.gap, text: 'The strikes jump. Hold your spot even after you have been hit: moving changes who is nearest.' },
      { at: C + c.hits[0] + 2 * c.gap, text: 'Second jump, then the next summons goes out.' },
      { at: C + c.hits[1], text: 'Same again with the roles swapped and the pillar somewhere new.', now: (v) => `Near ${v.custody.near[1]}, far ${v.custody.far[1]}. Pillar ${way(v.custody.turn[1] + 45)}.` },
    ],
    wrong: 'Each strike covers 6 yalms and leaves Magic Vulnerability, so being struck twice kills. If a strike lands on the wrong person, look at who was closest or farthest at that instant.',
  },
  appeal: {
    idea: 'Three verdicts are shown, then carried out without painting the floor again. Every one of them swaps your colour, and the castbar can turn the whole set around.',
    tells: [
      'Appeal: Upheld means exactly as shown. Appeal: Overturned means white and black trade places in all three.',
      'The judges show three painted floors, numbered.',
    ],
    steps: [
      { at: A + a.shown[2] + 1, text: 'Turn it into one list of where white will be. If overturned, flip each one. Then, since you swap colour each time, you follow: my colour, the other, my colour.', now: (v) => `${v.appeal.overturned ? 'Overturned' : 'Upheld'}. White will be ${v.appeal.white.map(way).join(', ')}.` },
      ...[0, 1, 2].map((k) => ({
        at: A + a.hits[k],
        text: ['Start close to the middle on the half that matches you.', 'You have swapped. Check your debuff, then step to where that colour is now.', 'Swapped again, and this time everyone also spreads. Supports left, DPS right, the first of each close and the second far.'][k],
        now: (v) => `White ${way(v.appeal.white[k])}, black ${way(v.appeal.white[k] + 180)}.`,
      })),
    ],
    wrong: 'If you die on the second or third, you most likely forgot that you had swapped.',
  },
};

export default {
  id: 'vigil-v3', name: 'The Long Vigil strat',
  notes: 'Facing the boss from your half, supports go left and DPS go right. Whenever two people could take the same job, the order is T1 T2 H1 H2 and M1 M2 R1 R2.',
  lineup: LINEUP, waymarks: MARKS, steps, guide,
};
