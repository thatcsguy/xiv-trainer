// A common party-finder approach, as data. Bots read this and nothing else.
//
// Each step: from time `at`, if `when` matches this pull's rolls, stand at `spots` in `frame`.
// `by` is when you need to be there (bots sprint if they would be late).
// `spots` is keyed by slot, or by the tags listed in `key` joined with "-".
//
// Quadrants, facing north: R1+T1 NW, M1+H1 SW, R2+T2 NE, M2+H2 SE. Partners are the same pairs.
import { T, DANCE_HITS } from './fight.js';

const at = (r, deg) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)];

const lineup = {
  T1: [0, -5], T2: [4, -3], M1: [-4, 3], M2: [4, 3], H1: [-6, 7], H2: [6, 7], R1: [-8, 1], R2: [8, 1],
};

// Clock spots for the dance, with healers and melee swapped from the usual clock.
const CLOCK = { T1: 0, R2: 45, M2: 90, H2: 135, T2: 180, H1: 225, M1: 270, R1: 315 };
const dance = (radii) => Object.fromEntries(Object.entries(CLOCK).map(([slot, deg]) => [slot, at(radii[slot[0]], deg)]));

// Supports bait the first two sets, DPS the last two.
const IN_FIRST = dance({ T: 3.2, M: 8.6, R: 9.0, H: 9.6 });
const OUT_FIRST = dance({ T: 11.2, R: 12.8, M: 14, H: 18.5 });
const IN_LAST = dance({ M: 3.2, H: 8.7, T: 8.8, R: 9.6 });
const OUT_LAST = dance({ M: 11.2, H: 12.8, T: 14, R: 18.5 });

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

const cageKeys = (len, moving) => ({
  [`sup-${len}-2`]: [0, -2], [`sup-${len}-3`]: [0, -2], [`dps-${len}-2`]: [0, -2], [`dps-${len}-3`]: [0, -2],
  [`sup-${moving}-2`]: [-2, -1], [`dps-${moving}-2`]: [2, -1],
  [`sup-${moving}-3`]: [-2, 2], [`dps-${moving}-3`]: [2, 2],
});

const pairs2 = { 'sup-3': [4, -14], 'sup-2': [4, 14], 'dps-2': [3, 0], 'dps-3': [14, 0] };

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
  {
    id: 'edge1spread', at: T.stars1 + 4, by: T.stars1 + 10.4, frame: 'quad', when: { stars1: 'spread' },
    spots: {
      T1: [1, 1], T2: [7.7, 7.7],
      M1: [7.7, 1], H1: [14.3, 1.5], R1: [17.5, 8.3],
      M2: [1, 7.7], H2: [1.5, 14.3], R2: [8.3, 17.5],
    },
  },
  {
    id: 'edge1pairs', at: T.stars1 + 4, by: T.stars1 + 10.4, frame: 'quad', when: { stars1: 'pairs' },
    spots: {
      T1: [1.6, 2.2], R1: [2.2, 1.6], M1: [14, 3.2], H1: [14.4, 2.6],
      T2: [8.2, 8.4], R2: [8.6, 8.0], M2: [3.2, 14], H2: [2.6, 14.4],
    },
  },
  { id: 'jolt', at: T.jolt - 3.8, by: T.jolt + 4.5, spots: { ...lineup, T1: [0, -7], T2: [5, 5], M1: [-4, 4] } },

  // Electrope Edge 2
  { id: 'edge2wait', at: T.edge2 + 1, spots: lineup },
  { id: 'cage1', at: T.cage1 - 6, by: T.cage1, frame: 'cage1', key: ['group', 'len', 'n'], spots: cageKeys('long', 'short') },
  { id: 'edge2mid', at: T.cage1 + 0.3, spots: lineup },
  {
    id: 'edge2spread', at: T.stars2 + 4, by: T.stars2 + 10.4, frame: 'half', when: { stars2: 'spread' },
    spots: {
      R1: [-8, -13], T1: [0, -10], R2: [8, -13],
      H1: [-6, 0], H2: [6, 0],
      M1: [-8, 13], T2: [0, 10], M2: [8, 13],
    },
  },
  { id: 'edge2pairs', at: T.stars2 + 4, by: T.stars2 + 10.4, frame: 'halfOut', when: { stars2: 'pairs' }, key: ['group', 'n'], spots: pairs2 },
  { id: 'cage2', at: T.cage2 - 6.2, by: T.cage2, frame: 'cage2', key: ['group', 'len', 'n'], spots: cageKeys('short', 'long') },
  { id: 'bolt', at: T.cage2 + 0.6, by: T.bolt + 5, spots: Object.fromEntries(Object.keys(lineup).map((s, i) => [s, [Math.cos(i) * 1.2, 5 + Math.sin(i) * 1.2]])) },
];

export default {
  id: 'pf',
  name: 'Party Finder standard',
  notes: 'R/T/M/H lines, swapped-clock dance, supports west and DPS east for Lightning Cage, main tank invulns Wicked Jolt.',
  lineup,
  steps: steps.sort((a, b) => a.at - b.at),
  uses: [{ slot: 'T1', ability: 'invuln', at: T.jolt + 3.5 }],
};
