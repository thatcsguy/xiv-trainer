// Everything that flashes: tells that last a while, and hits that flash and fade.
import * as THREE from 'three';
import { lineShape, clipToArena } from '/shared/geometry.js';
import { BOSS_HEIGHT } from './actors.js';

const COLORS = {
  electray: 0x6fd8ff, flight: 0xc46bff, dive: 0xff6fd0, vortex: 0x9a7bff, gleam: 0xbfe3ff, spark: 0xffe27a,
  cleave: 0xc46bff, star: 0xffa0f0, jolt: 0xff6a5c, cage: 0x8fd0ff, bolt: 0xffc861, raidwide: 0xb06cff,
};
const ARENA_HALF = 20;
const NEAR = '#ff6fc4';
const FAR = '#4fb4ff';

const additive = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

const fadeUp = (() => {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#000'); grad.addColorStop(1, '#fff');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
})();

function flat(shape) {
  if (shape.k === 'circle') return new THREE.CircleGeometry(shape.r, 64);
  if (shape.k === 'donut') return new THREE.RingGeometry(shape.ri, Math.min(shape.ro, 29), 72);
  return new THREE.PlaneGeometry(shape.w, shape.h);
}

function place(mesh, shape, y) {
  mesh.rotation.set(-Math.PI / 2, 0, shape.rot || 0);
  mesh.position.set(shape.x, y, shape.z);
}

/** A flat shape with a bright outline. */
function decal(shape, color, opacity) {
  const g = new THREE.Group();
  const geo = flat(shape);
  const fill = new THREE.Mesh(geo, additive(color, opacity));
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color, transparent: true, opacity: Math.min(1, opacity * 2.5) }));
  place(fill, shape, 0.04);
  place(edge, shape, 0.05);
  g.add(fill, edge);
  return g;
}

/** One slightly inset square per floor tile, so the rings of an explosion can be counted. */
function tilesIn(shape, size) {
  const out = [];
  for (let x = shape.x - shape.w / 2 + size / 2; x < shape.x + shape.w / 2; x += size) {
    for (let z = shape.z - shape.h / 2 + size / 2; z < shape.z + shape.h / 2; z += size) out.push({ k: 'rect', x, z, w: size - 0.4, h: size - 0.4 });
  }
  return out;
}

/** Light rising off the outline of a hit. */
function curtain(shape, color, height) {
  let geo;
  if (shape.k === 'circle') geo = new THREE.CylinderGeometry(shape.r, shape.r, height, 48, 1, true);
  else if (shape.k === 'donut') geo = new THREE.CylinderGeometry(shape.ri, shape.ri, height, 48, 1, true);
  else {
    geo = new THREE.BoxGeometry(shape.w, height, shape.h);
    geo.setIndex([...geo.index.array].filter((_, i) => i < 12 || i >= 24)); // sides only
  }
  const mat = additive(color, 0.5);
  mat.alphaMap = fadeUp;
  const m = new THREE.Mesh(geo, mat);
  m.position.set(shape.x, height / 2, shape.z);
  m.rotation.y = shape.rot || 0;
  return m;
}

function bolt(from, to, color, radius = 0.09) {
  const pts = [];
  const n = 9;
  const amp = from.distanceTo(to) * 0.045;
  for (let i = 0; i <= n; i++) {
    const p = from.clone().lerp(to, i / n);
    if (i && i < n) p.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(amp * 2));
    pts.push(p);
  }
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 36, radius, 5), additive(color, 1));
}

function glyph(draw, w = 256, h = 128) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }));
}

/** Three overlapping pink diamonds: closest players. Three spread, linked blue diamonds: farthest players. */
function diamonds(kind) {
  return glyph((g, w, h) => {
    const near = kind === 'closest';
    const color = near ? NEAR : FAR;
    g.shadowColor = color; g.shadowBlur = 12; g.strokeStyle = color;
    if (!near) { g.lineWidth = 6; g.beginPath(); g.moveTo(24, h / 2); g.lineTo(w - 24, h / 2); g.stroke(); }
    for (const [dx, r] of [[-1, 26], [1, 26], [0, 46]]) {
      const x = w / 2 + dx * (near ? 36 : 96);
      g.beginPath();
      g.moveTo(x, h / 2 - r); g.lineTo(x + r, h / 2); g.lineTo(x, h / 2 + r); g.lineTo(x - r, h / 2);
      g.closePath();
      g.fillStyle = color; g.fill();
      g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.strokeStyle = color;
    }
  });
}

