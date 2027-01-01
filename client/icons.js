// Original icon art, laid out the way the game does it: enfeeblements are tall, dark red and point
// down; enhancements are blue and point up; actions are square; roles are coloured tiles.

const BOLT = 'M35 6 L17 34 h12 L24 58 L47 26 H34 Z';
const g = {
  bolt: (fill = '#ffe98a', extra = '') => `<path d="${BOLT}" fill="${fill}" stroke="#5a2b00" stroke-width="2" stroke-linejoin="round" ${extra}/>`,
  shieldBroken: (a, b) => `<path d="M12 13 Q32 5 52 13 V32 Q50 50 32 59 Q14 50 12 32Z" fill="${a}" stroke="#fff" stroke-opacity=".75" stroke-width="2.5"/><path d="M34 7 L26 24 L38 33 L28 58" fill="none" stroke="#1a0208" stroke-width="5" stroke-linejoin="round"/><path d="M34 7 L26 24 L38 33 L28 58" fill="none" stroke="${b}" stroke-width="1.6"/>`,
  sword: (fill = '#eef2ff') => `<path d="M49 6 L55 9 L53 16 L29 42 L22 35Z" fill="${fill}" stroke="#20233c" stroke-width="2" stroke-linejoin="round"/><path d="M15 33 L31 49" stroke="#e7b04a" stroke-width="6" stroke-linecap="round"/><path d="M21 43 L11 54" stroke="#8a5525" stroke-width="7" stroke-linecap="round"/>`,
  down: (fill) => `<path d="M40 30 H52 V44 H60 L46 60 L32 44 H40Z" fill="${fill}" stroke="#2b0008" stroke-width="2.5" stroke-linejoin="round"/>`,
  boot: '<path d="M20 9 H37 V33 L54 43 Q59 47 57 54 H20Z" fill="#f3d9a0" stroke="#5a3410" stroke-width="2.5" stroke-linejoin="round"/><path d="M20 17 H37 M20 47 H57" stroke="#a86a28" stroke-width="4"/>',
  speed: '<path d="M4 20 H15 M2 32 H15 M4 44 H15" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
  shield: (fill) => `<path d="M12 11 Q32 3 52 11 V31 Q50 50 32 60 Q14 50 12 31Z" fill="${fill}" stroke="#fff" stroke-width="3"/><path d="M32 14 V50 M20 27 H44" stroke="#fff" stroke-opacity=".85" stroke-width="5"/>`,
};
const run = (x, op = 1) => `<g transform="translate(${x} 0)" opacity="${op}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><circle cx="37" cy="12" r="4.5" fill="#fff" stroke-width="3"/><path d="M34 22 L26 37 L36 45 L31 57 M26 37 L20 48 L10 50 M22 26 L34 22 L45 32"/></g>`;

const ARROW = '<path d="M46 34 L58 46 L51 46 V60 H41 V46 H34Z" transform="translate(4 -1) scale(.95)" fill="#ff5247" stroke="#2b0008" stroke-width="2.5"/>';
const FLAME = '<path d="M33 3 Q52 22 50 40 Q48 60 31 60 Q13 59 13 41 Q13 30 22 23 Q23 31 28 32 Q26 16 33 3Z" fill="#ff8a2a" stroke="#4a1500" stroke-width="3"/><path d="M32 32 Q42 42 39 50 Q36 57 31 57 Q23 56 24 47 Q25 42 32 32Z" fill="#ffe08a"/>';
const ANCHOR = (c) => `<circle cx="32" cy="11" r="6" fill="none" stroke="${c}" stroke-width="5"/><path d="M32 17 V57 M19 26 H45 M8 38 Q12 57 32 57 Q52 57 56 38 M8 38 L4 48 M8 38 L17 44 M56 38 L60 48 M56 38 L47 44" fill="none" stroke="${c}" stroke-width="5.5" stroke-linecap="round"/>`;
const SCALES = (a, b) => `<circle cx="32" cy="32" r="27" fill="${a}" stroke="${b}" stroke-width="3"/><path d="M32 12 V50 M22 50 H42 M12 20 H52 M12 20 L6 36 H18Z M52 20 L46 36 H58Z" fill="none" stroke="${a === '#ffffff' ? '#6a5530' : '#e6ccff'}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"/>`;
const HOURGLASS = '<circle cx="32" cy="32" r="29" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="3" stroke-dasharray="4 5"/>';

