// Tells for The Long Vigil: signs, lanterns, orbs on chains, waves, painted halves, echoes and hourglasses.
import * as THREE from 'three';
import { bearing } from '/shared/geometry.js';
import { Fx, additive, place, decal, curtain, glyph } from './fx.js';
import { BOSS_HEIGHT } from './actors.js';

const COLOR = { ring: 0x45d6ff, disc: 0xff6a4a, spread: 0xffd257, pairs: 0xa8ff7a };
/** Keeps its colour where a glowing material would wash out to white. */
const solid = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false });
const flatten = (m, y = 0.06) => { m.rotation.x = -Math.PI / 2; m.position.y = y; return m; };
const faceOf = (deg) => Math.PI - (deg * Math.PI) / 180;

// ---- signs: pictures that float in the world ---------------------------------------------------
const disc = (g, w, color) => {
  g.translate(w / 2, w / 2);
  g.fillStyle = 'rgba(10, 8, 22, .82)'; g.strokeStyle = color; g.lineWidth = 12;
  g.shadowColor = color; g.shadowBlur = 16;
  g.beginPath(); g.arc(0, 0, 104, 0, 7); g.fill(); g.stroke();
  g.shadowBlur = 0; g.fillStyle = g.strokeStyle = color; g.lineCap = g.lineJoin = 'round';
};
const dart = (g, r, len) => { g.beginPath(); g.moveTo(0, -r - len); g.lineTo(len * 0.62, -r); g.lineTo(-len * 0.62, -r); g.fill(); };
const SIGNS = {
  /** Eight darts pointing out. */
  spread: (g, w) => { disc(g, w, '#ffd257'); for (let i = 0; i < 8; i++) { dart(g, 44, 34); g.rotate(Math.PI / 4); } g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill(); },
  /** Four linked couples. */
  pairs: (g, w) => {
    disc(g, w, '#a8ff7a');
    for (let i = 0; i < 4; i++) {
      g.lineWidth = 9; g.beginPath(); g.moveTo(-15, -58); g.lineTo(15, -58); g.stroke();
      for (const x of [-17, 17]) { g.beginPath(); g.arc(x, -58, 15, 0, 7); g.fill(); }
      g.rotate(Math.PI / 2);
    }
  },
  /** Four arrows pointing in. */
  stack: (g, w) => { disc(g, w, '#ffb648'); for (let i = 0; i < 4; i++) { g.save(); g.rotate(Math.PI); dart(g, 20, 52); g.restore(); g.rotate(Math.PI / 2); } },
  near: (g, w) => { disc(g, w, '#5ad0ff'); for (const y of [-48, 0, 48]) { g.beginPath(); g.arc(0, y * 0.62, 20, 0, 7); g.fill(); } },
  far: (g, w) => { disc(g, w, '#ff6a6a'); g.lineWidth = 8; g.beginPath(); g.moveTo(0, -66); g.lineTo(0, 66); g.stroke(); for (const y of [-66, 66]) { g.beginPath(); g.arc(0, y, 20, 0, 7); g.fill(); } },
  eye: (g, w) => {
    disc(g, w, '#ff3d5a');
    g.lineWidth = 11; g.beginPath(); g.moveTo(-76, 0); g.quadraticCurveTo(0, -78, 76, 0); g.quadraticCurveTo(0, 78, -76, 0); g.stroke();
    g.beginPath(); g.arc(0, 0, 25, 0, 7); g.fill();
  },
};
const swapSign = (label, color) => (g, w) => {
  disc(g, w, color);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -14, 40, Math.PI / 2, -Math.PI / 2); g.fill();
  g.fillStyle = '#7a2fe0'; g.beginPath(); g.arc(0, -14, 40, -Math.PI / 2, Math.PI / 2); g.fill();
  g.fillStyle = color; g.font = '800 44px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.fillText(label, 0, 76);
};
SIGNS.flipsup = swapSign('T+H', '#8fe8a8');
SIGNS.flipdps = swapSign('DPS', '#ff8f8f');
for (let n = 1; n <= 8; n++) {
  const color = n % 2 ? '#7fd0ff' : '#ff9ad0';
  SIGNS[`n${n}`] = (g, w) => { disc(g, w, color); g.fillStyle = '#fff'; g.font = '800 150px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 0, 10); };
}

Object.assign(Fx.prototype, {
  /** A picture over a player (`slot`), the boss, another enemy (`foe`) or a place on the floor. */
  fx_sign(f) {
    const s = glyph(`sign-${f.kind}`, SIGNS[f.kind], 256, 256);
    const size = f.slot ? 1.9 : 3.2;
    this.add(s, f.at, f.end, (t) => {
      const p = f.slot ? this.world.memberPos(f.slot) : f.boss ? this.world.boss.root.position : f.foe ? this.world.foe(f.foe) : f;
      if (p) s.position.set(p.x, f.slot ? 3.9 : f.y ?? BOSS_HEIGHT + 1.6, p.z);
      s.scale.setScalar(size * Math.min(1, t * 6));
    });
  },

  /** A practice swing: half the floor flashes once, without hurting anyone. */
  fx_swing(f) {
    const round = this.world.round();
    const g = new THREE.Group();
    const [x, z] = bearing(10, f.deg);
    const d = decal(round ? { k: 'cone', x: 0, z: 0, r: 20, f: faceOf(f.deg), a: Math.PI } : { k: 'rect', x, z, w: 40, h: 20, rot: faceOf(f.deg) }, 0xffb648, 0.3);
    const n = glyph(`sign-n${f.n}`, SIGNS[`n${f.n}`], 256, 256);
    n.position.set(x * 1.2, 5, z * 1.2);
    n.scale.setScalar(3.4);
    g.add(d, n);
    this.add(g, f.at, f.end, (_t, k) => {
      d.children[0].material.opacity = 0.6 * Math.sin(Math.PI * Math.min(1, k * 1.15));
      d.children[1].material.opacity = 1 - k;
    });
  },

  /** Arrows round the boss: the way something is about to turn. turn 1 is clockwise seen from above. */
  fx_spin(f) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const arc = new THREE.Group();
      // In floor space angles run counter-clockwise, so a clockwise arrow has its head at the small end.
      arc.add(flatten(new THREE.Mesh(new THREE.RingGeometry(6.4, 7.1, 28, 1, 0, 1.35), additive(0xffe08a, 0.95)), 0.12));
      const a = f.turn > 0 ? -0.12 : 1.47;
      const head = flatten(new THREE.Mesh(new THREE.CircleGeometry(1.15, 3), additive(0xffe08a, 1)), 0.13);
      head.position.set(Math.cos(a) * 6.75, 0.13, -Math.sin(a) * 6.75);
      head.rotation.z = a + (f.turn > 0 ? -Math.PI / 2 : Math.PI / 2);
      arc.add(head);
      arc.rotation.y = (i * Math.PI * 2) / 3;
      g.add(arc);
    }
    this.add(g, f.at, f.end, (t) => { g.rotation.y = -f.turn * t * 1.5; });
  },

  /** A lamp post that flares at the given moments. */
  fx_lantern(f) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 4.4, 8), new THREE.MeshStandardMaterial({ color: 0x3a2f28, metalness: 0.6, roughness: 0.5 }));
    post.position.y = 2.2;
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.75), additive(0xffb648, 0.5));
    lamp.position.y = 4.9;
    const pad = flatten(new THREE.Mesh(new THREE.PlaneGeometry(19.6, 19.6), additive(0xff8a2a, 0)), 0.05);
    const beam = curtain({ k: 'rect', x: 0, z: 0, w: 19.6, h: 19.6 }, 0xffb648, 5);
    g.add(post, lamp, pad, beam);
    g.position.set(f.x, 0, f.z);
    this.add(g, f.at, f.end, (t, _k, now) => {
      const on = f.lit.some((at) => now >= at && now < at + 1);
      lamp.scale.setScalar(on ? 1.9 : 0.8 + 0.05 * Math.sin(t * 5));
      lamp.material.opacity = on ? 1 : 0.4;
      pad.material.opacity += ((on ? 0.42 : 0) - pad.material.opacity) * 0.2;
      beam.material.opacity = pad.material.opacity;
    });
  },

  /** An orb running along its chain. It reaches the end exactly when the effect ends. */
  fx_chain(f) {
    const g = new THREE.Group();
    const color = COLOR[f.kind];
    const y = 1.3 + f.lift;
    const len = f.speed * f.dur;
    const [ux, uz] = bearing(1, f.deg);
    if (!f.lift) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, len), additive(color, 0.55));
      line.position.set(f.x + (ux * len) / 2, y, f.z + (uz * len) / 2);
      line.rotation.y = faceOf(f.deg);
      const end = flatten(new THREE.Mesh(new THREE.RingGeometry(0.85, 1.1, 32), additive(color, 0.9)), 0.07);
      end.position.set(f.x, 0.07, f.z);
      g.add(line, end);
    }
    const head = new THREE.Group();
    if (f.kind === 'ring') head.add(flatten(new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.34, 10, 36), solid(0x1fb4e8)), 0));
    else if (f.kind === 'disc') head.add(new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 14), solid(0xe8492a)));
    else { const s = glyph(`sign-${f.kind}`, SIGNS[f.kind], 256, 256); s.scale.setScalar(2.4); head.add(s); }
    g.add(head);
    this.add(g, f.at, f.end, (t, k) => {
      const left = len * (1 - k);
      head.position.set(f.x + ux * left, y, f.z + uz * left);
      head.scale.setScalar(Math.min(1, t * 3));
    });
  },

  /** A wall of water gathering at the edge the wave will come from. */
  fx_wave(f) {
    const g = new THREE.Group();
    const [x, z] = bearing(21.5, f.deg);
    const rows = [0, 1, 2].map((i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(38 - i * 5, 5.5 - i, 30, 1), additive([0x1f8fd0, 0x52c4ff, 0xc9f3ff][i], 0.5));
      m.position.set(0, 0, i * 0.5);
      g.add(m);
      return m;
    });
    for (let i = -2; i <= 2; i++) { // arrows on the floor, the way it will push
      const a = flatten(new THREE.Mesh(new THREE.CircleGeometry(1.1, 3), additive(0x8fe4ff, 0.9)), 0.08);
      a.rotation.z = -Math.PI / 2;
      a.position.set(i * 6.5, 0.08, 4.5);
      g.add(a);
    }
    g.position.set(x, 0, z);
    g.rotation.y = faceOf(f.deg + 180);
    this.add(g, f.at, f.end, (t, k) => {
      rows.forEach((m, i) => { m.scale.y = 0.25 + k * 1.2 + 0.08 * Math.sin(t * 5 + i); m.position.y = (5.5 - i) * 0.5 * m.scale.y; });
      g.children.slice(3).forEach((a) => { a.position.z = 4.5 + ((t * 5) % 4); a.material.opacity = 0.9 - 0.2 * ((t * 5) % 4); });
    });
  },

  /** Rings running outwards from the middle: a push from the boss. */
  fx_surge(f) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) g.add(flatten(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), additive(0x8fe4ff, 0.8)), 0.08));
    for (let i = 0; i < 8; i++) {
      const arm = new THREE.Group();
      const a = flatten(new THREE.Mesh(new THREE.CircleGeometry(0.9, 3), additive(0x8fe4ff, 0.9)), 0.09);
      a.rotation.z = -Math.PI / 2;
      a.position.z = 4;
      arm.add(a);
      arm.rotation.y = (i * Math.PI) / 4;
      g.add(arm);
    }
    this.add(g, f.at, f.end, (t) => {
      g.children.forEach((m, i) => {
        if (i < 3) { const p = (t * 0.6 + i / 3) % 1; m.scale.setScalar(1 + p * 14); m.material.opacity = 0.8 * (1 - p); } else m.children[0].position.z = 3 + ((t * 4) % 4);
      });
    });
  },

  /** The floor in white and black. */
  fx_verdict(f) {
    const g = new THREE.Group();
    for (const [deg, color] of [[f.white, 0xfff3cf], [f.white + 180, 0x7a2fe0]]) {
      const [x, z] = bearing(10, deg);
      const shape = f.round ? { k: 'cone', x: 0, z: 0, r: 20, f: faceOf(deg), a: Math.PI } : { k: 'rect', x, z, w: 40, h: 20, rot: faceOf(deg) };
      if (color === 0x7a2fe0) {
        const dark = new THREE.Mesh(f.round ? new THREE.CircleGeometry(20, 48, shape.f - Math.PI, Math.PI) : new THREE.PlaneGeometry(40, 20), new THREE.MeshBasicMaterial({ color: 0x0a0114, transparent: true, opacity: 0.7, depthWrite: false }));
        place(dark, shape, 0.028);
        g.add(dark);
      }
      g.add(decal(shape, color, color === 0x7a2fe0 ? 0.3 : 0.42));
    }
    this.add(g, f.at, f.end, (t) => { g.visible = t > 0.15 || (t * 30) % 2 > 1; });
  },

  /** Ground that burns. Faint until it starts to hurt. */
  fx_pool(f) {
    const d = decal({ k: 'circle', x: f.x, z: f.z, r: f.r }, 0xff5a1f, 0.3);
    this.add(d, f.at, f.end, (t) => { d.children[0].material.opacity = (t > 2.4 ? 0.5 : 0.18) + 0.08 * Math.sin(t * 13); });
  },

  /** The jump of a summons from one person to the next. */
  fx_hop(f) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1, 8), additive(f.color === 'near' ? 0x5ad0ff : 0xff6a6a, 1));
    const up = new THREE.Vector3(0, 1, 0);
    this.add(m, f.at, f.end, (_t, k) => {
      const a = this.world.memberPos(f.from).clone().setY(1.4);
      const b = this.world.memberPos(f.to).clone().setY(1.4);
      const len = a.distanceTo(b) || 0.01;
      m.position.copy(a).lerp(b, 0.5);
      m.scale.set(1, len, 1);
      m.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
      m.material.opacity = 1 - k;
    });
  },

  /** The copy of yourself you will be pulled back to. Yours is brighter. */
  fx_echo(f) {
    const mine = f.slot === this.world.me();
    const color = mine ? 0xffe08a : 0x8f9bff;
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.1, 4, 10), additive(color, mine ? 0.7 : 0.35));
    body.position.y = 0.95;
    const ring = flatten(new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 28), additive(color, mine ? 1 : 0.5)), 0.07);
    g.add(body, ring);
    g.position.set(f.x, 0, f.z);
    this.add(g, f.at, f.end, (t) => { ring.scale.setScalar(1 + 0.15 * Math.sin(t * 4)); });
  },

  fx_glass(f) {
    const g = new THREE.Group();
    const glass = additive(0xa99bff, 0.6);
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.6, 16, 1, true), glass);
    const bottom = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.6, 16, 1, true), glass.clone());
    top.rotation.x = Math.PI;
    top.position.y = 3.1;
    bottom.position.y = 1.5;
    const sand = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.1, 16), additive(0xffd257, 0.9));
    sand.position.y = 1.2;
    const rim = decal({ k: 'circle', x: 0, z: 0, r: 1.3 }, 0xa99bff, 0.3);
    g.add(top, bottom, sand, rim);
    g.position.set(f.x, 0, f.z);
    this.add(g, f.at, f.end, (t, k) => { sand.scale.setScalar(0.15 + 0.85 * k); g.rotation.y = t * 0.8; });
  },

  /** Two moons that run ahead of the bursts they cause. Between hits they roll on to the next place. */
  fx_lights(f) {
    const g = new THREE.Group();
    const moons = [0, 180].map(() => {
      const m = new THREE.Group();
      m.add(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xf2f6ff })), new THREE.Mesh(new THREE.SphereGeometry(1.6, 20, 14), additive(0x9fb4ff, 0.45)));
      m.add(flatten(new THREE.Mesh(new THREE.RingGeometry(1.9, 2.2, 32), additive(0xcfe0ff, 0.7)), -1.4));
      g.add(m);
      return m;
    });
    this.add(g, f.at, f.end, (t, _k, now) => {
      const roll = Math.min(1, t / 2);
      let step = 0; // the burst they are heading for, as a fraction
      if (now > f.hits[0]) {
        const i = f.hits.findLastIndex((h) => h <= now);
        const next = f.hits[i + 1] ?? f.hits[i] + 1;
        step = i + Math.min(1, (now - f.hits[i]) / Math.min(1.4, next - f.hits[i]));
      }
      moons.forEach((m, i) => { const [x, z] = bearing(13 * roll, f.line + 45 * f.turn * step + i * 180); m.position.set(x, 1.5, z); });
    });
  },
});
