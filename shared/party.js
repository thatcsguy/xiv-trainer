// Party slots, their colours, and the movement kit each slot brings.

export const RUN_SPEED = 6; // yalms per second, same as the game

export const ROLE_COLORS = { tank: '#4f8dff', healer: '#4fd36a', dps: '#ff5a5a' };

export const ABILITIES = {
  sprint:   { name: 'Sprint', cd: 60, type: 'status', status: 'sprint', dur: 10, desc: 'Move 30% faster for 10s.' },
  kbimmune: { name: "Arm's Length / Surecast", cd: 120, type: 'status', status: 'kbimmune', dur: 6, desc: 'Immune to knockbacks for 6s.' },
  invuln:   { name: 'Invulnerability', cd: 420, type: 'status', status: 'invuln', dur: 10, desc: 'Take no damage for 10s. Some attacks go through it.' },
  provoke:  { name: 'Provoke', cd: 30, type: 'provoke', desc: 'Take top enmity.' },
  gapclose: { name: 'Gap closer', cd: 30, charges: 2, type: 'toBoss', range: 20, desc: 'Dash to the boss.' },
  rescue:   { name: 'Rescue', cd: 120, type: 'rescue', range: 30, desc: 'Pull your targeted party member to you.' },
  shift:    { name: 'Aetherial Shift', cd: 60, type: 'dash', range: 15, desc: 'Dash 15y the way you are facing.' },
  icarus:   { name: 'Icarus', cd: 45, type: 'toTarget', range: 25, desc: 'Dash to your target.' },
  shukuchi: { name: 'Shukuchi', cd: 60, charges: 2, type: 'ground', range: 20, desc: 'Teleport to your cursor (20y).' },
  elusive:  { name: 'Elusive Jump', cd: 30, type: 'dash', range: -15, desc: 'Leap 15y backwards.' },
  enavant:  { name: 'En Avant', cd: 30, charges: 3, type: 'dash', range: 10, desc: 'Dash 10y the way you are facing.' },
  aetherial:{ name: 'Aetherial Manipulation', cd: 10, type: 'toTarget', range: 25, partyOnly: true, desc: 'Dash to your targeted party member.' },
};

const COMMON = ['sprint', 'kbimmune'];

export const SLOTS = [
  { id: 'T1', label: 'Tank 1',   role: 'tank',   group: 'sup', kit: [...COMMON, 'gapclose', 'invuln', 'provoke'] },
  { id: 'T2', label: 'Tank 2',   role: 'tank',   group: 'sup', kit: [...COMMON, 'gapclose', 'invuln', 'provoke'] },
  { id: 'H1', label: 'Healer 1', role: 'healer', group: 'sup', kit: [...COMMON, 'rescue', 'shift'] },
  { id: 'H2', label: 'Healer 2', role: 'healer', group: 'sup', kit: [...COMMON, 'rescue', 'icarus'] },
  { id: 'M1', label: 'Melee 1',  role: 'dps',    group: 'dps', kit: [...COMMON, 'shukuchi'] },
  { id: 'M2', label: 'Melee 2',  role: 'dps',    group: 'dps', kit: [...COMMON, 'gapclose', 'elusive'] },
  { id: 'R1', label: 'Ranged 1', role: 'dps',    group: 'dps', kit: [...COMMON, 'enavant'] },
  { id: 'R2', label: 'Ranged 2', role: 'dps',    group: 'dps', kit: [...COMMON, 'aetherial'] },
];

export const STATUSES = {
  sprint:   { name: 'Sprint', good: true, speed: 1.3, desc: 'Movement speed is increased.' },
  kbimmune: { name: 'Knockback immunity', good: true, steady: true, desc: 'Most knockback and draw-in effects are nullified.' },
  invuln:   { name: 'Invulnerable', good: true, desc: 'Impervious to most attacks.' },
  physvuln: { name: 'Physical Vulnerability Up', desc: 'Physical damage taken is increased.' },
  magvuln:  { name: 'Magic Vulnerability Up', desc: 'Magic damage taken is increased.' },
  forked:   { name: 'Forked Lightning', desc: 'Lightning will strike the area around you when this effect expires.' },
  condenser:{ name: 'Electrical Condenser', desc: 'Stored lightning is released when this effect expires. The more hits taken, the larger the blast.' },
  lightningdown:{ name: 'Lightning Resistance Down II', desc: 'Lightning resistance is significantly reduced.' },
  sustained:{ name: 'Sustained Damage', desc: 'Taking damage over time.' },
  damagedown:{ name: 'Damage Down', desc: 'Damage dealt is reduced.' },
  stun:     { name: 'Stun', speed: 0, desc: 'Unable to move or act.' },
  downed:   { name: 'Down for the Count', speed: 0, desc: 'Unable to move or act.' },
  heavy:    { name: 'Heavy', speed: 0.6, desc: 'Movement speed is reduced.' },
  // The Long Vigil. `weakTo`: triples damage of that element. `steady`: cannot be knocked back or drawn in.
  ...Object.fromEntries(['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'].map((n, i) =>
    [`line${i + 1}`, { name: `${n} in Line`, desc: 'Marked to be dealt with in this order.' }])),
  firedown: { name: 'Fire Resistance Down II', weakTo: 'fire', desc: 'Fire resistance is significantly reduced.' },
  waterdown:{ name: 'Water Resistance Down II', weakTo: 'water', desc: 'Water resistance is significantly reduced.' },
  wick:     { name: 'Kindled Wick', desc: 'Will burst into flame when this effect expires, burning everyone nearby.' },
  anchored: { name: 'Anchored', steady: true, desc: 'Cannot be moved by the tide. The weight bursts outward when this effect expires.' },
  adrift:   { name: 'Adrift', desc: 'Will be carried off by the next wave.' },
  pearl:    { name: 'Drowned Pearl', desc: 'Able to hold a pearl well. Anyone without this is crushed by one.' },
  white:    { name: 'Writ of Innocence', good: true, desc: 'Judged in white. Black judgment is fatal.' },
  black:    { name: 'Writ of Guilt', desc: 'Judged in black. White judgment is fatal.' },
  near:     { name: 'Summons: Near', desc: 'Strikes the bearer when this effect expires, then twice jumps to the nearest person.' },
  far:      { name: 'Summons: Far', desc: 'Strikes the bearer when this effect expires, then twice jumps to the farthest person.' },
  moonwater:{ name: 'Spell-in-Waiting: Moonwater', desc: 'Water will fall here when this effect expires. Must be shared by four.' },
  nightfire:{ name: 'Spell-in-Waiting: Nightfire', desc: 'A vast blaze erupts around the bearer when this effect expires.' },
  nightmare:{ name: 'Spell-in-Waiting: Nightmare', desc: 'Darkness erupts around the bearer when this effect expires.' },
  lullaby:  { name: 'Spell-in-Waiting: Lullaby', desc: 'Must be shared by four when this effect expires.' },
  recall:   { name: 'Recall', desc: 'Will be returned to the marked spot when this effect expires.' },
  paralysis:{ name: 'Paralysis', desc: 'Actions are sometimes interrupted.' },
};

/** Yalms per second with the given statuses on. */
export function runSpeed(statuses) {
  return statuses.reduce((v, s) => v * (STATUSES[s.id].speed ?? 1), RUN_SPEED);
}