const STATUS = {
  physvuln: g.shieldBroken('#c8452c', '#ffd9a0') + '<path d="M46 34 L58 46 L51 46 V60 H41 V46 H34Z" transform="translate(4 -1) scale(.95)" fill="#ffcf4a" stroke="#4a1500" stroke-width="2.5"/>',
  magvuln: g.shieldBroken('#7a3bd0', '#e6ccff') + '<path d="M46 34 L58 46 L51 46 V60 H41 V46 H34Z" transform="translate(4 -1) scale(.95)" fill="#7fe0ff" stroke="#101a4a" stroke-width="2.5"/>',
  forked: `<path d="M34 3 L22 24 H31 L16 44 H26 L18 61 L44 35 H34 L46 20 H36 L44 3Z" fill="#ffe66a" stroke="#6a2a00" stroke-width="2.2" stroke-linejoin="round"/><path d="M42 36 L52 45 H46 L55 59 M22 24 L10 30 L14 34 L6 45" fill="none" stroke="#d9b2ff" stroke-width="3.5" stroke-linejoin="round"/>`,
  condenser: '<path d="M32 5 L56 18 V46 L32 59 L8 46 V18Z" fill="#37206e" stroke="#c9a5ff" stroke-width="3" stroke-linejoin="round"/><path d="M8 18 L32 31 L56 18 M32 31 V59" stroke="#c9a5ff" stroke-width="2.5" fill="none"/>' + `<g transform="translate(13 10) scale(.6 .72)">${g.bolt('#fff3a6')}</g>`,
  lightningdown: g.shieldBroken('#5b35a8', '#ffe98a') + `<g transform="translate(16 12) scale(.5 .6)">${g.bolt()}</g>` + '<path d="M46 34 L58 46 L51 46 V60 H41 V46 H34Z" transform="translate(4 -1) scale(.95)" fill="#ff5247" stroke="#2b0008" stroke-width="2.5"/>',
  sustained: '<path d="M32 4 Q52 30 52 42 A20 19 0 0 1 12 42 Q12 30 32 4Z" fill="#e0304a" stroke="#fff" stroke-opacity=".8" stroke-width="2.5"/><path d="M22 42 Q22 51 31 53" fill="none" stroke="#ffc2cb" stroke-width="4" stroke-linecap="round"/>',
  stun: '<path d="M32 8 L38 24 L55 24 L41 34 L47 51 L32 41 L17 51 L23 34 L9 24 L26 24Z" fill="#ffe45e" stroke="#5a3a00" stroke-width="2.5" stroke-linejoin="round"/><circle cx="12" cy="10" r="4.5" fill="#fff3b0"/><circle cx="54" cy="10" r="4.5" fill="#fff3b0"/><circle cx="32" cy="59" r="4.5" fill="#fff3b0"/>',
  downed: '<circle cx="13" cy="43" r="7" fill="#fff"/><path d="M21 46 H45 L57 54 M29 46 L36 34 L46 37" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 22 Q20 10 30 20 T48 18" fill="none" stroke="#ffe45e" stroke-width="4" stroke-linecap="round"/>',
  heavy: '<path d="M20 9 H37 V33 L54 43 Q59 47 57 54 H20Z" fill="#8d93ad" stroke="#1d2036" stroke-width="2.5" stroke-linejoin="round"/><path d="M8 16 V44 M2 38 L8 46 L14 38" fill="none" stroke="#ff7a5c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  paralysis: `<path d="M20 58 V34 Q14 30 15 22 M28 34 V9 M36 34 V7 M44 36 V14 M28 34 H44 V46 Q42 56 34 58 H20" fill="none" stroke="#ffd9a8" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M50 26 L44 38 H52 L46 52" fill="none" stroke="#ffe45e" stroke-width="4" stroke-linejoin="round"/>`,
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`line${n}`, `<circle cx="32" cy="32" r="25" fill="${n % 2 ? '#2f6fb0' : '#b03f7c'}" stroke="#fff" stroke-width="4"/><text x="32" y="46" text-anchor="middle" font-family="Segoe UI, sans-serif" font-weight="800" font-size="40" fill="#fff">${n}</text>`])),
  firedown: g.shieldBroken('#a83a1a', '#ffd28a') + `<g transform="translate(15 12) scale(.55)">${FLAME}</g>` + ARROW,
  waterdown: g.shieldBroken('#1f5fa8', '#bfe9ff') + '<path d="M32 16 Q44 32 44 38 A12 11 0 0 1 20 38 Q20 32 32 16Z" fill="#7fd6ff" stroke="#062040" stroke-width="2"/>' + ARROW,
  wick: `<path d="M24 36 H40 V60 H24Z" fill="#f3e6c8" stroke="#5a3a10" stroke-width="2.5"/><g transform="translate(12 -3) scale(.62)">${FLAME}</g>`,
  anchored: `<g>${ANCHOR('#e6ecff')}</g>`,
  adrift: '<path d="M4 40 Q14 28 24 40 T44 40 T62 38 M4 54 Q14 42 24 54 T44 54 T62 52" fill="none" stroke="#7fd6ff" stroke-width="6" stroke-linecap="round"/><path d="M14 18 H46 M36 7 L48 18 L36 29" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
  pearl: '<circle cx="32" cy="32" r="22" fill="#cfefff" stroke="#fff" stroke-width="3"/><circle cx="25" cy="25" r="7" fill="#fff"/><path d="M14 48 Q32 62 50 48" fill="none" stroke="#3f9be0" stroke-width="5" stroke-linecap="round"/>',
  white: SCALES('#ffffff', '#fff3c9'),
  black: SCALES('#14041f', '#c79bff'),
  near: '<circle cx="32" cy="32" r="9" fill="#fff"/><path d="M4 32 H17 M10 24 L18 32 L10 40 M60 32 H47 M54 24 L46 32 L54 40 M32 4 V15 M24 9 L32 17 L40 9 M32 60 V49 M24 55 L32 47 L40 55" fill="none" stroke="#7fd6ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  far: '<circle cx="32" cy="32" r="9" fill="#fff"/><path d="M21 32 H5 M13 23 L4 32 L13 41 M43 32 H59 M51 23 L60 32 L51 41 M32 21 V5 M23 13 L32 4 L41 13 M32 43 V59 M23 51 L32 60 L41 51" fill="none" stroke="#ff9a8a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  moonwater: HOURGLASS + '<path d="M32 12 Q46 30 46 38 A14 13 0 0 1 18 38 Q18 30 32 12Z" fill="#5ab8ff" stroke="#eaf7ff" stroke-width="3"/>',
  nightfire: HOURGLASS + `<g transform="translate(6 4) scale(.8)">${FLAME}</g>`,
  nightmare: HOURGLASS + '<circle cx="32" cy="34" r="16" fill="#1a0630" stroke="#c79bff" stroke-width="4"/><path d="M32 6 V14 M32 54 V62 M4 34 H12 M52 34 H60 M12 14 L18 20 M52 14 L46 20 M12 54 L18 48 M52 54 L46 48" stroke="#c79bff" stroke-width="5" stroke-linecap="round"/>',
  lullaby: HOURGLASS + '<path d="M32 22 L32 6 M25 12 L32 20 L39 12 M32 44 L32 60 M25 54 L32 46 L39 54 M20 33 H6 M12 26 L20 33 L12 40 M44 33 H58 M52 26 L44 33 L52 40" fill="none" stroke="#ffe08a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  recall: '<path d="M14 32 A19 19 0 1 1 22 47" fill="none" stroke="#e9d4ff" stroke-width="7" stroke-linecap="round"/><path d="M3 26 L14 38 L24 25Z" fill="#e9d4ff"/><path d="M32 20 V33 L41 38" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
  damagedown: g.sword('#d5daf2') + g.down('#ff5247'),
  sprint: g.speed + g.boot,
  kbimmune: '<path d="M32 4 V38" stroke="#fff" stroke-width="6"/><circle cx="32" cy="10" r="6" fill="none" stroke="#fff" stroke-width="4"/><path d="M8 34 Q10 56 32 58 Q54 56 56 34 M20 22 H44 M8 34 L3 44 M8 34 L18 40 M56 34 L61 44 M56 34 L46 40" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
  invuln: g.shield('#e2a62d'),
};

