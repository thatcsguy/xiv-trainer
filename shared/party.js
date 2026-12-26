// Party slots, their colours, and the movement kit each slot brings.

export const RUN_SPEED = 6; // yalms per second, same as the game

export const ROLE_COLORS = { tank: '#4f8dff', healer: '#4fd36a', dps: '#ff5a5a' };

export const ABILITIES = {
  sprint:   { name: 'Sprint', glyph: 'SPR', cd: 60, type: 'status', status: 'sprint', dur: 10, desc: 'Move 30% faster for 10s.' },
  kbimmune: { name: "Arm's Length / Surecast", glyph: 'KB', cd: 120, type: 'status', status: 'kbimmune', dur: 6, desc: 'Immune to knockbacks for 6s.' },
  invuln:   { name: 'Invulnerability', glyph: 'INV', cd: 420, type: 'status', status: 'invuln', dur: 10, desc: 'Take no damage for 10s. Witch Hunt goes through it.' },
  provoke:  { name: 'Provoke', glyph: 'PRV', cd: 30, type: 'provoke', desc: 'Take top enmity.' },
  gapclose: { name: 'Gap closer', glyph: 'GAP', cd: 30, charges: 2, type: 'toBoss', range: 20, desc: 'Dash to the boss.' },
  rescue:   { name: 'Rescue', glyph: 'RES', cd: 120, type: 'rescue', range: 30, desc: 'Pull your targeted party member to you.' },
  shift:    { name: 'Aetherial Shift', glyph: 'SHF', cd: 60, type: 'dash', range: 15, desc: 'Dash 15y the way you are facing.' },
  icarus:   { name: 'Icarus', glyph: 'ICA', cd: 45, type: 'toTarget', range: 25, desc: 'Dash to your target.' },
  shukuchi: { name: 'Shukuchi', glyph: 'SHU', cd: 60, charges: 2, type: 'ground', range: 20, desc: 'Teleport to your cursor (20y).' },
  elusive:  { name: 'Elusive Jump', glyph: 'ELU', cd: 30, type: 'dash', range: -15, desc: 'Leap 15y backwards.' },
  enavant:  { name: 'En Avant', glyph: 'ENA', cd: 30, charges: 3, type: 'dash', range: 10, desc: 'Dash 10y the way you are facing.' },
  aetherial:{ name: 'Aetherial Manipulation', glyph: 'AET', cd: 10, type: 'toTarget', range: 25, partyOnly: true, desc: 'Dash to your targeted party member.' },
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
  sprint:   { name: 'Sprint', glyph: 'SPR', good: true },
  kbimmune: { name: 'Knockback immunity', glyph: 'KB', good: true },
  invuln:   { name: 'Invulnerable', glyph: 'INV', good: true },
  physvuln: { name: 'Physical Vulnerability Up', glyph: 'PHY' },
  magvuln:  { name: 'Magic Vulnerability Up', glyph: 'MAG' },
  forked:   { name: 'Forked Lightning', glyph: 'FRK' },
  condenser:{ name: 'Electrical Condenser', glyph: 'CON' },
  damagedown:{ name: 'Damage Down', glyph: 'DD' },
};
