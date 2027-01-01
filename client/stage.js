// Renderer, lights, the platform and the city behind it.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** How each arena is coloured. Round ones use the stone platform, square ones the tiled floor. */
const LOOKS = {
  electrope: { sky: 0x0a0818, haze: 0x0d0a20, tiles: ['#1d1a2c', '#2a2540', '#241f37', '#3a3357', '#6d4fd0', '#1c1536', '#7a5cff'], lip: 0xb06cff },
  cathedral: { sky: 0x070b18, haze: 0x0c1430, stone: [0, 3, 12], gold: ['#8f7434', '#3a2a08'], wall: [0x3f7bff, 0x8fc0ff], pillar: 0x2a3148, glass: [0x3f6bd0, 0x8a4fc0, 0xc08a3a] },
  lamplight: { rim: 0xff9a4a, sky: 0x0d0807, haze: 0x1c100a, tiles: ['#1b1411', '#33271f', '#2b201a', '#4a3728', '#c8792a', '#20140a', '#c26a1e'], lip: 0xff9a3d, pillar: 0x2c2019, glass: [0xd07a2a, 0xa8481a, 0xe0b04a] },
  tide: { rim: 0x4fc8ff, sky: 0x03101a, haze: 0x062234, stone: [-14, 8, 22], gold: ['#3f93a8', '#0a3442'], wall: [0x1fa8d8, 0x9ff0ff], pillar: 0x14384a, glass: [0x2a8fb0, 0x2a5fc0, 0x49c8b0] },
  court: { rim: 0xd8c8ff, sky: 0x0c0b10, haze: 0x1a1820, tiles: ['#17151c', '#3a3844', '#211f29', '#55515f', '#b8a468', '#1a1820', '#a8935a'], lip: 0xe8d08a, pillar: 0x34323c, glass: [0xe8e0c0, 0x6a3fb0, 0xe8e0c0] },
  night: { sky: 0x04040f, haze: 0x0a0a26, stone: [-12, -10, 16], gold: ['#7f8ad8', '#1e2460'], wall: [0x6a5cff, 0xc6ccff], pillar: 0x1b1b40, glass: [0x4f5fd0, 0x8a4fd0, 0xb9c6ff] },
};

