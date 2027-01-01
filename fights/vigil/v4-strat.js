// The bots' plan for V4S, and the text behind the Explain button.
import { T, AT, safeCorner } from './v4.js';
import { LINEUP, MARKS, CLOCK, SLOT_IDS, way, clump } from './lib.js';
import { bearing } from '../../shared/geometry.js';

const S = T.steps;
const s_ = AT.steps;
const C = T.clock;
const c = AT.clock;
const M = T.moonset;
const m = AT.moonset;
const D = T.dream;
const d = AT.dream;

const LP1 = ['T1', 'H1', 'M1', 'R1'];
const nudge = { T: [0.9, -5], H: [0, 0], M: [-0.9, 5], R: [0, 8] };
// Group 1 close to the boss, group 2 further out, both towards the safe corner.
const company = Object.fromEntries(SLOT_IDS.map((s) => [s, LP1.includes(s) ? [5 - nudge[s[0]][0], nudge[s[0]][1]] : [13 + nudge[s[0]][0], nudge[s[0]][1] / 2]]));
const hearth = (r = 2.2) => Object.fromEntries(SLOT_IDS.map((s) => [`hearth-${s}`, { frame: 'arena', at: bearing(r, CLOCK[s]) }]));
const CARDINAL = { T1: 0, H2: 90, T2: 180, H1: 270, R1: 0, R2: 90, M2: 180, M1: 270 };
const byJob = (o) => Object.fromEntries(SLOT_IDS.map((s) => [s, o[s[0]]]));
const sideStack = byJob({ T: [8.5, 0], H: [9.5, 4], M: [8.5, -5], R: [10, -3] });
const trail = byJob({ T: [8.4, -22], H: [9.6, -18], M: [8.4, -28], R: [9.6, -26] });

const spread = { T1: [-5.5, 3.2], T2: [5.5, 3.2], M1: [-16.2, 3.2], M2: [16.2, 3.2], H1: [-11, 13], H2: [11, 13], R1: [0, 9.8], R2: [0, 18] };
const pairs = { T1: [-6.5, 3], M1: [-7.5, 3.5], T2: [6.5, 3], M2: [7.5, 3.5], H1: [-6.5, 13], R1: [-7.5, 13], H2: [6.5, 13], R2: [7.5, 13] };
const tight = { T1: [-1, 3], M1: [-2, 3.3], H1: [-1, 4.6], R1: [-2, 4.3], T2: [1, 3], M2: [2, 3.3], H2: [1, 4.6], R2: [2, 4.3] };
const counsel = Object.fromEntries(SLOT_IDS.map((s) => [s, [Math.sin(CLOCK[s]) * 1.5, 9 + Math.cos(CLOCK[s]) * 1.5]]));

