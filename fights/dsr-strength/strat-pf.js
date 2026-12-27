// Party finder strat for Strength of the Ward, as data. Bots read this and nothing else.
//
// Group 1 (T1 H1 M1 R1) takes the safe wedge at a number, group 2 the one at a letter. Opposite marks share a colour.
import { bearing } from '../../shared/geometry.js';
import { T } from './fight.js';

const MARK = 19.8;
const waymarks = Object.fromEntries(['A', 'B', 'C', 'D', '1', '2', '3', '4'].map((m, i) => [m, bearing(MARK, i * 45)]));

const lineup = {
  T1: [0, -6], T2: [3, -6], H1: [-3, 6], H2: [3, 6], M1: [-5, 3], M2: [5, 3], R1: [-6, 6], R2: [6, 6],
};

// Facing the middle from the wall: tank in front, healer at the wall, melee left, ranged right.
const spread = { H: [19.5, 0], T: [12.6, 0], M: [19.5, 17], R: [19.5, -17] };
const byNear = (rows) => Object.fromEntries(Object.entries(rows).flatMap(([near, row]) => Object.entries(row).map(([kind, spot]) => [`${near}-${kind}`, spot])));
const everyNear = (row) => ({ 0: row, 1: row, 2: row, 3: row, 4: row });

// Small offsets so a stacked group is four people and not one.
const huddle = (r, b) => ({ T: [r - 0.4, b], H: [r + 0.4, b], M: [r, b + 5], R: [r, b - 5] });

// Tanks wait on the line their paladin's tether will take, hold it, then cross to the far side of the stack.
const GRAB = {
  T1: { frame: 'tether', at: [-1, 0.4, 19.5, 16] },
  T2: { frame: 'tether', at: [1, 0.4, 19.5, -16] },
};

// The paladins face where Thordan will land, so everyone can go as soon as the markers are out.
const sort = {
  id: 'sort', at: T.marks + 0.05, by: T.tethers, frame: 'thordan', key: ['mark', 'place'],
  spots: {
    'leap-0': [20, -98], 'leap-1': [20, 180], 'leap-2': [20, 98],
    'stack-0': [19.3, -8], 'stack-1': [19.3, 0], 'stack-2': [19.3, 8],
    'tank-T1': GRAB.T1, 'tank-T2': GRAB.T2,
  },
};

export default {
  id: 'pf',
  name: 'Party finder strat',
  notes: 'Group 1 numbers, group 2 letters. Tank in front, healer at the wall, melee left, ranged right. When the blue markers appear, the bots work out the shortest split from where everyone is standing, you included, and commit to it; the unmarked three split the towers in front of Thordan the same way. T1 takes the left paladin, T2 the right, and they cross.',
  lineup,
  waymarks,
  // Worked out once from where people stand at that moment, player included, then never changed.
  splits: [
    { at: T.marks, mark: 'leap', frame: 'thordan', spots: [[20, -98], [20, 180], [20, 98]] },
    { at: T.marks, mark: 'stack', frame: 'thordan', spots: [[12, -45], [12, 0], [12, 45]] },
  ],
  steps: [
    { id: 'opener', at: 0, spots: lineup },
    {
      id: 'spread', at: T.knights + 0.8, by: T.rings[0], frame: 'wedge', key: ['near', 'kind'],
      spots: byNear({ ...everyNear(spread), 0: { ...spread, T: [14, 0] } }),
    },
    // The first ring has gone off. If the quake is close, the tank steps into the middle of it, which is
    // now safe, and the rest hold. Otherwise everyone walks up to just short of the second ring.
    {
      id: 'ring2', at: T.rings[0] + 0.05, by: T.rings[1], frame: 'wedge', key: ['near', 'kind'],
      spots: byNear({
        0: { ...spread, T: [8, 0] },
        1: { ...spread, T: [6.8, 0] },
        2: { H: [11.5, 0], T: [12.6, 0], M: [12.5, 10], R: [12.5, -10] },
        3: { H: [8.6, 0], T: [7.5, 0], M: [8.2, 11], R: [8.2, -11] },
        4: { H: [7.6, 0], T: [6.6, 0], M: [7.2, 9], R: [7.2, -9] },
      }),
    },
    // Second ring gone: stack up next to Thordan, inside the third.
    {
      id: 'mercystack', at: T.rings[1] + 0.05, by: T.mercyLock, frame: 'wedge', key: ['near', 'kind'],
      spots: byNear({ 0: huddle(5, 0), 1: huddle(5, 0), 2: huddle(5, 0), 3: huddle(4, 0), 4: huddle(4, 0) }),
    },
    { id: 'mercydodge', at: T.mercyLock + 0.05, by: T.mercyHit, frame: 'wedge', key: ['kind'], spots: huddle(6, 55) },
    sort,
    // Everyone has seen who is beside them, so close up for the shared hit, clear of the tanks' charges.
    { ...sort, id: 'stack', at: T.tethers + 1, by: T.leaps, spots: { ...sort.spots, 'stack-0': [19.4, -2], 'stack-1': [18.8, 0], 'stack-2': [19.4, 2] } },
    {
      id: 'towers', at: T.rageHit + 0.05, by: T.towers, frame: 'thordan', key: ['mark', 'place'],
      spots: {
        'leap-0': [12, -90], 'leap-1': [12, 180], 'leap-2': [12, 90],
        'stack-0': [12, -45], 'stack-1': [12, 0], 'stack-2': [12, 45],
        'tank-T1': [19.5, 16], 'tank-T2': [19.5, -16],
      },
    },
  ],
};