const ELECTROPE = new THREE.MeshStandardMaterial({ color: 0x4a3f78, metalness: 0.7, roughness: 0.3, emissive: 0x4b2ba0, emissiveIntensity: 0.6 });

export class Fx {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world; // { boss, memberPos(slot), aggro(), hints() }
    this.live = new Set();
  }

  clear() { for (const o of [...this.live]) this.drop(o); }

  drop(o) {
    this.live.delete(o);
    this.scene.remove(o.obj);
    o.obj.traverse((m) => {
      m.geometry?.dispose();
      if (m.material && m.material !== ELECTROPE) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
    });
  }

  /** `at` and `end` are fight-clock seconds. update(t, k, now) gets elapsed seconds and 0-1 progress. */
  add(obj, at, end, update) {
    const o = { obj, at, end, update };
    this.scene.add(obj);
    this.live.add(o);
    return o;
  }

  tick(now) {
    for (const o of [...this.live]) {
      if (now >= o.end || now < o.at - 1) { this.drop(o); continue; }
      const t = Math.max(0, now - o.at);
      o.update?.(t, Math.min(1, t / (o.end - o.at)), now);
    }
  }

  fadeOut(obj, at, dur, base = 1) {
    const mats = [];
    obj.traverse((m) => { if (m.material) mats.push([m.material, m.material.opacity * base]); });
    return this.add(obj, at, at + dur, (_t, k) => { for (const [m, o] of mats) m.opacity = o * (1 - k) ** 1.6; });
  }

  // ---- instant events ---------------------------------------------------------------------

  boom(e, now) {
    const color = COLORS[e.style] ?? 0xffffff;
    if (!e.shape) {
      const shape = { k: 'circle', x: 0, z: 0, r: 28 };
      this.fadeOut(decal(shape, color, 0.4), now, 0.9);
      return;
    }
    const g = new THREE.Group();
    const shape = e.shape.tiles ? clipToArena(e.shape, ARENA_HALF) : e.shape;
    if (e.shape.tiles) for (const s of tilesIn(shape, (2 * ARENA_HALF) / e.shape.tiles)) g.add(decal(s, color, 0.3));
    else g.add(decal(shape, color, 0.6));
    g.add(curtain(shape, color, e.style === 'cleave' ? 9 : 3.6));
    this.fadeOut(g, now, e.style === 'gleam' || e.shape.tiles ? 2 : 0.7); // these linger so they can be counted
  }

  dive(e, now) {
    const from = new THREE.Vector3(this.world.boss.root.position.x, BOSS_HEIGHT + 3, this.world.boss.root.position.z);
    const to = new THREE.Vector3(e.x, 0.1, e.z);
    const g = new THREE.Group();
    const len = from.distanceTo(to);
    const streak = new THREE.Mesh(new THREE.ConeGeometry(0.8, len, 10, 1, true), additive(0xff6fd0, 0.55));
    streak.position.copy(from).lerp(to, 0.5);
    streak.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize());
    g.add(streak);
    this.fadeOut(g, now, 0.45);
  }

  beam(slot, now) { this.zapTo(() => this.world.memberPos(slot).clone().setY(1.2), now); }

  zapTo(where, now) {
    const b = this.world.boss.root.position;
    const from = new THREE.Vector3(b.x, 5.2, b.z);
    const g = new THREE.Group();
    g.add(bolt(from, where(), 0xe6d4ff, 0.10), bolt(from, where(), 0x8f5cff, 0.2));
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), additive(0xd9b8ff, 0.8));
    flash.position.copy(where());
    g.add(flash);
    this.fadeOut(g, now, 0.65);
  }

  blink(e, now) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.6, 16, 20, 1, true), additive(0xb06cff, 0.6));
    col.position.set(e.x, 8, e.z);
    this.fadeOut(col, now, 0.6);
  }

  // ---- tells with a duration --------------------------------------------------------------

  start(f) {
    const make = this[`fx_${f.fx}`];
    if (make) make.call(this, f);
    else console.warn('No drawing for effect', f.fx);
  }

  fx_tele(f) {
    const d = decal(f.shape, f.hidden ? 0x57e0c8 : 0xff9a4d, f.hidden ? 0.16 : 0.34);
    this.add(d, f.at, f.end, (t) => {
      d.visible = !f.hidden || this.world.hints();
      d.children[0].material.opacity = (f.hidden ? 0.16 : 0.30) * (0.8 + 0.2 * Math.sin(t * 9)) * Math.min(1, t * 4);
    });
  }

  /** A gun cube floats level with exactly the strip it is about to hit. */
  fx_battery(f) {
    const g = new THREE.Group();
    const cube = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 3.2), ELECTROPE);
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(cube.geometry), new THREE.LineBasicMaterial({ color: 0x9fe6ff }));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 2.0, 12), ELECTROPE);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.x = 2.2;
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10), additive(0x8fe4ff, 0.9));
    muzzle.position.x = 3.3;
    g.add(cube, lines, barrel, muzzle);
    g.rotation.y = f.north ? -Math.PI / 2 : f.dir > 0 ? 0 : Math.PI;
    this.add(g, f.at, f.end, (t, k) => {
      const rise = Math.min(1, t * 2.5);
      g.position.set(f.x, 2.0 * rise - 3 * (1 - rise) + Math.sin(t * 2.2) * 0.08, f.z);
      muzzle.scale.setScalar(0.25 + 1.1 * k + 0.12 * Math.sin(t * 30) * k);
    });
  }

  /** Thin rays from her wings marking the five lanes. */
  fx_wingbeam(f) {
    const g = new THREE.Group();
    const from = new THREE.Vector3(f.x * 0.22, 5.4, -18.6);
    const ray = bolt(from, new THREE.Vector3(f.x, 0.3, -19.6), 0xc77dff, 0.07);
    const run = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 39.5), additive(0xb45cff, 0.7));
    run.position.set(f.x, 0.3, 0);
    g.add(ray, run);
    this.add(g, f.at, f.end, (t) => {
      const grow = Math.min(1, t / 0.7);
      run.scale.set(1, 1, grow);
      run.position.z = -19.75 + 19.75 * grow;
      run.material.opacity = 0.5 + 0.25 * Math.sin(t * 14);
    });
  }

  /** What a wing beam leaves behind. The ones about to burst flare up. */
  fx_ember(f) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 40), additive(0x9a52e8, 0.75));
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 40), additive(0xff8ae8, 0));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    core.position.y = 0.12;
    g.position.x = f.x;
    g.add(core, halo);
    this.add(g, f.at, f.end, (t) => {
      const hot = f.hotAfter != null && t > f.hotAfter ? Math.min(1, (t - f.hotAfter) * 3) : 0;
      core.material.color.setHex(hot ? 0xffc4fb : 0x7a3fc0);
      core.scale.set(1 + hot * 2.6, 1 + hot * 7, 1);
      core.material.opacity = 0.6 + hot * 0.4 * (0.7 + 0.3 * Math.sin(t * 24));
      halo.material.opacity = hot * (0.38 + 0.14 * Math.sin(t * 24));
    });
  }

  fx_diamonds(f) {
    const g = new THREE.Group();
    const icons = f.seq.map((k) => { const s = diamonds(k); g.add(s); return s; });
    this.add(g, f.at, f.end, (_t, _k, now) => {
      const done = f.hits ? f.hits.filter((h) => h <= now).length : 0;
      const b = this.world.boss.root.position;
      g.position.set(b.x, BOSS_HEIGHT - 0.2, b.z);
      const left = icons.length - done;
      icons.forEach((s, i) => {
        s.visible = i >= done;
        const next = i === done;
        s.scale.set(next ? 4.2 : 2.4, next ? 2.1 : 1.2, 1);
        s.center.set(0.5 - ((i - done) - (left - 1) / 2) * (next ? 0.75 : 1.2), 0.5);
        s.material.opacity = next ? 1 : 0.6;
      });
    });
  }

  /** Energy at her feet for the first Narrowing or Widening hit: a ring for the donut, a disc for the point-blank. */
  fx_ringtell(f) {
    const donut = f.shape === 'donut';
    const m = new THREE.Mesh(donut ? new THREE.RingGeometry(5.6, 7.4, 64) : new THREE.CircleGeometry(4.4, 48), additive(donut ? 0x6fd8ff : 0xc46bff, 0.5));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.06;
    this.add(m, f.at, f.end, (t) => {
      const p = (t % 1.1) / 1.1;
      m.scale.setScalar(donut ? 1.35 - 0.35 * p : 0.35 + 0.75 * p);
      m.material.opacity = 0.6 * Math.sin(Math.PI * p);
    });
  }

  fx_mine(f) {
    const g = new THREE.Group();
    const cube = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 2.6), ELECTROPE);
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(cube.geometry), new THREE.LineBasicMaterial({ color: 0x7fd4ff }));
    const pad = decal({ k: 'rect', x: 0, z: 0, w: 9.6, h: 9.6 }, 0x4f9dff, 0.12);
    const spin = new THREE.Group();
    spin.add(cube, lines);
    g.add(spin, pad);
    g.position.set(f.x, 0, f.z);
    this.add(g, f.at, f.end, (t) => {
      const drop = Math.min(1, t * 3);
      spin.position.y = 2.3 + (1 - drop) * 9 + Math.sin(t * 1.8) * 0.12;
      spin.rotation.y = t * 0.6;
    });
  }

  fx_zap(f) { this.zapTo(() => new THREE.Vector3(f.x, 2.3, f.z), f.at); }

  /** Eight small orbs: spread. Four large orbs: pairs. */
  fx_orbs(f) {
    const g = new THREE.Group();
    const r = f.n === 8 ? 0.42 : 1.0;
    for (let i = 0; i < f.n; i++) {
      const o = new THREE.Group();
      o.add(new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), new THREE.MeshBasicMaterial({ color: 0xffe9ff })));
      o.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.45, 18, 12), additive(0xc05cff, 0.45)));
      g.add(o);
    }
    this.add(g, f.at, f.end, (t) => {
      const b = this.world.boss.root.position;
      g.position.set(b.x, 4.4, b.z);
      const grow = Math.min(1, t * 2);
      g.children.forEach((o, i) => {
        const a = (i / f.n) * Math.PI * 2 + t * 1.1;
        o.position.set(Math.sin(a) * 4.4 * grow, Math.sin(t * 2 + i) * 0.2, Math.cos(a) * 4.4 * grow);
      });
    });
  }

  fx_busterline(f) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 60), additive(0xff4a3d, 0.4));
    this.add(m, f.at, f.end, (t) => {
      const b = this.world.boss.root.position;
      const p = this.world.memberPos(this.world.aggro());
      place(m, lineShape(b.x, b.z, p.x, p.z, 60, 5), 0.05);
      m.material.opacity = 0.32 + 0.12 * Math.sin(t * 10);
    });
  }

  fx_stackmark(f) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.8, 6, 64), additive(0xffc861, 0.8));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);
    const arrows = [0, 1, 2, 3].map((i) => {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.5, 4), additive(0xffc861, 0.9));
      a.rotation.order = 'YXZ';
      a.rotation.set(-Math.PI / 2, (i * Math.PI) / 2, 0);
      g.add(a);
      return a;
    });
    this.add(g, f.at, f.end, (t) => {
      const p = this.world.memberPos(f.slot);
      g.position.set(p.x, 0, p.z);
      const d = 5.2 - 1.6 * ((t * 1.3) % 1);
      arrows.forEach((a, i) => a.position.set(Math.sin((i * Math.PI) / 2) * d, 0.5, Math.cos((i * Math.PI) / 2) * d));
    });
  }
}

/** Purple cube that floats over anyone carrying an Electrical Condenser. */
export function condenserCube() {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
  g.add(new THREE.Mesh(geo, additive(0xa060ff, 0.5)), new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xe6ccff })));
  g.visible = false;
  return g;
}