const steps = [
  { id: 'start', at: 0, spots: LINEUP },
  { id: 'steps', at: S - 1, spots: LINEUP },
  ...[0, 1, 2].map((n) => ({ id: `steps${n}`, at: S + (n ? s_.hits[n - 1] + 0.1 : s_.shown[5] + 1), by: S + s_.hits[n], frame: `steps.wave${n}`, spots: company, face: n === 2 ? 'away' : undefined })),

  { id: 'clock', at: C - 1, spots: LINEUP },
  ...[0, 1, 2].map((k) => ({
    id: `fire${k}`, at: C + [c.debuffs + 2, c.glass[0] + 0.1, c.glass[1] + 0.1][k], by: C + c.fires[k], key: [`clock.f${k}`, 'slot'],
    spots: { ...hearth(), ...Object.fromEntries(SLOT_IDS.map((s) => [`burn-${s}`, { frame: 'clock.side', at: [18.8, 0] }])) },
  })),
  ...[0, 1].map((k) => ({
    id: `glass${k}`, at: C + (k ? c.mark : c.fires[0]) + 0.1, by: C + c.glass[k], key: [`clock.f${k}`, 'slot'],
    spots: { ...hearth(), ...Object.fromEntries(SLOT_IDS.map((s) => [`burn-${s}`, { frame: `clock.glass${k}`, at: [14] }])) },
  })),
  {
    id: 'mark', at: C + c.fires[1] + 0.1, by: C + c.mark, key: ['clock.end', 'slot'],
    spots: Object.fromEntries(SLOT_IDS.flatMap((s) => [[`dark-${s}`, { frame: 'clock', at: [12, CARDINAL[s]] }], [`rest-${s}`, { frame: 'clock', at: [2, CARDINAL[s]] }]])),
  },
  { id: 'ashes', at: C + c.fires[2] + 0.1, spots: clump(2.2) },
  {
    id: 'clockend', at: C + c.rewind + 0.02, face: 'away', key: ['clock.end', 'slot'],
    spots: Object.fromEntries(SLOT_IDS.flatMap((s) => [[`dark-${s}`, { frame: 'clock', at: [12, CARDINAL[s]] }], [`rest-${s}`, { frame: 'clock', at: [2, CARDINAL[s]] }]])),
  },

  { id: 'moonset', at: M - 1, spots: LINEUP },
  { id: 'moon0', at: M + m.debuffs + 1, by: M + m.stacks[0], frame: 'moonset.side0', spots: sideStack },
  ...[0, 1, 2, 3, 4].map((k) => ({ id: `arc${k}`, at: M + (k ? m.hits[k - 1] : m.stacks[0]) + 0.1, by: M + m.hits[k], frame: `moonset.arc${k}`, spots: trail })),
  { id: 'arc5', at: M + m.hits[4] + 0.1, by: M + m.hits[5], frame: 'moonset.arc5', spots: byJob({ T: [6, 0], M: [18.5, 5], R: [18.5, -22.5], H: [18.5, -50] }) },
  { id: 'moonfall', at: M + m.hits[5] + 0.1, by: M + m.fall, frame: 'moonset.side1', spots: byJob({ T: [2.4, 0], H: [3, 8], M: [2.4, -10], R: [3, -5] }) },
  { id: 'moon1', at: M + m.fall + 0.05, by: M + m.stacks[1], frame: 'moonset.side1', spots: byJob({ T: [14, 0], H: [15, 3], M: [14, -4], R: [15, -2] }) },

  { id: 'dream', at: D - 1, spots: LINEUP },
  { id: 'dream0', at: D + d.hits[0] - 5 + 0.6, by: D + d.hits[0], frame: 'dream.safe0', spots: pairs },
  { id: 'dreammark', at: D + d.hits[0] + 0.1, by: D + d.mark, frame: 'dream.safe2', spots: spread },
  { id: 'dream1', at: D + d.mark + 0.1, by: D + d.hits[1], frame: 'dream.orb', spots: tight },
  { id: 'dream2', at: D + d.hits[1] + 1.6, by: D + d.hits[2], frame: 'dream.mine', spots: counsel },
  { id: 'dreamend', at: D + d.rewind + 0.02, frame: 'dream.safe2', face: 'away', spots: spread },
  { id: 'over', at: T.end - 1, spots: clump(4) },
];

