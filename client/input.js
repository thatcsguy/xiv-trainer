// Keyboard, mouse and controller. Everything is an action with rebindable inputs.
// Legacy movement: input is relative to the camera and the character turns to face where it runs.
//
// A binding is a string: "KeyW", "Shift+Digit1", "Mouse4", or for controllers "Pad2", "Pad7+Pad2" (hold RT, press X).

const act = (id, label, group, keys, pad = null, hold = false) => ({ id, label, group, keys, pad, hold });

export const ACTIONS = [
  act('fwd', 'Move forward', 'Movement', ['KeyW', 'ArrowUp'], null, true),
  act('back', 'Move back', 'Movement', ['KeyS', 'ArrowDown'], null, true),
  act('left', 'Move left', 'Movement', ['KeyA', null], null, true),
  act('right', 'Move right', 'Movement', ['KeyD', null], null, true),
  act('jump', 'Jump', 'Movement', ['Space', null], 'Pad0'),
  act('turnL', 'Turn camera left', 'Camera', ['ArrowLeft', null], null, true),
  act('turnR', 'Turn camera right', 'Camera', ['ArrowRight', null], null, true),
  act('zoomIn', 'Zoom in', 'Camera', ['PageUp', null], 'Pad12', true),
  act('zoomOut', 'Zoom out', 'Camera', ['PageDown', null], 'Pad13', true),
  ...[0, 1, 2, 3, 4].map((i) => act(`slot${i}`, `Action bar slot ${i + 1}`, 'Action bar', [`Digit${i + 1}`, null], ['Pad2', 'Pad1', 'Pad3', 'Pad5', 'Pad7'][i])),
  act('target', 'Next party member', 'Targeting', ['Tab', null], 'Pad4'),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => act(`party${i}`, `Target party list ${i}${i === 1 ? ' (you)' : ''}`, 'Targeting', [`F${i}`, null])),
  act('pull', 'Pull', 'Trainer', ['Enter', null], 'Pad9'),
  act('explain', 'Explain this mechanic', 'Trainer', ['KeyK', null], 'Pad10'),
  act('duty', 'Open the duty list', 'Trainer', ['KeyU', null], 'Pad11'),
  act('reset', 'Reset', 'Trainer', ['Backspace', null], 'Pad8'),
  act('hints', 'Show hidden hitboxes', 'Trainer', ['KeyH', null]),
  act('spot', 'Show my strat spot', 'Trainer', ['KeyG', null]),
  act('layout', 'Edit screen layout', 'Trainer', ['KeyL', null]),
];
const byId = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));
/** slot: 0 or 1 for the two keyboard/mouse bindings, 'pad' for the controller. */
const read = (b, slot) => (slot === 'pad' ? b.pad : b.keys[slot]);

const PAD_NAMES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'Home'],
  ps: ['\u2715', '\u25CB', '\u25A1', '\u25B3', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'PS'],
};
const KEY_NAMES = {
  Space: 'Space', Escape: 'Esc', Backspace: 'Bksp', ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
  Backquote: '`', PageUp: 'PgUp', PageDown: 'PgDn', Delete: 'Del', Insert: 'Ins', CapsLock: 'Caps', IntlBackslash: '\\',
  Mouse3: 'Mid', Mouse4: 'M4', Mouse5: 'M5', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt',
};
const MODS = ['Shift', 'Ctrl', 'Alt'];
const isModCode = (c) => /^(Shift|Control|Alt|Meta)/.test(c);
const TRIGGERS = [6, 7];
const DEADZONE = 0.18;

