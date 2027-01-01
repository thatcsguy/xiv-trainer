// Everything that flashes: tells that last a while, and hits that flash and fade.
import * as THREE from 'three';
import { lineShape, clipToArena } from '/shared/geometry.js';
import { BOSS_HEIGHT } from './actors.js';

const COLORS = {
  electray: 0x6fd8ff, flight: 0xc46bff, dive: 0xff6fd0, vortex: 0x9a7bff, gleam: 0xbfe3ff, spark: 0xffe27a,
  cleave: 0xc46bff, star: 0xffa0f0, jolt: 0xff6a5c, cage: 0x8fd0ff, bolt: 0xffc861, raidwide: 0xb06cff,
  thrust: 0xff8a5c, storm: 0x9fd4ff, quake: 0xd9a25a, mercy: 0xffe9a8, collapse: 0xd01f3a, leap: 0x5aa8ff, rage: 0xffc861,
  lamp: 0xffb648, ember: 0xff7a35, tide: 0x38c8ff, spray: 0x9fe8ff, white: 0xfff6d8, black: 0x8a3df0, near: 0x5ad0ff, far: 0xff6a6a,
  night: 0x8f7bff, moon: 0xcfe0ff, gaze: 0xff3d5a, missed: 0xff2a3a,
  bash: 0xfff0b8, dance: 0xfff0b8, tower: 0x8fe0ff, eternal: 0xff5a4d,
};
const ARENA_HALF = 20;
const NEAR = '#ff6fc4';
const FAR = '#4fb4ff';

// Two-pass drawing of double-sided materials looks the same here and makes three.js look the shader up again every frame.
export const additive = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });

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
  if (shape.k === 'donut') return new THREE.RingGeometry(shape.ri, Math.min(shape.ro, 30), 72);
  if (shape.k === 'cone') return new THREE.CircleGeometry(shape.r, 24, shape.f - Math.PI / 2 - shape.a / 2, shape.a);
  return new THREE.PlaneGeometry(shape.w, shape.h);
}

export function place(mesh, shape, y) {
  mesh.rotation.set(-Math.PI / 2, 0, shape.rot || 0);
  mesh.position.set(shape.x, y, shape.z);
}

/** A flat shape with a bright outline. */
export function decal(shape, color, opacity) {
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
export function curtain(shape, color, height) {
  let geo;
  if (shape.k === 'cone') geo = new THREE.CylinderGeometry(shape.r, shape.r, height, 24, 1, true, shape.f - shape.a / 2, shape.a);
  else if (shape.k === 'circle') geo = new THREE.CylinderGeometry(shape.r, shape.r, height, 48, 1, true);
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

const glyphs = new Map();
/** An icon that floats in the world. Its picture is drawn and uploaded once, then shared by every sprite with that name. */
export function glyph(name, draw, w = 256, h = 128) {
  if (!glyphs.has(name)) glyphs.set(name, picture(draw, w, h));
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphs.get(name), transparent: true, depthTest: false, depthWrite: false }));
}