const stacked = (v, k) => v.moonset.targets[k];
const flexed = (v, k) => SLOT_IDS.filter((s) => v.moonset.side[k][s] !== (LP1.includes(s) ? 'west' : 'east'));
const guide = {
  steps: {
    idea: 'Nocturne walks the whole mechanic first. Six echoes are left behind in three pairs, and each pair then goes off together while the party is busy with stacks.',
    tells: [
      'A ring pulsing at its feet, with arms crossed, is an embrace: it will hit everything except the area near that echo. A filled disc with the sword raised is a rejection: it hits the area near that echo.',
      'The number over its head is the wave, 1 to 3. The two echoes of a wave are always on neighbouring cardinals.',
    ],
    steps: [
      { at: S + s_.shown[5] + 1, text: 'Turn each pair into one corner. Go towards an embrace, away from a rejection, and take the corner that does both. Remember three corners, not six echoes.', now: (v) => `Safe corners: ${v.steps.waves.map((w) => way(safeCorner(w))).join(', ')}.` },
      ...[0, 1, 2].map((n) => ({ at: S + s_.hits[n], text: ['Two stacks of four, one on each healer. Both stand towards the safe corner: group 1 close to the boss, group 2 about 8 yalms further out.', 'Cross to the next corner straight away. Opposite corners are the long walk, and group 2 may need Sprint.', 'Last corner, and now Nocturne opens its eyes. Face away from the middle of the room when the cast ends.'][n], now: (v) => `${way(safeCorner(v.steps.waves[n]))}.` })),
    ],
    wrong: 'A stack with fewer than four people kills the ones in it, and so does standing in both. Looking at Nocturne when Waking Gaze ends is a KO.',
  },
  clock: {
    idea: 'The centre of the fight. Every debuff is handed out at the start with a timer, and you play them in order. Halfway through, everyone plants a copy of themselves, and the end of the mechanic happens where you planted it.',
    tells: [
      'Nightfire, on six people, two at a time: one support and one DPS. Read your timer to know if you are first, second or third. One support and one DPS never get it.',
      'Nightmare on one whole role, and Lullaby on one person of the other role. Both go off at the very end.',
      'Hourglasses in opposite pairs. Each fires a wide ray at the one person nearest to it.',
      'The gold circle under the boss needs the six people who are not burning.',
    ],
    steps: [
      { at: C + c.fires[0], text: 'First fires: the support runs to the west wall and the DPS to the east wall. The other six stand in the middle.', now: (v) => `${v.clock.fire.sup[0]} west, ${v.clock.fire.dps[0]} east.` },
      { at: C + c.glass[0], text: 'The two who just burned take the hourglasses. Stand behind yours, between it and the wall, so the ray goes outwards. Supports take the western one, and north counts as west.', now: (v) => `Hourglasses ${way(v.clock.glass[0])} (${v.clock.fire.sup[0]}) and ${way(v.clock.glass[0] + 180)} (${v.clock.fire.dps[0]}).` },
      { at: C + c.fires[1], text: 'Second fires, same walls.', now: (v) => `${v.clock.fire.sup[1]} west, ${v.clock.fire.dps[1]} east.` },
      { at: C + c.mark, text: 'Recall plants your copy when the cast ends. Plant it where you want to be for the last debuffs. Nightmare role: out on a cardinal, T1 or R1 north, H2 or R2 east, T2 or M2 south, H1 or M1 west. The other role: together under the boss for Lullaby.', now: (v) => `${v.clock.dark === 'sup' ? 'Supports' : 'DPS'} plant on the cardinals, ${v.clock.dark === 'sup' ? 'DPS' : 'supports'} in the middle.` },
      { at: C + c.glass[1], text: 'Second hourglasses, taken by the second pair. Everyone else back in the middle.', now: (v) => `${v.clock.fire.sup[1]} ${way(v.clock.glass[1])}, ${v.clock.fire.dps[1]} ${way(v.clock.glass[1] + 180)}.` },
      { at: C + c.fires[2], text: 'Third fires.', now: (v) => `${v.clock.fire.sup[2]} west, ${v.clock.fire.dps[2]} east.` },
      { at: C + c.final, text: 'Everyone snaps back to their copy. You barely have time to move, so only one thing is left: turn to face away from Nocturne.' },
    ],
    wrong: 'Nightfire covers 12 yalms. If someone dies at the very end, the mistake was usually made back at Recall.',
  },
  moonset: {
    idea: 'Two lights circle the room and blow up the ground they pass, while the party sorts out who stacks with whom. The dodge is one rule repeated. The stacks need a swap you work out from debuffs.',
    tells: [
      'Two lights roll out from the boss in opposite directions. The arrows show which way they will turn.',
      'Moonwater on four people, in two pairs with different timers. Each one needs four people.',
    ],
    steps: [
      { at: M + m.stacks[0], text: 'Group 1 west, group 2 east. If both people with the short timer are in the same group, the later one in the order T H M R swaps with the other group\'s player of the same job.', now: (v) => `On ${stacked(v, 0).join(' and ')}. ${flexed(v, 0).length ? `${flexed(v, 0).join(' and ')} swap.` : 'No swap.'}` },
      { at: M + m.hits[0], text: 'Stand just behind a light, on the side it is moving away from. The group in the west takes the more western of the two safe spots, and north counts as west.', now: (v) => `Lights turn ${v.moonset.turn > 0 ? 'clockwise' : 'counter-clockwise'}. West group starts ${way(v.moonset.arc)}.` },
      { at: M + m.hits[2], text: 'After every burst, follow the light by one step of 45 degrees. Do not overtake it.' },
      { at: M + m.hits[5], text: 'The last burst takes a little longer and comes with a spread. Tank stays close, the others fan out along the wall behind the light.' },
      { at: M + m.fall - 0.05, text: 'Moonfall pushes everyone 12 yalms from the middle. Work out the second swap from scratch, starting from the normal groups, and stand just west or east of the boss.', now: (v) => `On ${stacked(v, 1).join(' and ')}. ${flexed(v, 1).length ? `${flexed(v, 1).join(' and ')} swap.` : 'No swap.'}` },
      { at: M + m.stacks[1], text: 'Land, close up, share the last two stacks.' },
    ],
    wrong: 'Running ahead of a light puts you in the next burst. Three people in one stack and five in the other kills the three.',
  },
  dream: {
    idea: 'Everything the tier has taught, in one dream. The Lamplighter\'s sweeps, the Undertow\'s orb, the Justicars\' colours and Nocturne\'s own Recall overlap, and the first thing you are shown is the last thing that happens.',
    tells: [
      'The Lamplighter shows three sweeps, always played back in order: first beat, second beat, and the very end.',
      'One orb rolls slowly to the middle. Ring means in, solid means out. It lands with the second sweep.',
      'Writs of white and black. The floor is painted for them after the second sweep.',
    ],
    steps: [
      { at: D + d.hits[0], text: 'First sweep with pairs. Opposite the sweep, group 1 left and group 2 right, facing the boss. Tank and melee close, healer and ranged far.', now: (v) => `Sweeps: ${v.dream.sweeps.map(way).join(', ')}. Stand ${way(v.dream.sweeps[0] + 180)}.` },
      { at: D + d.mark, text: 'Recall. Skip ahead: plant your copy where you need to be for the third sweep, already spread out. Front row from the left: M1 T1 T2 M2. Behind them: H1, R1 in the middle, H2, and R2 at the wall.', now: (v) => `Plant ${way(v.dream.sweeps[2] + 180)}.` },
      { at: D + d.hits[1], text: 'Back to the second sweep, with the orb. Ring: tight to the boss. Solid: more than 9 yalms out.', now: (v) => `${way(v.dream.sweeps[1] + 180)}, ${v.dream.orb === 'ring' ? 'in' : 'out'}.` },
      { at: D + d.hits[2], text: 'Go to the half of your own colour and stack there as four.', now: (v) => `White ${way(v.dream.white)}, black ${way(v.dream.white + 180)}.` },
      { at: D + d.final, text: 'You are back at your copy for the third sweep and a spread. Turn away from Nocturne and hold still.' },
    ],
    wrong: 'A KO on the final sweep means the copy was planted on the wrong side: check the third sweep, not the second.',
  },
};

export default {
  id: 'vigil-v4', name: 'The Long Vigil strat',
  notes: 'Group 1 is T1 H1 M1 R1, west or close. Group 2 is east or far. Supports burn west, DPS east. When a pair of targets has to split, the later one in the order T H M R swaps with the same job in the other group.',
  lineup: LINEUP, waymarks: MARKS, steps: steps.sort((a, b) => a.at - b.at), guide,
};