const ACTION = {
  sprint: ['#c9822a', '#5a2c08', g.speed + g.boot],
  kbimmune: ['#4c7fae', '#12283f', STATUS.kbimmune],
  invuln: ['#8d7a2c', '#352a08', g.shield('#e2a62d')],
  provoke: ['#b5402f', '#3f0b08', '<path d="M10 25 L36 13 V51 L10 39Z" fill="#ffd7a0" stroke="#4a1500" stroke-width="2.5"/><path d="M14 40 V54 H24 V44" fill="#d99a55"/><path d="M44 22 Q51 32 44 42 M51 14 Q62 32 51 50" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'],
  gapclose: ['#3d6fc4', '#0d1f4a', run(12) + run(-3, 0.35) + '<path d="M47 50 H60 M54 44 L60 50 L54 56" stroke="#ffe08a" stroke-width="4" fill="none"/>'],
  rescue: ['#3ba271', '#083523', '<path d="M8 54 Q14 28 36 24" fill="none" stroke="#fff6c9" stroke-width="7" stroke-linecap="round"/><path d="M30 10 L50 23 L31 38Z" fill="#fff6c9" transform="rotate(170 34 24)"/><circle cx="50" cy="14" r="6" fill="#fff"/><path d="M41 42 Q41 25 50 25 Q59 25 59 42Z" fill="#fff"/>'],
  shift: ['#57a8c9', '#0c3040', run(10) + '<path d="M3 18 H18 M1 30 H14 M3 42 H16" stroke="#c9f4ff" stroke-width="4" stroke-linecap="round"/>'],
  icarus: ['#54b39a', '#0a382e', '<path d="M32 58 Q28 34 4 14 Q8 40 24 50 Q12 48 8 44 Q14 58 32 58Z" fill="#fff"/><path d="M32 58 Q36 34 60 14 Q56 40 40 50 Q52 48 56 44 Q50 58 32 58Z" fill="#fff"/><circle cx="32" cy="16" r="7" fill="#ffe9a0"/>'],
  shukuchi: ['#6a4db0', '#1b0f3d', run(14) + run(-2, 0.4) + '<ellipse cx="32" cy="59" rx="24" ry="4" fill="#c7a6ff"/>'],
  elusive: ['#4d62c9', '#10174a', '<path d="M54 50 Q42 8 16 28" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M24 12 L6 32 L30 38Z" fill="#fff"/>'],
  enavant: ['#c95a92', '#430f2c', run(11) + '<path d="M4 14 L14 24 L4 34 M4 36 L14 46 L4 56" fill="none" stroke="#ffd4ea" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'],
  aetherial: ['#7a48c4', '#210c45', '<circle cx="14" cy="46" r="8" fill="none" stroke="#e9d4ff" stroke-width="4" stroke-dasharray="5 4"/><circle cx="49" cy="17" r="10" fill="#fff"/><path d="M20 40 L38 25" stroke="#ffe08a" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 9"/>'],
};

