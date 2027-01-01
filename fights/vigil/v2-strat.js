// The bots' plan for V2S, and the text behind the Explain button.
import { T, AT, LANDINGS } from './v2.js';
import { LINEUP, MARKS, CLOCK, PAIR, SLOT_IDS, way, clump } from './lib.js';

const C = T.chain;
const c = AT.chain;
const A = T.anchors;
const a = AT.anchors;
const P = T.pearls;
const p = AT.pearls;
const H = T.tide;
const h = AT.tide;

// Around an orb: clock spots for spread, or tank and melee on one cardinal and healer and ranged on another.
const around = Object.fromEntries(SLOT_IDS.flatMap((s) => [
  [`spread-${s}`, [3.8, CLOCK[s]]],
  [`pairs-${s}`, [3.8, PAIR[s] + ('TH'.includes(s[0]) ? -5 : 5)]],
]));

// Looking at the wave. Left to right: main tank, healer 1, healer 2, off tank; melee 1, ranged 1, ranged 2, melee 2.
const LANE = { T1: 0, H1: 1, H2: 2, T2: 3, M1: 0, R1: 1, R2: 2, M2: 3 };
const across = Object.fromEntries(SLOT_IDS.flatMap((s) => [
  [`light-${s}`, [LANDINGS[LANE[s]], -8]],
  [`heavy-${s}`, [[-15, -5.5, 5.5, 15][LANE[s]], [-1, -3.5, -3.5, -1][LANE[s]]]],
]));

// Falling Pearls: around the edge of your own half, from the north.
const EDGE = { T1: 21, M1: 21, H1: 66, R1: 66, H2: 114, R2: 114, T2: 159, M2: 159 };
const HOLD = Object.fromEntries(SLOT_IDS.map((s) => [s, [Math.sin((EDGE[s] * Math.PI) / 180) * 17, -Math.cos((EDGE[s] * Math.PI) / 180) * 17]]));

const steps = [
  { id: 'start', at: 0, spots: LINEUP },
  { id: 'chain', at: C - 1, spots: LINEUP },
  ...[0, 1, 2].map((k) => ({ id: `chain${k}`, at: C + (k ? c.hits[k - 1] + 0.1 : c.shown + 1.5), by: C + c.hits[k], frame: `chain.orb${k}`, key: [`chain.k${k}`, 'slot'], spots: around })),

  { id: 'anchors', at: A - 1, spots: LINEUP },
  { id: 'wave0', at: A + a.waves[0] - 7, by: A + a.waves[0], frame: 'anchors.wave0', key: ['anchors.j0', 'slot'], spots: across },
  { id: 'land0', at: A + a.waves[0] + 0.05, frame: 'anchors.wave0', key: ['anchors.j0', 'slot'], spots: landed() },
  { id: 'wave1', at: A + a.waves[0] + 2.8, by: A + a.waves[1], frame: 'anchors.wave1', key: ['anchors.j1', 'slot'], spots: across },
  { id: 'land1', at: A + a.waves[1] + 0.05, frame: 'anchors.wave1', key: ['anchors.j1', 'slot'], spots: landed() },
  { id: 'surge', at: A + a.waves[1] + 2.5, by: A + a.surge, frame: 'anchors.surge', spots: pairSpots(2.2) },
  { id: 'surged', at: A + a.surge + 0.05, frame: 'anchors.surge', spots: pairSpots(15.2) },

  { id: 'pearls', at: P - 1, frame: 'pearls.side', spots: HOLD },
  ...[0, 1, 2, 3].map((k) => ({
    id: `pearl${k}`, at: P + p.hits[k] + 0.5, by: P + p.hits[k] + p.hold, key: [`pearls.s${k}`, 'slot'],
    spots: Object.fromEntries(SLOT_IDS.flatMap((s) => [[`hold-${s}`, { frame: 'pearls.side', at: HOLD[s] }], [`well-${s}`, { frame: 'pearls.mine', at: [0, 0] }], [`done-${s}`, { frame: 'pearls.side', at: [1.2, 0] }]])),
  })),

  { id: 'tide', at: H - 1, spots: LINEUP },
  ...[0, 1].flatMap((k) => [
    { id: `tide${k}a`, at: H + (k ? h.hits[1] + 0.1 : h.shown + 1.5), by: H + h.hits[2 * k], frame: `tide.a${k}`, key: [`tide.k${k}`, 'slot'], spots: around },
    { id: `tide${k}b`, at: H + h.waves[k] + 0.05, by: H + h.hits[2 * k + 1], frame: `tide.b${k}`, key: [`tide.k${k}`, 'slot'], spots: around },
  ]),
  { id: 'over', at: T.end - 1, spots: clump(4) },
];

function landed() {
  return Object.fromEntries(Object.entries(across).map(([k, [x, d]]) => [k, k.startsWith('light') ? [x, d + 16] : [x, d]]));
}
function pairSpots(r) { return Object.fromEntries(SLOT_IDS.map((s) => [s, [r, PAIR[s]]])); }

