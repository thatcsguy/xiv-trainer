// A common party-finder approach, as data. Bots read this and nothing else.
//
// Each step: from time `at`, if `when` matches this pull's rolls, stand at `spots` in `frame`.
// `by` is when you need to be there (bots sprint if they would be late).
// `spots` is keyed by slot, or by the tags listed in `key` joined with "-".
//
// Quadrants for Witch Hunt, facing north: R1+T1 NW, M1+H1 SW, R2+T2 NE, M2+H2 SE.
import { T, DANCE_HITS } from './fight.js';

const at = (r, deg) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)];

const lineup = {
  T1: [0, -5], T2: [4, -3], M1: [-4, 3], M2: [4, 3], H1: [-6, 7], H2: [6, 7], R1: [-8, 1], R2: [8, 1],
};

// Letters on the intercardinals, each centred on the edge of the 10y point-blank circle.
const EDGE = 10 * Math.SQRT1_2;
const waymarks = { A: [-EDGE, -EDGE], B: [EDGE, -EDGE], C: [EDGE, EDGE], D: [-EDGE, EDGE] };

// Clock spots for the dance, with healers and melee swapped from the usual clock.
const CLOCK = { T1: 0, R2: 45, M2: 90, H2: 135, T2: 180, H1: 225, M1: 270, R1: 315 };
const dance = (radii) => Object.fromEntries(Object.entries(CLOCK).map(([slot, deg]) => [slot, at(radii[slot[0]], deg)]));

// Supports bait the first two sets, DPS the last two.
// Intercardinals step from just inside their letter to just past it, or to the corner where four tiles meet (14.2y).
const IN_FIRST = dance({ T: 3.2, M: 8.6, R: 9.0, H: 9.6 });
const OUT_FIRST = dance({ T: 10.6, R: 11.6, M: 12.8, H: 14.2 });
const IN_LAST = dance({ M: 3.2, H: 8.7, T: 8.8, R: 9.6 });
const OUT_LAST = dance({ M: 10.6, H: 11.6, T: 12.8, R: 14.2 });

const danceSteps = DANCE_HITS.flatMap((hit, i) => {
  const from = i === 0 ? T.narrow + 1.5 : DANCE_HITS[i - 1] + 0.1;
  const inSpots = i < 2 ? IN_FIRST : IN_LAST;
  const outSpots = i < 2 ? OUT_FIRST : OUT_LAST;
  const donutFirst = i % 2 === 0;
  return [
    { id: `dance${i + 1}`, at: from, by: hit, when: { dance: 'narrowing' }, spots: donutFirst ? inSpots : outSpots },
    { id: `dance${i + 1}`, at: from, by: hit, when: { dance: 'widening' }, spots: donutFirst ? outSpots : inSpots },
  ];
});

// Second Witch Hunt hit: everyone stays in their row, lined up on whichever part is now safe.
// Whoever was not just hit takes the baits, so partners (R/T and M/H) swap inner and outer rows.
const NEAR = 3.4;
const FAR = 15;
const side = { R1: -1, T1: -1, M1: -1, H1: -1, R2: 1, T2: 1, M2: 1, H2: 1 };
const north = { R1: -1, T1: -1, R2: -1, T2: -1, M1: 1, H1: 1, M2: 1, H2: 1 };
const isSup = (s) => 'TH'.includes(s[0]);
const nearFar = (nearGroup) => Object.fromEntries(Object.keys(side).map((s) =>
  [s, [side[s], north[s] * (isSup(s) === (nearGroup === 'sup') ? NEAR : FAR)]]));
const huntSteps = [
  ['sup', 'closest', 'dps'], ['sup', 'farthest', 'sup'], ['dps', 'closest', 'sup'], ['dps', 'farthest', 'dps'],
].map(([huntRole, huntBait, nearGroup]) => ({
  id: 'hunt2', at: T.hunt1 + 1.5, by: T.hunt2, frame: 'hunt2', when: { huntRole, huntBait }, spots: nearFar(nearGroup),
}));

// Rows from north to south: ranged, tank, melee, healer.
const lanes = { R1: [-1, 0], T1: [-1, 1], M1: [-1, 2], H1: [-1, 3], R2: [1, 0], T2: [1, 1], M2: [1, 2], H2: [1, 3] };

// Lightning Cage: the safe tile is south. Looking at the boss from it, supports explode left, DPS right.
// Two hits go to the side tiles just ahead, three hits go to the far corners.
const cageKeys = (safe, exploding) => ({
  [`sup-${safe}-2`]: [0, 2], [`sup-${safe}-3`]: [0, 2], [`dps-${safe}-2`]: [0, 2], [`dps-${safe}-3`]: [0, 2],
  [`sup-${exploding}-2`]: [-2, 1], [`dps-${exploding}-2`]: [2, 1],
  [`sup-${exploding}-3`]: [-2, -2], [`dps-${exploding}-3`]: [2, -2],
});