const ROLE = {
  tank: ['#4d6fdd', '#1f3589', '<path d="M12 12 Q32 5 52 12 V32 Q50 50 32 59 Q14 50 12 32Z" fill="none" stroke="#fff" stroke-width="6"/><path d="M32 17 V46" stroke="#fff" stroke-width="6"/>'],
  healer: ['#4e9c46', '#1d5420', '<path d="M25 9 H39 V25 H55 V39 H39 V55 H25 V39 H9 V25 H25Z" fill="#fff"/>'],
  melee: ['#b8443f', '#641a1a', '<path d="M12 12 L46 46 M52 12 L18 46" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M36 52 L52 36 M28 52 L12 36" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'],
  ranged: ['#b8443f', '#641a1a', '<path d="M18 8 Q56 20 46 56" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M18 8 L46 56" stroke="#fff" stroke-width="2.5"/><path d="M10 50 L46 20 M46 20 L34 20 M46 20 L45 32" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>'],
  caster: ['#b8443f', '#641a1a', '<path d="M32 6 L38 25 L58 26 L42 38 L48 57 L32 46 L16 57 L22 38 L6 26 L26 25Z" fill="#fff"/>'],
};

let uid = 0;
const grad = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

export function statusIcon(id, good) {
  const n = `ic${uid++}`;
  const frame = good ? 'M4 14 L24 3 L44 14 V60 H4Z' : 'M4 4 H44 V50 L24 61 L4 50Z';
  const [a, b, edge] = good ? ['#4fa3e0', '#123a72', '#d6efff'] : ['#a8324a', '#3a0618', '#ffc9a8'];
  return `<svg viewBox="0 0 48 64" aria-hidden="true"><defs>${grad(n, a, b)}</defs><path d="${frame}" fill="url(#${n})" stroke="#0b0508" stroke-width="5" stroke-linejoin="round"/><path d="${frame}" fill="none" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/><g transform="translate(6.5 ${good ? 18 : 10}) scale(.55)">${STATUS[id] || ''}</g></svg>`;
}

function tile([a, b, art], radius) {
  const n = `ic${uid++}`;
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs>${grad(n, a, b)}</defs><rect width="64" height="64" rx="${radius}" fill="url(#${n})"/><g transform="translate(6.4 6.4) scale(.8)">${art}</g></svg>`;
}
export const actionIcon = (id) => tile(ACTION[id], 8);
export function roleIcon(slot) {
  const kind = { T: 'tank', H: 'healer', M: 'melee' }[slot.id[0]] || (slot.id === 'R1' ? 'ranged' : 'caster');
  return tile(ROLE[kind], 10);
}
