// The boss (Blender model) and the eight party members (built from primitives).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ROLE_COLORS } from '/shared/party.js';

const BOSS_SCALE = 3.5;
export const BOSS_HEIGHT = 7.6;

export class Boss {
  constructor(scene) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.buildRing();
    this.wing = 0;
    this.current = null;
  }

  async load() {
    const gltf = await new GLTFLoader().loadAsync('/assets/boss.glb');
    gltf.scene.scale.setScalar(BOSS_SCALE);
    gltf.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    this.root.add(gltf.scene);
    this.mixer = new THREE.AnimationMixer(gltf.scene);
    this.clips = Object.fromEntries(gltf.animations.map((a) => [a.name, this.mixer.clipAction(a)]));
    this.wings = ['wingmeshL', 'wingmeshR'].map((n) => gltf.scene.getObjectByName(n));
    this.hands = { L: gltf.scene.getObjectByName('handL'), R: gltf.scene.getObjectByName('handR') };
    this.charge = {};
    for (const side of ['L', 'R']) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshBasicMaterial({ color: 0xd79bff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      orb.position.y = 0.1;
      orb.scale.setScalar(0);
      this.hands[side].add(orb);
      this.charge[side] = orb;
    }
  }

  /** Target circle. The gap at the back and the arrow at the front show her facing. */
  buildRing() {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff6a5c, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.85, 5, 72, 1, Math.PI * 0.75, Math.PI * 1.5), mat);
    const tip = new THREE.Mesh(new THREE.CircleGeometry(0.5, 3), mat);
    ring.rotation.x = tip.rotation.x = -Math.PI / 2;
    ring.position.y = tip.position.y = 0.03;
    tip.position.z = 5.35;
    tip.rotation.z = -Math.PI / 2;
    this.root.add(ring, tip);
  }

  play(name) {
    if (!this.clips || this.current === name) return;
    const next = this.clips[name] || this.clips.idle;
    const prev = this.clips[this.current];
    next.reset().play();
    if (prev && prev !== next) prev.crossFadeTo(next, name === 'gleam' ? 0.12 : 0.35, false);
    this.current = name;
  }

  update(state, dt, now) {
    this.root.position.set(state.x, 0, state.z);
    this.root.rotation.y = state.f;
    if (!this.mixer) return;
    this.play(state.anim);
    this.mixer.update(dt);
    this.wing += ((state.wings ? 1 : 0) - this.wing) * Math.min(1, dt * 5);
    for (const w of this.wings) { w.visible = this.wing > 0.02; w.scale.setScalar(Math.max(0.001, this.wing)); }
    const lit = { swipeL: ['L'], swipeR: ['R'], jolt: ['L', 'R'], gleam: ['R'], conjure: ['R'], raidwide: ['L', 'R'], cage: ['L', 'R'], flight: ['L', 'R'] }[state.anim] || [];
    for (const side of ['L', 'R']) {
      const big = state.anim.startsWith('swipe') ? 2.4 : 1;
      const want = lit.includes(side) ? big * (1 + 0.15 * Math.sin(now * 22)) : 0;
      const orb = this.charge[side];
      orb.scale.setScalar(orb.scale.x + (want - orb.scale.x) * Math.min(1, dt * 9));
    }
  }
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

export class Member {
  constructor(scene, slot) {
    this.slot = slot;
    this.root = new THREE.Group();
    this.pos = new THREE.Vector3();
    this.stride = 0;
    this.speed = 0;
    this.buf = [];
    const color = new THREE.Color(ROLE_COLORS[slot.role]);
    this.mats = {
      cloth: new THREE.MeshStandardMaterial({ color, roughness: 0.6, emissive: color, emissiveIntensity: 0.18 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x2b2a3a, roughness: 0.6, metalness: 0.3 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xe0b18f, roughness: 0.7 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xcfd3e6, roughness: 0.3, metalness: 0.8 }),
    };
    this.build();
    scene.add(this.root);
  }