const KIND = { spread: 'spread', pairs: 'pairs' };
const guide = {
  chain: {
    idea: 'Everything is already on the floor, moving. Orbs slide along chains and go off when they reach the end, so you read the whole mechanic at once and then walk it.',
    tells: [
      'A hollow ring orb hits the whole room except 6 yalms around it: be inside. A solid orb hits around itself: be away.',
      'The small orb riding above is the second half: eight darts is a spread, four linked pairs is stacks of two. They fire as cones out of the orb, so what matters is your direction from it.',
      'Orbs on a shorter chain land first.',
    ],
    steps: [
      ...[0, 1].map((k) => ({
        at: C + c.hits[k],
        text: k ? 'Walk a quarter of the way round to the next ring orb. The solid one opposite it is the trap.' : 'Go to the closest ring orb and take your clock spot around it: tanks north and south, healers west and east, the rest on the corners. For pairs, melee join their tank and ranged join their healer.',
        now: (v) => `${way(v.chain.at[k])}, ${KIND[v.chain.kinds[k]]}.`,
      })),
      { at: C + c.hits[2], text: 'The last orb is in the middle of the room. Ring: stand right under the boss. Solid: stand more than 9 yalms out. Same clock spots either way.', now: (v) => `${v.chain.mid === 'ring' ? 'Ring, go in' : 'Solid, stay out'}, ${KIND[v.chain.kinds[2]]}.` },
    ],
    wrong: 'Two people in the same direction on a spread, or one person alone on a pair, is a KO.',
  },
  anchors: {
    idea: 'The wave is the only way to reach the wells in time, so you have to be hit by it from the right place. Half the party is too heavy to move and has a different job. Then you swap.',
    tells: [
      'Adrift means the wave will carry you 16 yalms. Anchored means it will not, and you burst for 5 yalms once it has passed.',
      'The wall of water at the edge shows where the wave comes from.',
      'Four wells in a row across the wave. Each needs one person who has not just burst.',
    ],
    steps: [
      ...[0, 1].map((k) => ({
        at: A + a.waves[k] - 0.05,
        text: k ? 'Same again with the jobs swapped and the wave from another side.' : 'Adrift: stand upstream, in line with your well, 16 yalms before it. Looking at the wave, left to right: T1 H1 H2 T2, or M1 R1 R2 M2. Anchored: spread out upstream of the wells, in the same order.',
        now: (v) => `Wave from the ${way(v.anchors.sides[k])}. ${(v.anchors.first === 'sup') === (k === 0) ? 'DPS' : 'Supports'} are carried.`,
      })),
      { at: A + a.waves[1] + a.land, text: 'You land in the well. Do not use knockback immunity here: you would be 16 yalms short.' },
      { at: A + a.surge - 0.05, text: 'Now everyone is adrift and the push comes from the boss. Four wells, two people each. Stand just off the middle, pointing at your pair\'s well.', now: (v) => (v.anchors.corner ? 'Wells on the corners: everyone turns one step clockwise from their cardinal.' : 'Wells on the cardinals.') },
      { at: A + a.surge + a.land, text: 'T1 and M1 north, H2 and R2 east, T2 and M2 south, H1 and R1 west. If the wells are on corners, turn clockwise.' },
    ],
    wrong: 'An empty well kills everyone. Bursting leaves Water Resistance Down, so an Anchored player who steps into a well dies to it. Being pushed past the edge is the death wall.',
  },
  pearls: {
    idea: 'One support and one DPS are struck every 2.6 seconds in random order. Being struck is what lets you hold a pearl well, and your well appears right away while others are still waiting to be struck.',
    tells: [
      'There is no warning for who is next. Supports own the west half, DPS the east half.',
      'Once struck you carry Drowned Pearl, and a new well opens on your side, close to the boss.',
    ],
    steps: [
      { at: P + p.hits[0], text: 'Be spread before the first strike and do not move until you are struck. Stand along the edge of your half. From north to south: T1 H1 H2 T2 in the west, M1 R1 R2 M2 in the east.', now: (v) => `Order this pull: ${v.pearls.order.sup.join(' ')} and ${v.pearls.order.dps.join(' ')}.` },
      ...[1, 3].map((k) => ({ at: P + p.hits[k], text: k === 1 ? 'Struck? Run straight in to the new well on your side. People still waiting stay at the edge.' : 'The fourth well opens where the first one was. If you were struck first, step out to the boss once yours has gone off.' })),
      { at: P + p.hits[0] + p.hold, text: 'Wells go off about 6 seconds after the strike, in the order people were struck. Stay in yours until it does.' },
      { at: P + p.hits[3] + p.hold, text: 'Last two wells, then back to the boss.' },
    ],
    wrong: 'Strikes cover 6 yalms and kill anyone else inside. A well kills anyone without Drowned Pearl, and an empty well kills everyone.',
  },
  tide: {
    idea: 'Tidechain and the wave together. The ring orb you need next is on the far side of the room, and the wave is what takes you there.',
    tells: ['Ring orbs in opposite pairs, one of each pair slightly ahead of the other.', 'The wall of water behind the first orb of each pair.', 'The rider on the second orb: spread or pairs.'],
    steps: [0, 1].flatMap((k) => [
      {
        at: H + h.hits[2 * k],
        text: k ? 'Walk a quarter round to the next early ring, and take the formation for the orb opposite it.' : 'Go into the early ring, by the wall of water. Already stand in the formation the far orb asks for, because the wave moves everyone together and keeps the shape.',
        now: (v) => `Start ${way(v.tide.from[k])}, in ${v.tide.kinds[k] === 'spread' ? 'spread' : 'pairs'} formation.`,
      },
      { at: H + h.hits[2 * k + 1], text: 'The wave carries everyone 18 yalms, straight into the second ring. Hold still and let the cones go out.', now: (v) => `Land ${way(v.tide.from[k] + 180)}.` },
    ]),
    wrong: 'Knockback immunity leaves you behind in a ring that has already gone off, and the next one covers everything outside itself.',
  },
};

export default {
  id: 'vigil-v2', name: 'The Long Vigil strat',
  notes: 'Clock spots: main tank north, off tank south, healers west and east, melee south corners, ranged north corners. Pairs are tank with melee and healer with ranged. In waves, stand in order from left to right looking at the water.',
  lineup: LINEUP, waymarks: MARKS, steps, guide,
};
