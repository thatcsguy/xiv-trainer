// Movable screen panels, like the game's HUD Layout.
// A panel stores where it sits as a fraction of the free space, so it keeps its place at any window size.

export const PANELS = {
  party:    { name: 'Party list',       x: 0.008, y: 0.02, scale: 1 },
  enemy:    { name: 'Boss castbar',     x: 0.5,   y: 0.015, scale: 1 },
  enemies:  { name: 'Enemy list',       x: 0.008, y: 0.8, scale: 1 },
  mystatus: { name: 'Your status effects', x: 0.5, y: 0.80, scale: 1 },
  hotbar:   { name: 'Action bar',       x: 0.5,   y: 0.975, scale: 1, shape: 'row' },
  controls: { name: 'Trainer controls', x: 0.99,  y: 0.975, scale: 1 },
  log:      { name: 'Fight log',        x: 0.99,  y: 0.02, scale: 1 },
};
const SHAPES = { row: 'One row', two: 'Two rows', column: 'Column' };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Layout {
  constructor(saved, onChange) {
    this.onChange = onChange;
    this.editing = false;
    this.state = {};
    this.els = {};
    for (const [id, def] of Object.entries(PANELS)) {
      this.state[id] = { ...def, hidden: false, ...(saved?.[id] || {}), name: def.name };
      const el = document.getElementById(id);
      this.els[id] = el;
      el.classList.add('panel');
      el.addEventListener('pointerdown', (e) => this.grab(e, id), true);
      el.addEventListener('click', (e) => { if (this.editing) { e.stopPropagation(); e.preventDefault(); } }, true);
      el.addEventListener('wheel', (e) => { if (this.editing) { e.preventDefault(); this.resize(id, e.deltaY < 0 ? 0.05 : -0.05); } }, { passive: false });
    }
    const watch = new ResizeObserver(() => this.apply());
    Object.values(this.els).forEach((el) => watch.observe(el));
    addEventListener('resize', () => this.apply());
    this.buildBar();
    this.apply();
  }

  buildBar() {
    const bar = document.getElementById('layoutbar');
    bar.innerHTML = `<b>Screen layout</b><span id="lname">Drag a panel. Scroll over it to resize.</span>
      <button data-a="smaller" aria-label="Smaller">\u2212</button><span id="lscale"></span><button data-a="bigger" aria-label="Bigger">+</button>
      <button data-a="shape"></button><button data-a="hide"></button><button data-a="defaults">Restore defaults</button><button data-a="done" class="primary">Done</button>`;
    bar.addEventListener('click', (e) => {
      const a = e.target.dataset?.a;
      const s = this.state[this.selected];
      if (a === 'done') this.edit(false);
      else if (a === 'defaults') { for (const [id, d] of Object.entries(PANELS)) this.state[id] = { hidden: false, ...d }; }
      else if (s && a === 'smaller') this.resize(this.selected, -0.05);
      else if (s && a === 'bigger') this.resize(this.selected, 0.05);
      else if (s && a === 'hide') s.hidden = !s.hidden;
      else if (a === 'shape') { const k = Object.keys(SHAPES); this.state.hotbar.shape = k[(k.indexOf(this.state.hotbar.shape) + 1) % k.length]; }
      this.apply();
      this.onChange(this.state);
    });
    addEventListener('keydown', (e) => {
      if (!this.editing) return;
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
      if (e.code === 'Escape') this.edit(false);
      else if (step && this.selected) this.moveBy(this.selected, step[0] * (e.shiftKey ? 10 : 1), step[1] * (e.shiftKey ? 10 : 1));
      else return;
      e.preventDefault(); e.stopPropagation();
    }, true);
  }

  edit(on) {
    this.editing = on;
    this.selected = null;
    document.body.classList.toggle('editing', on);
    document.getElementById('layoutbar').hidden = !on;
    this.apply();
    if (!on) this.onChange(this.state);
  }

  size(id) {
    const el = this.els[id];
    const s = this.state[id].scale;
    return [el.offsetWidth * s, el.offsetHeight * s];
  }

  apply() {
    for (const [id, s] of Object.entries(this.state)) {
      const el = this.els[id];
      if (id === 'hotbar') el.dataset.shape = s.shape;
      el.classList.toggle('off', s.hidden);
      el.classList.toggle('picked', this.editing && id === this.selected);
      el.dataset.panel = s.name;
      const [w, h] = this.size(id);
      const x = Math.max(0, innerWidth - w) * s.x;
      const y = Math.max(0, innerHeight - h) * s.y;
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${s.scale})`;
    }
    if (!this.editing) return;
    const s = this.state[this.selected];
    const bar = document.getElementById('layoutbar');
    bar.querySelector('#lname').textContent = s ? s.name : 'Drag a panel. Scroll over it to resize.';
    bar.querySelector('#lscale').textContent = s ? `${Math.round(s.scale * 100)}%` : '';
    for (const a of ['smaller', 'bigger', 'hide']) bar.querySelector(`[data-a=${a}]`).disabled = !s;
    bar.querySelector('[data-a=hide]').textContent = s?.hidden ? 'Show' : 'Hide';
    const shape = bar.querySelector('[data-a=shape]');
    shape.hidden = this.selected !== 'hotbar';
    shape.textContent = `Shape: ${SHAPES[this.state.hotbar.shape]}`;
  }

  moveBy(id, dx, dy) {
    const s = this.state[id];
    const [w, h] = this.size(id);
    const fx = Math.max(1, innerWidth - w);
    const fy = Math.max(1, innerHeight - h);
    s.x = clamp(s.x + dx / fx, 0, 1);
    s.y = clamp(s.y + dy / fy, 0, 1);
    this.apply();
  }

  resize(id, by) {
    this.selected = id;
    this.state[id].scale = Math.round(clamp(this.state[id].scale + by, 0.5, 2) * 100) / 100;
    this.apply();
    this.onChange(this.state);
  }

  grab(e, id) {
    if (!this.editing) return;
    e.preventDefault(); e.stopPropagation();
    this.selected = id;
    this.apply();
    const el = this.els[id];
    // Track against the start point so a panel pushed into an edge does not drift from the cursor.
    const s = this.state[id];
    const [w, h] = this.size(id);
    const fx = Math.max(1, innerWidth - w);
    const fy = Math.max(1, innerHeight - h);
    const from = { cx: e.clientX, cy: e.clientY, x: s.x, y: s.y };
    el.setPointerCapture(e.pointerId);
    const move = (m) => {
      s.x = clamp(from.x + (m.clientX - from.cx) / fx, 0, 1);
      s.y = clamp(from.y + (m.clientY - from.cy) / fy, 0, 1);
      this.apply();
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      this.onChange(this.state);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
}