export class Input {
  constructor(canvas, saved, onAction) {
    this.canvas = canvas;
    this.onAction = onAction;
    this.held = new Set();
    this.look = { yaw: 0, pitch: 0, zoom: 0 };
    this.pointer = { x: 0, y: 0 };
    this.buttons = 0;
    this.usingPad = false;
    this.padStyle = 'xbox';
    this.padDown = [];
    this.triggerUsed = new Set();
    this.capture = null;
    this.binds = {};
    for (const a of ACTIONS) {
      const s = saved?.[a.id];
      this.binds[a.id] = { keys: [0, 1].map((i) => (s?.keys?.[i] === undefined ? a.keys[i] : s.keys[i])), pad: s?.pad === undefined ? a.pad : s.pad };
    }

    const typing = (e) => e.target.closest?.('input, select, dialog');
    addEventListener('keydown', (e) => {
      if (this.capture) {
        e.preventDefault(); e.stopPropagation();
        if (e.code === 'Escape') this.finishCapture(null);
        else if (this.capture.slot !== 'pad' && !isModCode(e.code)) this.finishCapture(this.withMods(e, e.code));
        return;
      }
      if (typing(e)) return;
      if (e.target.closest?.('button') && ['Enter', 'Space', 'Tab'].includes(e.code)) return;
      this.press(e, e.code, e.repeat);
    }, true);
    addEventListener('keyup', (e) => {
      // A modifier on its own can be bound too, decided on release so Shift+1 still works.
      if (this.capture && this.capture.slot !== 'pad' && isModCode(e.code) && e.code !== 'MetaLeft') { this.finishCapture(e.code); return; }
      this.held.delete(e.code);
    }, true);
    addEventListener('blur', () => { this.held.clear(); this.setButtons(0); });

    // Left and right belong to the camera; the rest can be bound.
    addEventListener('mousedown', (e) => {
      if (e.button !== 1 && e.button < 3) return;
      const token = `Mouse${e.button === 1 ? 3 : e.button + 1}`;
      e.preventDefault();
      if (this.capture) { if (this.capture.slot !== 'pad') this.finishCapture(this.withMods(e, token)); return; }
      if (!typing(e)) this.press(e, token, false);
    });
    addEventListener('mouseup', (e) => {
      if (e.button !== 1 && e.button < 3) return;
      e.preventDefault(); // stops the browser going back or forward
      this.held.delete(`Mouse${e.button === 1 ? 3 : e.button + 1}`);
    });

    canvas.addEventListener('pointerdown', (e) => {
      canvas.focus();
      canvas.setPointerCapture(e.pointerId);
      this.setButtons(e.buttons, e.pointerType === 'mouse');
      this.setPad(false);
    });
    canvas.addEventListener('pointermove', (e) => {
      this.pointer = { x: e.clientX, y: e.clientY };
      if (e.buttons !== this.buttons) this.setButtons(e.buttons);
      if (e.buttons & 3) {
        this.look.yaw -= e.movementX * 0.005;
        this.look.pitch += e.movementY * 0.004;
      }
    });
    const up = (e) => this.setButtons(e.buttons);
    // A quick click can be over before the browser grants the lock.
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement && !(this.buttons & 3)) document.exitPointerLock(); });
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.look.zoom += Math.sign(e.deltaY); }, { passive: false });
  }

  /** While left or right is held the cursor is hidden and stays put, so it comes back where it was. */
  setButtons(buttons, lock = false) {
    this.buttons = buttons;
    const turning = !!(buttons & 3);
    this.canvas.classList.toggle('turning', turning);
    if (turning && lock) this.canvas.requestPointerLock?.()?.catch?.(() => { /* refused: the cursor is still hidden */ });
    else if (!turning && document.pointerLockElement) document.exitPointerLock();
  }

  withMods(e, code) {
    if (this.capture && byId[this.capture.id].hold) return code; // held keys ignore modifiers
    return [e.shiftKey && 'Shift', e.ctrlKey && 'Ctrl', e.altKey && 'Alt', code].filter(Boolean).join('+');
  }

  press(e, code, repeat) {
    this.setPad(false);
    this.held.add(code);
    const full = this.withMods(e, code);
    let used = false;
    for (const a of ACTIONS) {
      const keys = this.binds[a.id].keys;
      if (a.hold ? keys.includes(code) : keys.includes(full)) {
        used = true;
        if (!a.hold && !repeat) this.onAction(a.id);
      }
    }
    if (used) e.preventDefault();
  }

  // ---- binding ----------------------------------------------------------------------------

  /** Listen for the next input and bind it. done(cleared) gets the label of anything it was taken from. */
  startCapture(id, slot, done) {
    this.capture = { id, slot, done };
    this.held.clear();
  }

  finishCapture(token) {
    const { id, slot, done } = this.capture;
    this.capture = null;
    done(token ? this.bind(id, slot, token) : null);
  }

  bind(id, slot, token) {
    let taken = null;
    if (token) {
      for (const a of ACTIONS) {
        const b = this.binds[a.id];
        for (const s of slot === 'pad' ? ['pad'] : [0, 1]) {
          if (read(b, s) !== token || (a.id === id && s === slot)) continue;
          if (s === 'pad') b.pad = null; else b.keys[s] = null;
          if (a.id !== id) taken = a.label;
        }
      }
    }
    if (slot === 'pad') this.binds[id].pad = token; else this.binds[id].keys[slot] = token;
    return taken;
  }

  resetBinds() { for (const a of ACTIONS) this.binds[a.id] = { keys: [...a.keys], pad: a.pad }; }

  name(token) {
    if (!token) return '';
    return token.split('+').map((p) => {
      if (/^Pad\d+$/.test(p)) return PAD_NAMES[this.padStyle][p.slice(3)] ?? p;
      if (MODS.includes(p)) return p;
      return KEY_NAMES[p] ?? p.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
    }).join('+');
  }

  /** Short label for an action bar slot. */
  hint(id) {
    const b = this.binds[id];
    return this.name(this.usingPad ? b.pad : b.keys[0] || b.keys[1]).replace('Shift+', '\u21E7').replace('Ctrl+', '^').replace('Alt+', '\u2325');
  }

  // ---- per frame --------------------------------------------------------------------------

  setPad(on) {
    if (this.usingPad === on) return;
    this.usingPad = on;
    this.onAction('inputmode');
  }

  holding(id) {
    const b = this.binds[id];
    if (b.keys.some((k) => k && this.held.has(k))) return 1;
    return b.pad && this.padHeld(b.pad) ? 1 : 0;
  }

  padHeld(token) { return token.split('+').every((p) => this.padDown[p.slice(3)]); }

  /** Returns { fwd, right } with length at most 1. */
  move() {
    let fwd = this.holding('fwd') - this.holding('back');
    let right = this.holding('right') - this.holding('left');
    if ((this.buttons & 3) === 3) fwd = 1;
    if (this.stick) { fwd += this.stick.fwd; right += this.stick.right; }
    const len = Math.hypot(fwd, right);
    return len > 1 ? { fwd: fwd / len, right: right / len } : { fwd, right };
  }

  poll(dt) {
    this.pollPad(dt);
    this.look.yaw += (this.holding('turnL') - this.holding('turnR')) * dt * 2.4;
    this.look.zoom += (this.holding('zoomOut') - this.holding('zoomIn')) * dt * 8;
  }

  pollPad(dt) {
    this.stick = null;
    const gp = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected);
    if (!gp) { this.padDown = []; return; }
    this.padStyle = /054c|dualsense|dualshock|playstation|wireless controller/i.test(gp.id || '') && !/xbox/i.test(gp.id) ? 'ps' : 'xbox';
    const stick = (x, y) => {
      const m = Math.hypot(x, y);
      if (m < DEADZONE) return [0, 0];
      const s = Math.min(1, (m - DEADZONE) / (0.85 - DEADZONE)) / m;
      return [x * s, y * s];
    };
    const [lx, ly] = stick(gp.axes[0] || 0, gp.axes[1] || 0);
    const [rx, ry] = stick(gp.axes[2] || 0, gp.axes[3] || 0);
    this.stick = { fwd: -ly, right: lx };
    this.look.yaw -= rx * dt * 3.2;
    this.look.pitch += ry * dt * 2.0;
    const was = this.padDown;
    const down = gp.buttons.map((b) => b.pressed);
    this.padDown = down;
    if (lx || ly || rx || ry || down.some(Boolean)) this.setPad(true);
    down.forEach((d, i) => {
      if (d && !was[i]) this.padPress(i, down);
      if (!d && was[i]) this.padRelease(i);
    });
  }

  padPress(i, down) {
    const mods = TRIGGERS.filter((t) => t !== i && down[t]);
    mods.forEach((t) => this.triggerUsed.add(t));
    const token = [...mods, i].map((b) => `Pad${b}`).join('+');
    if (TRIGGERS.includes(i)) {
      this.triggerUsed.delete(i);
      if (this.capture || this.isModifier(i)) return; // wait: it may be half of a combination
    }
    if (this.capture) { if (this.capture.slot === 'pad') this.finishCapture(token); return; }
    if (!this.firePad(token) && mods.length) this.firePad(`Pad${i}`);
  }

  padRelease(i) {
    if (!TRIGGERS.includes(i) || this.triggerUsed.delete(i)) return;
    if (this.capture) { if (this.capture.slot === 'pad') this.finishCapture(`Pad${i}`); return; }
    if (this.isModifier(i)) this.firePad(`Pad${i}`);
  }

  isModifier(i) { return Object.values(this.binds).some((b) => b.pad?.startsWith(`Pad${i}+`) || b.pad?.includes(`+Pad${i}+`)); }

  firePad(token) {
    const a = ACTIONS.find((x) => this.binds[x.id].pad === token);
    if (a && !a.hold) this.onAction(a.id);
    return !!a;
  }

  takeLook() {
    const l = this.look;
    this.look = { yaw: 0, pitch: 0, zoom: 0 };
    return l;
  }
}
