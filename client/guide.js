// The Explain window: what a mechanic is, how to read it, and a top-down picture of every step.
import { SLOTS, ROLE_COLORS } from '/shared/party.js';
import { bearing } from '/shared/geometry.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};
const html = (tag, cls, ...kids) => { const el = document.createElement(tag); if (cls) el.className = cls; el.append(...kids); return el; };

const INK = { lamp: '#ffb648', ember: '#ff7a35', tide: '#38c8ff', spray: '#9fe8ff', white: '#fff6d8', black: '#8a3df0', near: '#5ad0ff', far: '#ff6a6a', night: '#8f7bff', moon: '#cfe0ff', star: '#ffa0f0', bolt: '#ffc861', tower: '#8fe0ff' };
const TOWER = { fire: '#ff9a4a', water: '#4fb8ff', gold: '#ffc04a', white: '#ffffff', black: '#a45cff' };
const deg = (rad) => (rad * 180) / Math.PI;
const KIND = { spread: 'spread', pairs: 'pairs', ring: 'in', disc: 'out' };

let uid = 0;
function shapePath(s, attrs) {
  if (s.k === 'circle') return svg('circle', { cx: s.x, cy: s.z, r: s.r, ...attrs });
  if (s.k === 'donut') {
    const ring = (r) => `M${s.x - r} ${s.z} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
    return svg('path', { d: `${ring(s.ro)} ${ring(s.ri)}`, 'fill-rule': 'evenodd', ...attrs });
  }
  if (s.k === 'cone') {
    const p = (a) => `${s.x + Math.sin(a) * s.r} ${s.z + Math.cos(a) * s.r}`;
    return svg('path', { d: `M${s.x} ${s.z} L${p(s.f - s.a / 2)} A${s.r} ${s.r} 0 ${s.a > Math.PI ? 1 : 0} 0 ${p(s.f + s.a / 2)} Z`, ...attrs });
  }
  return svg('rect', { x: -s.w / 2, y: -s.h / 2, width: s.w, height: s.h, transform: `translate(${s.x} ${s.z}) rotate(${-deg(s.rot || 0)})`, ...attrs });
}
const text = (x, y, t, attrs = {}) => svg('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', ...attrs }, t);

/** What was already on the floor. */
function floor(f) {
  if (f.fx === 'tower') {
    const c = TOWER[f.color] ?? TOWER.water;
    return [svg('circle', { cx: f.x, cy: f.z, r: f.r, fill: c, 'fill-opacity': 0.16, stroke: c, 'stroke-width': 0.4 })];
  }
  if (f.fx === 'verdict') {
    return [[f.white, '#fff3cf', 0.5], [f.white + 180, '#4a1a90', 0.75]].map(([d, c, o]) => {
      const [x, z] = bearing(10, d);
      return shapePath({ k: 'rect', x, z, w: 40, h: 20, rot: Math.PI - (d * Math.PI) / 180 }, { fill: c, 'fill-opacity': o });
    });
  }
  if (f.fx === 'chain') {
    const c = { ring: '#45d6ff', disc: '#ff6a4a', spread: '#ffd257', pairs: '#a8ff7a' }[f.kind];
    if (f.lift) return [];
    const left = Math.max(0, f.left) * f.speed;
    const [ux, uz] = bearing(1, f.deg);
    const head = { cx: f.x + ux * left, cy: f.z + uz * left, r: 1.2, stroke: c, 'stroke-width': 0.6, fill: f.kind === 'ring' ? 'none' : c };
    return [svg('line', { x1: f.x, y1: f.z, x2: f.x + ux * left, y2: f.z + uz * left, stroke: c, 'stroke-width': 0.3 }), svg('circle', head)];
  }
  if (f.fx === 'wave') {
    const [x, z] = bearing(21, f.deg);
    return [svg('rect', { x: -18, y: -1, width: 36, height: 2, fill: '#52c4ff', transform: `translate(${x} ${z}) rotate(${f.deg})` }),
      ...[-9, 0, 9].map((o) => svg('path', { d: `M${o - 1.4} 3 L${o + 1.4} 3 L${o} 5.4 Z`, fill: '#8fe4ff', transform: `translate(${x} ${z}) rotate(${f.deg})` }))];
  }
  if (f.fx === 'surge') return [0, 45, 90, 135, 180, 225, 270, 315].map((d) => svg('path', { d: 'M-1 -5 L1 -5 L0 -7.4 Z', fill: '#8fe4ff', transform: `rotate(${d})` }));
  if (f.fx === 'glass') return [svg('path', { d: `M${f.x - 1} ${f.z - 1.5} H${f.x + 1} L${f.x - 1} ${f.z + 1.5} H${f.x + 1} Z`, fill: '#a99bff', stroke: '#fff', 'stroke-width': 0.2 })];
  if (f.fx === 'lantern') return [svg('circle', { cx: f.x, cy: f.z, r: 0.8, fill: '#ffb648' })];
  if (f.fx === 'echo') return [svg('circle', { cx: f.x, cy: f.z, r: 1.3, fill: 'none', stroke: ROLE_COLORS[SLOTS.find((s) => s.id === f.slot).role], 'stroke-width': 0.3, 'stroke-dasharray': '0.7 0.5' })];
  if (f.fx === 'pool') return [svg('circle', { cx: f.x, cy: f.z, r: f.r, fill: '#ff5a1f', 'fill-opacity': 0.25 })];
  return [];
}

function picture(step, last, { slot, arena, marks }) {
  const clip = `clip${uid++}`;
  const edge = arena.shape === 'circle' ? { k: 'circle', x: 0, z: 0, r: arena.half } : { k: 'rect', x: 0, z: 0, w: 2 * arena.half, h: 2 * arena.half };
  const out = svg('svg', { viewBox: '-23.5 -23.5 47 47', role: 'img', 'aria-label': 'Top-down picture of where everyone stands. North is up.' });
  out.append(svg('defs', {}, svg('clipPath', { id: clip }, shapePath(edge, {}))), shapePath(edge, { fill: '#1b1830', stroke: '#6c6488', 'stroke-width': 0.3 }));
  const ground = svg('g', { 'clip-path': `url(#${clip})` });
  for (const [name, [x, z]] of Object.entries(marks)) ground.append(text(x, z, name, { fill: '#fff', 'fill-opacity': 0.28, 'font-size': 2.6, 'font-weight': 700 }));
  ground.append(...step.fx.filter((f) => f.fx === 'verdict').flatMap(floor));
  for (const h of step.hits) ground.append(shapePath(h.shape, { fill: INK[h.style] ?? '#ffffff', 'fill-opacity': h.style === 'black' || h.style === 'white' ? 0.35 : 0.26, stroke: INK[h.style] ?? '#ffffff', 'stroke-width': 0.25 }));
  out.append(ground, ...step.fx.filter((f) => f.fx !== 'verdict').flatMap(floor));
  // Orbs on one chain share a label: in or out, then spread or pairs.
  for (const f of step.fx) if (f.fx === 'chain' && !f.lift) {
    const rider = step.fx.find((o) => o.fx === 'chain' && o.lift && o.x === f.x && o.z === f.z);
    const left = Math.max(0, f.left) * f.speed;
    const [ux, uz] = bearing(1, f.deg);
    out.append(text(f.x + ux * left, f.z + uz * left - (left ? 2.2 : 7), [KIND[f.kind], rider && KIND[rider.kind]].filter(Boolean).join(', '), { fill: '#fff', 'font-size': 1.7, class: 'tag' }));
  }
  for (const [x, z, f] of step.enemies) {
    out.append(svg('path', { d: 'M0 2.1 L1.5 -1.3 L0 -0.5 L-1.5 -1.3 Z', fill: '#ff5f4f', stroke: '#2b0008', 'stroke-width': 0.2, transform: `translate(${x} ${z}) rotate(${-deg(f)})` }));
  }
  const me = step.players.find(([s]) => s === slot);
  const was = last?.players.find(([s]) => s === slot);
  if (me && was && Math.hypot(me[1] - was[1], me[2] - was[2]) > 1.5) out.append(svg('line', { x1: was[1], y1: was[2], x2: me[1], y2: me[2], stroke: '#ffe08a', 'stroke-width': 0.35, 'stroke-dasharray': '0.9 0.6' }));
  for (const [s, x, z] of [...step.players].sort((a, b) => (a[0] === slot) - (b[0] === slot))) {
    const mine = s === slot;
    out.append(
      svg('circle', { cx: x, cy: z, r: mine ? 1.5 : 1.15, fill: ROLE_COLORS[SLOTS.find((q) => q.id === s).role], stroke: mine ? '#ffe08a' : '#0b0812', 'stroke-width': mine ? 0.5 : 0.2 }),
      text(x, z + 0.05, s, { fill: '#fff', 'font-size': mine ? 1.5 : 1.25, 'font-weight': 800 }),
    );
  }
  return out;
}

export function guideView(g, ctx) {
  const list = html('ul');
  list.append(...g.tells.map((t) => html('li', '', t)));
  const steps = g.steps.filter((s) => s.players);
  const cards = html('div', 'steps');
  cards.append(...steps.map((s, i) => {
    const words = html('div', 'words', html('b', '', `${i + 1}`), html('p', '', s.text));
    if (s.now) words.append(html('p', 'now', `${ctx.live ? 'This pull' : 'In this example'}: ${s.now}`));
    return html('section', 'step', picture(s, steps[i - 1], ctx), words);
  }));
  return [html('p', 'idea', g.idea), html('h3', '', 'What to look for'), list, html('h3', '', 'What to do'), cards, html('h3', '', 'What goes wrong'), html('p', '', g.wrong)];
}