/** Electrope floor: n by n tiles, with a faint line through each tile's middle for half-tile reads. */
function floorTexture(n, glow, [base, tileA, tileB, line, stud, cross, seam]) {
  return canvasTexture(2048, (g, s) => {
    g.fillStyle = glow ? '#000' : base;
    g.fillRect(0, 0, s, s);
    const t = s / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const [x, y] = [i * t, j * t];
        if (!glow) {
          g.fillStyle = (i + j) % 2 ? tileA : tileB;
          g.fillRect(x + 6, y + 6, t - 12, t - 12);
          g.strokeStyle = line;
          g.lineWidth = 3;
          g.strokeRect(x + 26, y + 26, t - 52, t - 52);
        } else {
          g.fillStyle = stud;
          for (const [cx, cy] of [[26, 26], [t - 26, 26], [26, t - 26], [t - 26, t - 26]]) {
            g.beginPath(); g.arc(x + cx, y + cy, 7, 0, 7); g.fill();
          }
          g.fillStyle = cross;
          g.fillRect(x + t / 2 - 1.5, y + 30, 3, t - 60);
          g.fillRect(x + 30, y + t / 2 - 1.5, t - 60, 3);
        }
      }
    }
    if (glow) {
      g.strokeStyle = seam;
      g.lineWidth = 7;
      for (let i = 0; i <= n; i++) {
        g.beginPath(); g.moveTo(i * t, 0); g.lineTo(i * t, s); g.moveTo(0, i * t); g.lineTo(s, i * t); g.stroke();
      }
    }
  });
}

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0818);
    this.scene.fog = new THREE.Fog(0x0d0a20, 70, 210);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);

    this.scene.add(new THREE.HemisphereLight(0xc3b4ff, 0x3a2b52, 1.7));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(14, 30, 18);
    const rim = new THREE.DirectionalLight(0xa45cff, 2.0);
    rim.position.set(-16, 14, -26);
    this.rim = rim;
    this.scene.add(key, rim);


    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.5, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.useBloom = true;
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Swap the platform and the scenery. Each is built the first time it is needed. */
  setArena(arena) {
    if (this.look === arena.look) return;
    this.look = arena.look;
    this.arenas ||= {};
    for (const a of Object.values(this.arenas)) a.visible = false;
    let a = this.arenas[arena.look];
    if (!a) {
      a = this.set = this.arenas[arena.look] = new THREE.Group();
      this.scene.add(a);
      const look = LOOKS[arena.look];
      if (arena.shape === 'square') this.buildFloor(look); else this.buildCathedral(arena.half, look);
      if (arena.look === 'electrope') this.buildCity();
      else if (arena.shape === 'square') this.buildColumns(look);
    }
    a.visible = true;
    this.floors = a.floors;
    this.floorMat = a.floorMat;
    this.grid = null;
    this.scene.background.set(LOOKS[arena.look].sky);
    this.scene.fog.color.set(LOOKS[arena.look].haze);
    this.rim.color.set(LOOKS[arena.look].rim ?? 0xa45cff);
  }

  /** King Thordan's round stone platform, with the death wall round its edge. */
  buildCathedral(r, look) {
    const [red, green, blue] = look.stone;
    const outer = r + 5;
    const px = 2048;
    const draw = (glow) => canvasTexture(px, (g, s) => {
      const c = s / 2;
      const u = c / outer; // pixels per yalm
      const ring = (rad, w, style) => { g.strokeStyle = style; g.lineWidth = w * u; g.beginPath(); g.arc(c, c, rad * u, 0, 7); g.stroke(); };
      g.fillStyle = glow ? '#000' : '#23262f';
      g.fillRect(0, 0, s, s);
      if (!glow) {
        let seed = 11;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        // courses of worn stone
        for (let ri = 5; ri < r; ri += 2) {
          const n = Math.round(ri * 1.7);
          const turn = rnd() * 6;
          for (let i = 0; i < n; i++) {
            const a0 = turn + (i / n) * Math.PI * 2;
            const v = 52 + rnd() * 20;
            g.fillStyle = `rgb(${v + red}, ${v + green}, ${v + blue})`;
            g.beginPath();
            g.arc(c, c, (ri + 1.93) * u, a0 + 0.05 / ri, a0 + (Math.PI * 2) / n);
            g.arc(c, c, (ri + 0.05) * u, a0 + (Math.PI * 2) / n, a0 + 0.05 / ri, true);
            g.fill();
          }
        }
        g.fillStyle = '#343845';
        g.beginPath(); g.arc(c, c, 5 * u, 0, 7); g.fill();
      }
      const gold = look.gold[glow ? 1 : 0];
      ring(5, 0.35, gold); ring(12, 0.22, gold); ring(r - 0.6, 0.5, gold);
      g.save();
      g.translate(c, c);
      g.fillStyle = gold;
      for (let i = 0; i < 16; i++) { // ribs, long ones on the eight bearings
        const long = i % 2 === 0;
        g.beginPath();
        g.moveTo(-0.16 * u, 5.2 * u); g.lineTo(0.16 * u, 5.2 * u); g.lineTo(0.07 * u, (long ? 20 : 11.8) * u); g.lineTo(-0.07 * u, (long ? 20 : 11.8) * u);
        g.fill();
        if (long) { g.beginPath(); g.moveTo(0, 0.8 * u); g.lineTo(0.55 * u, 2.6 * u); g.lineTo(0, 4.4 * u); g.lineTo(-0.55 * u, 2.6 * u); g.fill(); }
        g.rotate(Math.PI / 8);
      }
      g.restore();
    });
    const top = new THREE.Mesh(new THREE.CircleGeometry(outer, 96), new THREE.MeshStandardMaterial({ map: draw(false), emissiveMap: draw(true), emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.75, metalness: 0.15 }));
    top.rotation.x = -Math.PI / 2;
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(outer, outer - 6, 6, 64), new THREE.MeshStandardMaterial({ color: 0x1b1e28, roughness: 0.9 }));
    slab.position.y = -3.02;
    // Everything from the line outwards is the wall.
    const wall = new THREE.Mesh(new THREE.RingGeometry(r, outer, 96), new THREE.MeshBasicMaterial({ color: look.wall[0], transparent: true, opacity: 0.16, depthWrite: false }));
    wall.rotation.x = -Math.PI / 2;
    wall.position.y = 0.025;
    const line = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 6, 128), new THREE.MeshBasicMaterial({ color: look.wall[1] }));
    line.rotation.x = Math.PI / 2;
    line.position.y = 0.05;
    const fade = canvasTexture(64, (g, s) => { const k = g.createLinearGradient(0, 0, 0, s); k.addColorStop(0, '#000'); k.addColorStop(1, '#fff'); g.fillStyle = k; g.fillRect(0, 0, s, s); });
    const veil = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 2.4, 96, 1, true), new THREE.MeshBasicMaterial({ color: look.wall[0], transparent: true, opacity: 0.35, alphaMap: fade, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    veil.position.y = 1.2;
    this.set.add(top, slab, wall, line, veil);
    this.buildColumns(look);
  }

  buildColumns(look) {
    // Columns and light a long way off, so the edge of the fight stays uncluttered.
    const stone = new THREE.MeshStandardMaterial({ color: look.pillar, roughness: 0.9 });
    const shaft = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.6, 3.2, 90, 10), stone, 24);
    const arch = new THREE.InstancedMesh(new THREE.TorusGeometry(8.4, 1.1, 8, 20, Math.PI), stone, 24);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      m.compose(new THREE.Vector3(Math.sin(a) * 66, -12, Math.cos(a) * 66), q.setFromAxisAngle(up, a), one);
      shaft.setMatrixAt(i, m);
      const b = a + Math.PI / 24;
      m.compose(new THREE.Vector3(Math.sin(b) * 65.4, 32, Math.cos(b) * 65.4), q.setFromAxisAngle(up, b), one);
      arch.setMatrixAt(i, m);
      if (i % 3) continue;
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(9, 44), new THREE.MeshBasicMaterial({ color: look.glass[(i / 3) % 3], transparent: true, opacity: 0.4, side: THREE.DoubleSide, forceSinglePass: true, fog: false }));
      glass.position.set(Math.sin(b) * 74, 12, Math.cos(b) * 74);
      glass.rotation.y = b;
      this.set.add(glass);
    }
    this.set.add(shaft, arch);
  }

  buildFloor(look) {
    this.floors = this.set.floors = {};
    for (const n of look === LOOKS.electrope ? [4, 5] : [4]) this.floors[n] = { map: floorTexture(n, false, look.tiles), emissiveMap: floorTexture(n, true, look.tiles) };
    this.floorMat = this.set.floorMat = new THREE.MeshStandardMaterial({ ...this.floors[4], emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.55, metalness: 0.35 });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), this.floorMat);
    top.rotation.x = -Math.PI / 2;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(41, 2.5, 41), new THREE.MeshStandardMaterial({ color: 0x17132a, metalness: 0.6, roughness: 0.4 }));
    slab.position.y = -1.27;
    const lip = new THREE.MeshBasicMaterial({ color: look.lip });
    for (const [x, z, w, d] of [[0, -20.2, 40.8, 0.16], [0, 20.2, 40.8, 0.16], [-20.2, 0, 0.16, 40.8], [20.2, 0, 0.16, 40.8]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), lip);
      m.position.set(x, 0.02, z);
      this.set.add(m);
    }
    this.set.add(top, slab);
  }

  /** Waymarks come from the strat: { A: [x, z], 1: [x, z], ... }. Letters are round, numbers square. */
  setWaymarks(marks) {
    this.waymarks?.removeFromParent();
    this.waymarks = new THREE.Group();
    this.scene.add(this.waymarks);
    const colors = { A: '#ff5b5b', B: '#ffd84d', C: '#58b7ff', D: '#c273ff', 1: '#ff5b5b', 2: '#ffd84d', 3: '#58b7ff', 4: '#c273ff' };
    for (const [text, [x, z]] of Object.entries(marks)) {
      const color = colors[text];
      const tex = canvasTexture(128, (g) => {
        g.strokeStyle = color; g.lineWidth = 5; g.globalAlpha = 0.8;
        if (Number(text)) g.strokeRect(12, 12, 104, 104);
        else { g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); }
        g.globalAlpha = 1; g.fillStyle = color; g.font = '700 68px "Segoe UI", sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 69);
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.75, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.015, z);
      this.waymarks.add(m);
    }
  }

  buildCity() {
    // Deterministic scatter so every client sees the same skyline.
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const windows = canvasTexture(256, (g, s) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
      const tint = ['#7a5cff', '#ff5cc8', '#54d2ff', '#ffbe5c'];
      for (let y = 6; y < s; y += 14) for (let x = 5; x < s; x += 12) {
        if (rnd() < 0.34) { g.fillStyle = tint[Math.floor(rnd() * 4)]; g.globalAlpha = 0.25 + rnd() * 0.6; g.fillRect(x, y, 6, 5); }
      }
    });
    const mat = new THREE.MeshStandardMaterial({ color: 0x120e24, roughness: 0.6, emissive: 0xffffff, emissiveMap: windows, emissiveIntensity: 0.8 });
    const N = 150;
    const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, N);
    const m = new THREE.Matrix4();
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 62 + rnd() * 110;
      const h = 30 + rnd() * 75;
      const w = 7 + rnd() * 12;
      m.compose(new THREE.Vector3(Math.sin(a) * r, h / 2 - 46, Math.cos(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(w, h, w));
      towers.setMatrixAt(i, m);
    }
    this.set.add(towers);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(38 + i * 9, 0.22, 6, 96), new THREE.MeshBasicMaterial({ color: [0x7a4dff, 0xff4fc3, 0x3fc4ff][i], transparent: true, opacity: 0.55 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -7 - i * 5;
      this.set.add(ring);
    }
  }

  setGrid(n) {
    if (this.grid === n || !this.floors?.[n]) return;
    this.grid = n;
    Object.assign(this.floorMat, this.floors[n]);
    this.floorMat.needsUpdate = true;
  }

  resize() {
    const { innerWidth: w, innerHeight: h } = window;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Wait for the graphics card to finish everything asked of it so far. */
  settle() {
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  render() {
    if (this.useBloom) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
