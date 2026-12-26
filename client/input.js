// Keyboard, mouse and controller, reduced to: a move vector, camera deltas, and named actions.
// Legacy movement: the stick or WASD is relative to the camera and the character turns to face it.

export const KEY_HELP = [
  ['Move', 'W A S D', 'Left stick'],
  ['Turn camera', 'Drag with either mouse button', 'Right stick'],
  ['Run forward', 'Hold both mouse buttons', ''],
  ['Zoom', 'Mouse wheel', 'D-pad up / down'],
  ['Jump', 'Space', 'A / Cross'],
  ['Abilities', '1 to 5', 'X, B, Y, RB, RT'],
  ['Next target', 'Tab, or click the party list', 'LB / L1'],
  ['Pull / reset', 'Enter / Backspace', 'Start / Select'],
];
export const PAD_GLYPHS = ['X', 'B', 'Y', 'RB', 'RT'];
const PAD_ABILITY = [2, 1, 3, 5, 7];
const DEADZONE = 0.18;

export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.onAction = onAction;
    this.look = { yaw: 0, pitch: 0, zoom: 0 };
    this.pointer = { x: 0, y: 0 };
    this.buttons = 0;
    this.usingPad = false;
    this.padDown = [];

    const typing = (e) => e.target.closest?.('input, select, dialog');
    addEventListener('keydown', (e) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const onButton = e.target.closest?.('button');
      if (onButton && ['Enter', 'Space', 'Tab'].includes(e.code)) return;
      this.setPad(false);
      this.keys.add(e.code);
      const action = {
        Space: 'jump', Tab: 'target', Enter: 'pull', Backspace: 'reset', KeyH: 'hints', KeyG: 'spot',
        Digit1: 'ability0', Digit2: 'ability1', Digit3: 'ability2', Digit4: 'ability3', Digit5: 'ability4',
      }[e.code];
      if (action) { e.preventDefault(); if (!e.repeat) onAction(action); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.buttons = 0; });

    canvas.addEventListener('pointerdown', (e) => {
      canvas.focus();
      canvas.setPointerCapture(e.pointerId);
      this.buttons = e.buttons;
      this.setPad(false);
    });
    canvas.addEventListener('pointermove', (e) => {
      this.pointer = { x: e.clientX, y: e.clientY };
      this.buttons = e.buttons;
      if (e.buttons & 3) {
        this.look.yaw -= e.movementX * 0.005;
        this.look.pitch += e.movementY * 0.004;
      }
    });
    const up = (e) => { this.buttons = e.buttons; };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.look.zoom += Math.sign(e.deltaY); }, { passive: false });
  }

  setPad(on) {
    if (this.usingPad === on) return;
    this.usingPad = on;
    this.onAction('inputmode');
  }

  /** Returns { fwd, right } with length at most 1. */
  move() {
    const k = (c) => (this.keys.has(c) ? 1 : 0);
    let fwd = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    let right = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    if ((this.buttons & 3) === 3) fwd = 1;
    if (this.pad) { fwd += this.pad.fwd; right += this.pad.right; }
    const len = Math.hypot(fwd, right);
    return len > 1 ? { fwd: fwd / len, right: right / len } : { fwd, right };
  }

  pollPad(dt) {
    this.pad = null;
    const gp = [...(navigator.getGamepads?.() || [])].find((g) => g?.connected);
    if (!gp) return;
    const stick = (x, y) => {
      const m = Math.hypot(x, y);
      if (m < DEADZONE) return [0, 0];
      const s = Math.min(1, (m - DEADZONE) / (0.85 - DEADZONE)) / m;
      return [x * s, y * s];
    };
    const [lx, ly] = stick(gp.axes[0] || 0, gp.axes[1] || 0);
    const [rx, ry] = stick(gp.axes[2] || 0, gp.axes[3] || 0);
    this.pad = { fwd: -ly, right: lx };
    this.look.yaw -= rx * dt * 3.2;
    this.look.pitch += ry * dt * 2.0;
    const down = gp.buttons.map((b) => b.pressed);
    const hit = (i) => down[i] && !this.padDown[i];
    if (lx || ly || rx || ry || down.some(Boolean)) this.setPad(true);
    PAD_ABILITY.forEach((b, i) => { if (hit(b)) this.onAction(`ability${i}`); });
    if (hit(0)) this.onAction('jump');
    if (hit(4)) this.onAction('target');
    if (hit(9)) this.onAction('pull');
    if (hit(8)) this.onAction('reset');
    this.look.zoom += (down[13] ? 1 : 0) * dt * 8 - (down[12] ? 1 : 0) * dt * 8;
    this.padDown = down;
  }

  takeLook() {
    const l = this.look;
    this.look = { yaw: 0, pitch: 0, zoom: 0 };
    return l;
  }
}