  build() {
    const { cloth, dark, skin, metal } = this.mats;
    const add = (geo, mat, x, y, z, parent = this.body) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    this.body = new THREE.Group();
    this.root.add(this.body);
    add(new THREE.CylinderGeometry(0.27, 0.2, 0.62, 10), cloth, 0, 1.13, 0).scale.z = 0.7;
    add(new THREE.CylinderGeometry(0.21, 0.33, 0.36, 10), cloth, 0, 0.75, 0).scale.z = 0.75;
    add(new THREE.CylinderGeometry(0.215, 0.215, 0.07, 10), dark, 0, 0.88, 0).scale.z = 0.75;
    add(new THREE.SphereGeometry(0.17, 14, 12), skin, 0, 1.63, 0);
    add(new THREE.SphereGeometry(0.185, 14, 10, 0, 7, 0, 1.75), dark, 0, 1.66, -0.025);
    for (const s of [1, -1]) add(new THREE.SphereGeometry(0.12, 10, 8), metal, 0.29 * s, 1.38, 0);
    const limb = (x, y, len, r, mat, tipMat) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      this.body.add(pivot);
      add(new THREE.CapsuleGeometry(r, len - r * 2, 4, 8), mat, 0, -len / 2, 0, pivot);
      add(box(r * 2.3, r * 2, r * 3), tipMat, 0, -len, r * 0.6, pivot);
      return pivot;
    };
    this.legs = [limb(0.12, 0.72, 0.66, 0.085, dark, dark), limb(-0.12, 0.72, 0.66, 0.085, dark, dark)];
    this.arms = [limb(0.32, 1.36, 0.56, 0.062, cloth, skin), limb(-0.32, 1.36, 0.56, 0.062, cloth, skin)];
    const right = this.arms[1];
    if (this.slot.role === 'tank') {
      const shield = add(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 6), metal, 0.12, -0.45, 0.05, this.arms[0]);
      shield.rotation.z = Math.PI / 2;
      add(box(0.06, 0.05, 0.9), metal, 0, -0.55, 0.5, right);
    } else if (this.slot.role === 'healer') {
      add(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), metal, 0, -0.5, 0.12, right);
      add(new THREE.OctahedronGeometry(0.13), cloth, 0, 0.35, 0.12, right);
    } else if (this.slot.id[0] === 'M') {
      for (const a of this.arms) add(box(0.04, 0.05, 0.62), metal, 0, -0.55, 0.36, a);
    } else {
      const bow = add(new THREE.TorusGeometry(0.42, 0.028, 6, 20, Math.PI), metal, 0, -0.52, 0.02, this.arms[0]);
      bow.rotation.set(0, Math.PI / 2, 0);
    }
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.45, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.02;
    this.root.add(this.shadow);
    // Hit detection uses this single point, so mark it.
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false }));
    this.dot.rotation.x = -Math.PI / 2;
    this.dot.position.y = 0.035;
    this.dot.visible = false;
    this.root.add(this.dot);
  }

  setKo(ko) {
    if (this.ko === ko) return;
    this.ko = ko;
    for (const m of Object.values(this.mats)) { m.transparent = ko; m.opacity = ko ? 0.42 : 1; m.needsUpdate = true; }
  }

  update(x, y, z, f, dt) {
    const moved = Math.hypot(x - this.pos.x, z - this.pos.z);
    this.pos.set(x, y, z);
    this.root.position.set(x, 0, z);
    this.body.position.y = y;
    let d = f - this.body.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.body.rotation.y += d * Math.min(1, dt * 16);
    const speed = dt > 0 ? Math.min(9, moved / dt) : 0;
    this.speed += (speed - this.speed) * Math.min(1, dt * 12);
    this.stride += this.speed * dt * 2.1;
    const swing = Math.sin(this.stride) * Math.min(1, this.speed / 5) * 0.85;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    this.arms[0].rotation.x = -swing * 0.8;
    this.arms[1].rotation.x = swing * 0.8;
    this.body.rotation.x = Math.min(0.14, this.speed * 0.02);
  }
}