const steps = [
  { id: 'opener', at: 0, spots: lineup },
  { id: 'flight1', at: T.flight + 4.2, by: T.flight + 9, frame: 'flight1', spots: lanes },
  { id: 'hunt1', at: T.hunt + 1, by: T.hunt1, frame: 'hunt1', spots: lanes },
  ...huntSteps,
  { id: 'dancewait', at: T.narrow - 0.6, spots: lineup },
  ...danceSteps,
  { id: 'regroup', at: DANCE_HITS[3] + 0.3, spots: lineup },

  // Electrope Edge 1: cardinals while the corners are zapped, then the safe quadrant.
  {
    id: 'cardinals', at: T.edge1 + 1,
    spots: { T1: [0, -6], T2: [6, 0], M1: [-6, 0], M2: [0, 6], H1: [-9, 0], H2: [0, 9], R1: [0, -10], R2: [10, 0] },
  },
  // Tanks and melees always get the square next to the boss; healers and ranged take the arms.
  {
    id: 'edge1spread', at: T.stars1 + 4, by: T.stars1 + 10.4, frame: 'quad', when: { stars1: 'spread' },
    spots: {
      T1: [1.2, 1.2], T2: [8.8, 8.8], M1: [8.8, 1.2], M2: [1.2, 8.8],
      H1: [15.5, 1.2], R1: [17.5, 7.8], H2: [1.2, 15.5], R2: [7.8, 17.5],
    },
  },
  {
    id: 'edge1pairs', at: T.stars1 + 4, by: T.stars1 + 10.4, frame: 'quad', when: { stars1: 'pairs' },
    spots: {
      T1: [7.6, 2.4], M1: [8.2, 1.9], T2: [2.4, 7.6], M2: [1.9, 8.2],
      H1: [15.3, 4.2], R1: [15.9, 3.7], H2: [4.2, 15.3], R2: [3.7, 15.9],
    },
  },
  { id: 'jolt', at: T.jolt - 3.8, by: T.jolt + 4.5, spots: { ...lineup, T1: [0, -7], T2: [5, 5], M1: [-4, 4] } },

  // Electrope Edge 2
  // Clock spots, so every Witchgleam line hits one person and is easy to count.
  {
    id: 'edge2clock', at: T.edge2 + 1,
    spots: { T1: [0, -9], R2: [7, -7], H2: [7.8, 0], M2: [7, 7], T2: [0, 7.5], M1: [-7, 7], H1: [-7.8, 0], R1: [-7, -7] },
  },
  { id: 'cage1', at: T.cage1 - 6, by: T.cage1, frame: 'tile', key: ['group', 'len', 'n'], spots: cageKeys('long', 'short') },
  { id: 'edge2mid', at: T.cage1 + 0.3, spots: lineup },
  // Both of these treat the halfroom cleave as north.
  {
    id: 'edge2spread', at: T.stars2 + 4, by: T.stars2 + 10.4, frame: 'cleaveNorth', when: { stars2: 'spread' },
    spots: {
      M1: [-9, 1.2], T1: [0, 1.2], M2: [9, 1.2],
      H1: [-18.4, 8], T2: [0, 10], R2: [18.4, 8],
      H2: [-10, 16.2], R1: [10, 16.2],
    },
  },
  {
    // `n` already counts the hit a long debuff takes here, so each pair is one short and one long.
    id: 'edge2pairs', at: T.stars2 + 4, by: T.stars2 + 10.4, frame: 'cleaveNorth', when: { stars2: 'pairs' }, key: ['group', 'n'],
    spots: { 'sup-2': [-9, 1.6], 'sup-3': [0, 1.4], 'dps-2': [9.5, 1.6], 'dps-3': [0, 9.8] },
  },
  { id: 'cage2', at: T.cage2 - 6.2, by: T.cage2, frame: 'tile', key: ['group', 'len', 'n'], spots: cageKeys('short', 'long') },
  { id: 'bolt', at: T.cage2 + 0.6, by: T.bolt + 5, spots: Object.fromEntries(Object.keys(lineup).map((s, i) => [s, [Math.cos(i) * 1.2, 5 + Math.sin(i) * 1.2]])) },
];

export default {
  id: 'pf',
  name: "Patrick's strat",
  notes: 'R/T/M/H lines, swapped-clock dance, clock spots for the counted hits, supports left and DPS right for Lightning Cage, main tank invulns Wicked Jolt.',
  lineup,
  waymarks,
  steps: steps.sort((a, b) => a.at - b.at),
  uses: [{ slot: 'T1', ability: 'invuln', at: T.jolt + 3.5 }],
};