function picture(draw, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Three overlapping pink diamonds: closest players. Three spread, linked blue diamonds: farthest players. */
function diamonds(kind) {
  return glyph(kind, (g, w, h) => {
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

// Styles that land on top of each other. Dimmed, or the overlap hides the people inside.
const DIM = { thrust: 0.3, storm: 0.55, mercy: 0.4, leap: 0.5, collapse: 0.6, lamp: 0.6, white: 0.45, black: 0.55, spray: 0.6, night: 0.5, tide: 0.7, moon: 0.7 };
const TALL = { cleave: 9, missed: 12, leap: 8, quake: 2.2, thrust: 5 };

/** Stone thrown up along the ring a shockwave has reached. */
function rubble(shape) {
  const r = shape.k === 'donut' ? (shape.ri + shape.ro) / 2 : shape.r * 0.6;
  const n = Math.round(r * 3.2);
  const m = new THREE.InstancedMesh(new THREE.ConeGeometry(0.55, 1.9, 4), new THREE.MeshStandardMaterial({ color: 0x8a7a62, roughness: 0.9, transparent: true }), n);
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = ((i + Math.random() * 0.6) / n) * Math.PI * 2;
    const d = r + (Math.random() - 0.5) * 3.6;
    o.position.set(shape.x + Math.sin(a) * d, 0.5, shape.z + Math.cos(a) * d);
    o.rotation.set((Math.random() - 0.5) * 0.9, Math.random() * 3, (Math.random() - 0.5) * 0.9);
    o.scale.setScalar(Math.hypot(o.position.x, o.position.z) > 25.5 ? 0 : 0.6 + Math.random() * 0.8);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  }
  return m;
}

/** Soak spots: glow and rim. */
const TOWER = { water: [0x4fb8ff, 0xbfefff], fire: [0xff7a2a, 0xffd9a0], gold: [0xffb02e, 0xffe7a0], white: [0xfff0c0, 0xffffff], black: [0x6a1fd0, 0xc79bff] };

const ELECTROPE = new THREE.MeshStandardMaterial({ color: 0x4a3f78, metalness: 0.7, roughness: 0.3, emissive: 0x4b2ba0, emissiveIntensity: 0.6 });

export class Fx {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world; // { boss, memberPos(slot), aggro(), hints() }
    this.live = new Set();
  }

  /**
   * Draw one of every kind of material, out of sight, for a few frames. The browser then builds the shaders
   * while loading instead of in the middle of a pull. These are kept for good: three.js throws a shader away
   * when the last material using it goes, and the next hit would have to build it again.
   */
  warm() {
    if (!this.samples) {
      const dot = { k: 'circle', x: 0, z: 0, r: 0.1 };
      const box = new THREE.BoxGeometry(0.1, 0.1, 0.1);
      this.samples = new THREE.Group();
      this.samples.add(
        decal(dot, 0, 0), curtain(dot, 0, 0.1), rubble({ ...dot, r: 1 }), diamonds('closest'), diamonds('farthest'), new THREE.Mesh(box, ELECTROPE),
        new THREE.Mesh(box, new THREE.MeshBasicMaterial()), new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial()),
        new THREE.Mesh(box, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
      );
      this.samples.traverse((o) => { o.frustumCulled = false; });
      this.samples.position.y = -30;
      this.scene.add(this.samples);
    }
    this.samples.visible = true;
    this.warmFrames = 3;
  }

  clear() { for (const o of [...this.live]) this.drop(o); }

  drop(o) {
    this.live.delete(o);
    this.scene.remove(o.obj);
    o.obj.traverse((m) => {
      m.geometry?.dispose();
      if (m.material && m.material !== ELECTROPE) m.material.dispose();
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
    if (this.warmFrames && !--this.warmFrames) this.samples.visible = false;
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
    if (e.style === 'quake') g.add(rubble(shape));
    if (e.style === 'storm') g.add(bolt(new THREE.Vector3(shape.x, 22, shape.z), new THREE.Vector3(shape.x, 0, shape.z), color, 0.16));
    g.add(curtain(shape, color, TALL[e.style] ?? 3.6));
    g.traverse((o) => { if (o.material) o.material.opacity *= DIM[e.style] ?? 1; });
    this.fadeOut(g, now, e.style === 'gleam' || e.style === 'missed' || e.shape.tiles ? 2 : 0.7); // these linger so they can be counted
  }

  dive(e, now) {
    const b = this.world.boss.root.position;
    const from = e.drop ? new THREE.Vector3(e.x, 40, e.z) : new THREE.Vector3(b.x, BOSS_HEIGHT + 3, b.z);
    const to = new THREE.Vector3(e.x, 0.1, e.z);
    const g = new THREE.Group();
    const len = from.distanceTo(to);
    const streak = new THREE.Mesh(new THREE.ConeGeometry(0.8, len, 10, 1, true), additive(e.drop ? 0x5aa8ff : 0xff6fd0, 0.55));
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
    const col = new THREE.Mesh(new THREE.CylinderGeometry(e.small ? 0.8 : 1.6, e.small ? 1.3 : 2.6, 16, 20, 1, true), additive(0xb06cff, 0.6));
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
    m.position.set(f.x ?? 0, 0.06, f.z ?? 0);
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

  /** The blue marker over someone a dragoon is about to land on. */
  fx_leapmark(f) {
    const s = glyph('leapmark', (g, w) => {
      const c = w / 2;
      g.translate(c, c);
      g.shadowColor = '#2f8cff'; g.shadowBlur = 14;
      g.strokeStyle = '#7fd0ff'; g.fillStyle = '#bfeaff';
      g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 58, 0, 7); g.stroke();
      g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 34, 0, 7); g.stroke();
      for (let i = 0; i < 8; i++) {
        g.beginPath(); g.moveTo(-9, -70); g.lineTo(16, -84); g.lineTo(4, -112); g.lineTo(26, -78); g.lineTo(10, -62); g.fill();
        g.rotate(Math.PI / 4);
      }
      g.lineWidth = 6; g.beginPath(); g.moveTo(0, -44); g.lineTo(0, 44); g.moveTo(-14, 26); g.lineTo(0, 46); g.lineTo(14, 26); g.stroke();
    }, 256, 256);
    s.scale.setScalar(2.3);
    this.add(s, f.at, f.end, (t) => {
      const p = this.world.memberPos(f.slot);
      s.position.set(p.x, p.y + 4.1, p.z);
      s.material.rotation = -t * 1.6;
      s.material.opacity = Math.min(1, t * 4);
    });
  }

  /** A puddle that spreads until it goes off. Its real edge is only reached at the end. */
  fx_puddle(f) {
    const g = new THREE.Group();
    const dark = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0x0c0206, transparent: true, opacity: 0.72, depthWrite: false }));
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), additive(0xff2a48, 0.95));
    g.add(dark, rim);
    for (const [r, len] of [[0.72, 2.2], [0.5, 1.6], [0.28, 2.6]]) {
      const arc = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.07, 32, 1, r * 9, len), additive(0xd01f3a, 0.7));
      g.add(arc);
    }
    g.rotation.x = -Math.PI / 2;
    g.position.set(f.x, 0.03 + (Math.abs(f.x) + Math.abs(f.z)) * 0.0004, f.z);
    this.add(g, f.at, f.end, (t, k) => {
      g.scale.setScalar((f.from + (f.to - f.from) * k) * Math.min(1, t * 3));
      g.children.forEach((m, i) => { if (i > 1) m.rotation.z = -t * (1.4 + i * 0.5); });
    });
  }

  fx_tower(f) {
    const g = new THREE.Group();
    const [base, rim] = TOWER[f.color] ?? TOWER.water;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(f.r, 48), additive(base, 0.22));
    const ring = new THREE.Mesh(new THREE.RingGeometry(f.r - 0.2, f.r, 48), additive(rim, 0.95));
    disc.rotation.x = ring.rotation.x = -Math.PI / 2;
    disc.position.y = 0.09;
    ring.position.y = 0.1;
    const column = curtain({ k: 'circle', x: 0, z: 0, r: f.r }, base, 7);
    const sword = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), additive(rim, 0.9));
    sword.scale.set(0.5, 2, 0.5);
    g.add(disc, ring, column, sword);
    // One bright spot on the floor for every person it needs.
    for (let i = 0; i < (f.need ?? 0); i++) {
      const pip = new THREE.Mesh(new THREE.CircleGeometry(0.38, 20), additive(rim, 1));
      const a = (i / f.need) * Math.PI * 2;
      pip.rotation.x = -Math.PI / 2;
      pip.position.set(f.need > 1 ? Math.sin(a) * f.r * 0.5 : 0, 0.11, f.need > 1 ? Math.cos(a) * f.r * 0.5 : 0);
      g.add(pip);
    }
    g.position.set(f.x, 0, f.z);
    this.add(g, f.at, f.end, (t, k) => {
      const grow = Math.min(1, t * 2);
      g.scale.set(grow, grow, grow);
      sword.position.y = 9 - 7 * k;
      sword.rotation.y = t * 2;
      column.material.opacity = 0.24 + 0.08 * Math.sin(t * 5);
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

/** A tether between an enemy and whoever holds it. */
export function tetherLine(scene) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 8), additive(0xfff0c0, 0.95));
  const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1, 10), additive(0xff8a2a, 0.5));
  g.add(core, halo);
  scene.add(g);
  const up = new THREE.Vector3(0, 1, 0);
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  return {
    update(from, to, now) {
      a.copy(from).setY(2.2);
      b.copy(to).setY(to.y + 1.1);
      const len = a.distanceTo(b);
      g.position.copy(a).lerp(b, 0.5);
      g.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
      g.scale.set(1, len, 1);
      halo.material.opacity = 0.42 + 0.16 * Math.sin(now * 12);
    },
    dispose() { g.removeFromParent(); for (const m of g.children) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

/** Purple cube that floats over anyone carrying an Electrical Condenser. */
export function condenserCube() {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
  g.add(new THREE.Mesh(geo, additive(0xa060ff, 0.5)), new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xe6ccff })));
  g.visible = false;
  return g;
}
