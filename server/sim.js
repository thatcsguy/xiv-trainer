// The fight engine. It knows nothing about any particular encounter: a fight is a list of timed
// entries (see docs/authoring.md) and a strat is a list of timed positions. Both are plain data by
// the time they reach this file.
import { inShape, lineShape, tileCentre, dist, facing, pastEdge, keepInside, alongLine } from '../shared/geometry.js';
import { SLOTS, ABILITIES, STATUSES, runSpeed } from '../shared/party.js';
import { botTarget, botAbilities, stepsFor, decideSplit } from './bots.js';

const VULN_MULT = 3;
const REGEN_PER_SEC = 12;
const REGEN_DELAY = 1;
const KO_GRACE = 2;
const DOT_TICK = 3;
const LETHAL = 999;
const TETHER_REACH = 1; // how close to a tether's line you must be to take it
const TETHER_HOLD = 0.5; // seconds before it can change hands again

export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    flip: () => next() < 0.5,
    shuffle: (arr) => {
      const out = [...arr];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
  return rng;
}

export class Sim {
  constructor({ fight, strat, seed = Date.now() }) {
    this.fight = fight;
    this.strat = strat;
    this.seed = seed;
    this.events = [];
    this.fxId = 0;
    this.players = SLOTS.map((slot) => ({
      slot: slot.id, role: slot.role, group: slot.group, label: slot.label, kit: slot.kit,
      human: false, name: null, x: 0, z: 0, y: 0, f: Math.PI, epoch: 0,
    }));
    this.reset();
  }

  /** Switch encounter. Everyone keeps their slot. */
  load(fight, strat) {
    this.fight = fight;
    this.strat = strat;
    this.reset();
  }

  /** The boss, or one of the other enemies by id. */
  enemy(id) {
    if (Array.isArray(id)) return { x: id[0], z: id[1], f: 0 }; // a bare spot on the floor can be a source too
    const e = !id || id === 'boss' ? this.boss : this.adds.get(id);
    if (!e) throw new Error(`No enemy ${id} on the field`);
    return e;
  }

  player(slot) { return this.players.find((p) => p.slot === slot); }

  emit(ev) { this.events.push(ev); }
  drain() { const e = this.events; this.events = []; return e; }

  reset() {
    this.phase = 'idle';
    this.time = 0;
    this.fx = new Map();
    this.koLog = [];
    this.pending = [];
    this.places = {};
    this.splits = [];
    this.vars = null;
    this.grid = this.fight.arena.grid;
    this.boss = { x: 0, z: 0, f: 0, anim: 'idle', animAt: 0, wings: false, cast: null, faceAggro: true, targetable: true, hidden: false, ...this.fight.bossStart };
    this.adds = new Map();
    this.tethers = [];
    this.zones = [];
    this.marks = {};
    this.stopAt = Infinity;
    this.aggro = 'T1';
    for (const p of this.players) {
      Object.assign(p, { hp: 100, ko: false, statuses: [], lastHit: -99, graceUntil: -99, rescuedUntil: -99, cds: {}, used: new Set(), react: 0.3 });
      const spot = this.strat.lineup[p.slot];
      this.place(p, spot[0], spot[1]);
      p.f = Math.atan2(-p.x, -p.z);
    }
    this.emit({ e: 'reset' });
  }

  /**
   * Begin a pull. `solo` stops at the end of the chosen mechanic, if the fight says where that is.
   * `again` repeats the last pull's pattern.
   */
  start(checkpointId, { solo = false, again = false } = {}) {
    this.reset();
    const cp = this.fight.checkpoints.find((c) => c.id === checkpointId) || this.fight.checkpoints[0];
    if (!again || this.pulled === undefined) {
      this.pulled = this.seed;
      this.seed = (Math.imul(this.seed, 1103515245) + 12345) >>> 0;
    }
    const rng = makeRng(this.pulled);
    this.checkpoint = cp.id;
    if (solo && cp.end) this.stopAt = cp.end;
    this.vars = this.fight.roll(rng);
    this.steps = stepsFor(this.strat, this.vars);
    this.splits = [...(this.strat.splits || [])];
    this.timeline = this.fight.timeline(this.vars).sort((a, b) => a.t - b.t);
    this.addHints();
    this.cursor = this.timeline.findIndex((e) => e.t >= cp.t);
    this.time = cp.t;
    for (const entry of (typeof cp.setup === 'function' ? cp.setup(this.vars) : cp.setup) || []) this.run(entry);
    for (const p of this.players) p.react = 0.2 + rng.next() * 0.35;
    this.phase = 'running';
    this.emit({ e: 'start', from: cp.t, checkpoint: cp.id });
  }

  /** Untelegraphed hits still produce a hint so the client can optionally draw them. */
  addHints() {
    const hints = [];
    for (const e of this.timeline) {
      if (e.do !== 'hit' || !e.shape || e.select) continue;
      const warn = e.warn ?? 2.5;
      hints.push({ t: e.t - warn, do: 'fx', fx: 'tele', dur: warn, shape: e.shape, hidden: !e.telegraph });
    }
    this.timeline = [...this.timeline, ...hints].sort((a, b) => a.t - b.t);
  }

  tick(dt) {
    this.time += dt;
    if (this.phase === 'running' && this.time >= this.stopAt) this.finish();
    if (this.phase !== 'running') {
      for (const p of this.players) p.statuses = p.statuses.filter((s) => s.end > this.time);
      this.moveBots(dt);
      return;
    }
    while (this.cursor < this.timeline.length && this.timeline[this.cursor].t <= this.time) {
      this.run(this.timeline[this.cursor++]);
      if (this.phase !== 'running') return;
    }
    this.resolvePending();
    while (this.splits.length && this.splits[0].at <= this.time) decideSplit(this, this.splits.shift());
    this.moveBots(dt);
    this.moveEnemies();
    this.passTethers();
    this.expireStatuses();
    this.tickDots(dt);
    this.tickZones();
    for (const [id, f] of this.fx) if (f.end <= this.time) this.fx.delete(id);
    for (const e of [this.boss, ...this.adds.values()]) if (e.cast && this.time > e.cast.at + e.cast.dur) e.cast = null;
    if (this.boss.faceAggro) {
      const t = this.player(this.aggro);
      if (dist(t.x, t.z, this.boss.x, this.boss.z) > 1) {
        const want = Math.atan2(t.x - this.boss.x, t.z - this.boss.z);
        let d = want - this.boss.f;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.boss.f += Math.max(-6 * dt, Math.min(6 * dt, d));
      }
    }
    for (const p of this.players) {
      if (this.time - p.lastHit > REGEN_DELAY && p.hp < 100) p.hp = Math.min(100, p.hp + REGEN_PER_SEC * dt);
    }
  }

  // ---- timeline entries -------------------------------------------------------------------

  run(e) {
    switch (e.do) {
      case 'cast':
        this.enemy(e.who).cast = { name: e.name, at: this.time, dur: e.dur };
        break;
      case 'boss':
        for (const k of ['x', 'z', 'f', 'wings', 'faceAggro', 'targetable', 'hidden']) if (e[k] !== undefined) this.boss[k] = e[k];
        if (e.anim) { this.boss.anim = e.anim; this.boss.animAt = this.time; }
        if (e.blink) this.emit({ e: 'blink', x: this.boss.x, z: this.boss.z });
        break;
      case 'enemy': this.putEnemy(e); break;
      case 'leave': for (const id of e.ids) this.adds.delete(id); break;
      case 'tether': this.tethers.push({ id: e.id, from: e.from, to: e.to, since: this.time }); break;
      case 'grid': this.grid = e.n; break;
      case 'fx': this.addFx(e); break;
      case 'status':
        for (const p of this.select(e.select)) this.applyStatus(p, e.id, e.dur, { ...e.data });
        break;
      case 'expire':
        for (const p of this.players) for (const s of p.statuses) if (s.id === e.id) s.end = this.time;
        this.expireStatuses();
        break;
      case 'hit': this.resolveHit(e); break;
      case 'zone': this.zones.push({ ...e, next: this.time + (e.delay ?? 0), end: this.time + e.dur }); break;
      case 'mark': for (const p of this.players) this.marks[p.slot] = [p.x, p.z]; break;
      case 'rewind': this.rewind(); break;
      case 'call': e.fn(this); break; // for the rare thing data cannot say
      case 'end': this.finish(); break;
      default: throw new Error(`Unknown timeline entry ${e.do}`);
    }
  }

  /** Bring in another enemy, or change one that is already here. `glide` slides it to its new spot over that many seconds. */
  putEnemy({ id, glide, anim, blink, model, name, ...to }) {
    let a = this.adds.get(id);
    if (!a) {
      a = { id, model, name, x: 0, z: 0, f: 0, anim: 'idle', animAt: this.time, cast: null, ...to };
      this.adds.set(id, a);
    } else if (glide) {
      a.glide = { from: [a.x, a.z], to: [to.x ?? a.x, to.z ?? a.z], at: this.time, dur: glide };
      if (to.f !== undefined) a.f = to.f;
    } else Object.assign(a, to);
    if (anim) { a.anim = anim; a.animAt = this.time; }
    if (blink) this.emit({ e: 'blink', x: a.x, z: a.z, small: true });
  }

  /** Ground that keeps hurting whoever stands in it, once a second. */
  tickZones() {
    for (const z of this.zones) {
      if (this.time < z.next) continue;
      z.next += 1;
      for (const p of this.players) if (inShape(z.shape, p.x, p.z)) this.damage(p, { name: z.name, dmg: z.dmg ?? 45, kind: z.kind ?? 'magic', avoidable: true });
    }
    this.zones = this.zones.filter((z) => z.end > this.time);
  }

  /** Everyone goes back to where they stood at the last `mark`. Facing is kept, as in the game. */
  rewind() {
    for (const p of this.players) {
      const to = this.marks[p.slot];
      if (!to) continue;
      this.place(p, ...to);
      this.emit({ e: 'blink', x: to[0], z: to[1], small: true });
    }
  }

  /** Push people `d` yalms: away from `from`, or all the same way along `dir`. A negative `d` draws in and stops at the source. */
  knock(p, { from, dir, d }) {
    if (p.statuses.some((s) => STATUSES[s.id].steady)) return;
    const src = from && this.enemy(from);
    const a = src ? facing(src.x, src.z, p.x, p.z) : dir;
    const go = src && d < 0 ? -Math.min(-d, dist(src.x, src.z, p.x, p.z)) : d;
    const [x, z] = [p.x + Math.sin(a) * go, p.z + Math.cos(a) * go];
    if (pastEdge(this.fight.arena, x, z) > 0) this.overTheEdge(p);
    this.place(p, x, z);
  }

  moveEnemies() {
    for (const a of this.adds.values()) {
      if (!a.glide) continue;
      const k = Math.min(1, (this.time - a.glide.at) / a.glide.dur);
      a.x = a.glide.from[0] + (a.glide.to[0] - a.glide.from[0]) * k;
      a.z = a.glide.from[1] + (a.glide.to[1] - a.glide.from[1]) * k;
      if (k >= 1) delete a.glide;
    }
  }

  /** A tether jumps to whoever stands in its way. Someone already holding one cannot pick up a second. */
  passTethers() {
    for (const t of this.tethers) {
      if (this.time - t.since < TETHER_HOLD) continue;
      const src = this.enemy(t.from);
      const holder = this.player(t.to);
      let best = null;
      for (const p of this.players) {
        if (this.tethers.some((o) => o.to === p.slot)) continue;
        const { len, along, off } = alongLine(src.x, src.z, holder.x, holder.z, p.x, p.z);
        if (off <= TETHER_REACH && along > 0 && along < len && (!best || along < best.along)) best = { slot: p.slot, along };
      }
      if (best) { t.to = best.slot; t.since = this.time; }
    }
  }

  addFx({ do: _do, t: _t, ...spec }) {
    const f = { ...spec, id: ++this.fxId, at: this.time, end: this.time + (spec.dur ?? 1) };
    this.fx.set(f.id, f);
    this.emit({ e: 'fx', ...f });
  }

  select(sel) {
    if (Array.isArray(sel)) return sel.map((s) => this.player(s));
    if (sel === 'all') return this.players;
    if (sel === 'sup' || sel === 'dps') return this.players.filter((p) => p.group === sel);
    if (sel === 'aggro') return [this.player(this.aggro)];
    if (sel?.status) return this.players.filter((p) => p.statuses.some((s) => s.id === sel.status));
    if (sel?.tether) return this.tethers.filter((t) => t.id === sel.tether).map((t) => this.player(t.to));
    if (sel?.closest || sel?.farthest) {
      const o = this.enemy(sel.to);
      const sorted = [...this.players].sort((a, b) => dist(a.x, a.z, o.x, o.z) - dist(b.x, b.z, o.x, o.z));
      return sel.closest ? sorted.slice(0, sel.closest) : sorted.slice(-sel.farthest);
    }
    throw new Error(`Unknown selector ${JSON.stringify(sel)}`);
  }

  /**
   * Resolve one attack. Positions are snapshotted here, at the instant the entry fires.
   * With `select`, the shape is copied onto every selected player; without it, it sits where it was authored.
   * With `lock`, it is aimed now but lands that many seconds later on whoever is standing there then.
   */
  resolveHit(e) {
    const targets = e.select ? this.select(e.select) : [null];
    const instances = targets.map((t) => ({ t, shape: this.shapeFor(e, t) }));
    if (e.lock) {
      this.pending.push({ at: this.time + e.lock, e, instances });
      for (const { shape } of instances) this.addFx({ fx: 'tele', dur: e.lock, shape, hidden: !e.telegraph });
      return;
    }
    this.land(e, instances);
  }

  resolvePending() {
    const due = this.pending.filter((p) => p.at <= this.time);
    if (!due.length) return;
    this.pending = this.pending.filter((p) => p.at > this.time);
    for (const { e, instances } of due) this.land(e, instances);
  }

  /** Where this attack lands: its own shape, a copy on the target, or one aimed from an enemy. */
  shapeFor(e, t) {
    const src = e.line || e.cone || e.falloff ? this.enemy(e.from) : null;
    if (e.cone) {
      const f = t ? facing(src.x, src.z, t.x, t.z) : src.f;
      return { k: 'cone', x: src.x, z: src.z, f, ...e.cone };
    }
    if (e.line && t) return lineShape(src.x, src.z, t.x, t.z, e.toTarget ? dist(src.x, src.z, t.x, t.z) + 0.5 : e.length ?? 60, e.line);
    if (e.shape && t) {
      const [x, z] = e.snap ? tileCentre(t.x, t.z, this.fight.arena.half, e.snap) : [t.x, t.z];
      return { ...e.shape, x, z, tiles: e.snap };
    }
    return e.shape ?? null;
  }

  land(e, instances) {
    const spots = this.players.map((p) => ({ p, x: p.x, z: p.z }));
    for (const i of instances) i.victims = i.shape ? spots.filter((s) => inShape(i.shape, s.x, s.z)).map((s) => s.p) : this.players;
    if (e.gaze) for (const i of instances) i.victims = i.victims.filter((p) => this.looksAt(p, this.enemy(e.gaze)));
    for (const [n, { t, shape, victims }] of instances.entries()) {
      if (e.boom !== false) this.emit({ e: 'boom', name: e.name, style: e.style, shape, on: t?.slot });
      if (e.dive && t) this.emit({ e: 'dive', x: t.x, z: t.z, drop: e.dive === 'drop' });
      if (e.beam && t) this.emit({ e: 'beam', slot: t.slot });
      if (e.arrive && t) this.putEnemy({ ...e.arrive[n], x: t.x, z: t.z });
      let base = e.dmg;
      if (e.falloff && t) {
        const src = this.enemy(e.from);
        const { near, far, dmg } = e.falloff;
        const k = Math.min(1, Math.max(0, (dist(src.x, src.z, t.x, t.z) - near) / (far - near)));
        base = dmg + (e.dmg - dmg) * k;
      }
      if (e.charge && t) this.charge(e, t);
      for (const v of victims) {
        const isTarget = v === t;
        let dmg = isTarget || e.others === undefined ? base : e.others;
        if (e.tanks !== undefined && v.role === 'tank') dmg = e.tanks;
        // What you carry can change what the same hit does to you.
        for (const [id, d] of Object.entries(e.versus || {})) if (v.statuses.some((s) => s.id === id)) dmg = d;
        if (e.needs && !v.statuses.some((s) => s.id === e.needs)) dmg = LETHAL;
        if (e.nonTanks !== undefined && v.role !== 'tank') dmg = e.nonTanks;
        if (e.split) dmg = (e.dmg / victims.length) * (v.role === 'tank' ? e.tankShare ?? 1 : 1);
        const inflict = [...(e.inflict || []), ...((!isTarget && e.inflictOthers) || [])];
        this.damage(v, { ...e, dmg, inflict, clipped: !!t && !isTarget && !e.split, short: base > e.dmg });
        if (e.flip) this.flip(v, e.flip);
        if (e.knock) this.knock(v, e.knock);
      }
      if (e.pool && t) this.run({ do: 'zone', name: e.pool.name, dur: e.pool.dur, delay: 2.7, // time to step out of it
        shape: { k: 'circle', x: t.x, z: t.z, r: e.pool.r } });
      if (e.pool && t) this.addFx({ fx: 'pool', x: t.x, z: t.z, r: e.pool.r, dur: e.pool.dur });
      // One explosion however many towers were missed.
      const missed = e.empty && victims.length < (e.empty.min ?? 1);
      if (missed && e.empty.hit.because) this.emit({ e: 'boom', name: e.empty.hit.name, style: 'missed', shape }); // show which one it was
      if (missed && !this.pending.some((x) => x.e.name === e.empty.hit.name)) this.pending.push({ at: this.time + e.empty.after, e: e.empty.hit, instances: [{ t: null, shape: null }] });
    }
  }

  /** A gaze only catches people who have it in front of them. */
  looksAt(p, src) {
    const off = facing(p.x, p.z, src.x, src.z) - p.f;
    return Math.cos(off) > Math.SQRT1_2;
  }

  /** Swap one status for its opposite, keeping the time left. */
  flip(p, [a, b]) {
    const s = p.statuses.find((x) => x.id === a || x.id === b);
    if (!s) return;
    p.statuses = p.statuses.filter((x) => x !== s);
    this.applyStatus(p, s.id === a ? b : a, s.end - this.time);
  }

  /** The attacker runs to its target and stops just short of them. */
  charge(e, t) {
    const src = this.enemy(e.from);
    const d = dist(src.x, src.z, t.x, t.z);
    const k = Math.max(0, d - 1.5) / (d || 1);
    this.putEnemy({ id: e.from, x: src.x + (t.x - src.x) * k, z: src.z + (t.z - src.z) * k, f: facing(src.x, src.z, t.x, t.z), glide: e.charge, anim: 'dash' });
    this.tethers = this.tethers.filter((x) => x.from !== e.from);
  }

  damage(p, e) {
    const invuln = p.statuses.some((s) => s.id === 'invuln') && !e.pierce;
    const has = (id) => p.statuses.some((s) => s.id === id);
    let dmg = e.dmg;
    const weak = e.element && Object.keys(STATUSES).filter((id) => STATUSES[id].weakTo === e.element && has(id));
    const vulns = [...(weak || []).map((id) => [id, true]), ['physvuln', e.kind === 'phys'], ['magvuln', e.kind === 'magic'], ['lightningdown', e.lightning]]
      .filter(([id, applies]) => applies && has(id)).map(([id]) => id);
    dmg *= VULN_MULT ** vulns.length;
    if (invuln) dmg = 0;
    const cond = p.statuses.find((s) => s.id === 'condenser');
    if (cond && e.charges) cond.count += 1;
    if (!invuln) for (const s of e.inflict || []) this.applyStatus(p, s.id, s.dur, { ...s.data });
    if (e.avoidable && !invuln) this.applyStatus(p, 'damagedown', 30);
    if (dmg <= 0) return;
    p.hp = Math.max(0, p.hp - dmg);
    p.lastHit = this.time;
    this.emit({ e: 'dmg', slot: p.slot, name: e.name, amount: Math.round(Math.min(dmg, LETHAL)) });
    if (p.hp <= 0) {
      let why = e.clipped ? `someone else's ${e.name}` : e.name;
      if (e.because) why += `, ${e.because}`;
      else if (vulns.length && e.dmg < 100) why += ` with ${vulns.map((id) => STATUSES[id].name).join(' and ')}`;
      else if (e.split) why += ' without enough people sharing it';
      else if (e.short && !e.clipped) why += ' from a tether that was too short';
      this.ko(p, why);
    }
  }

  /** A KO is recorded and shown, but the player stays in the fight so everyone can see the rest of it. */
  ko(p, why) {
    if (this.time < p.graceUntil) { p.hp = Math.max(p.hp, 1); return; }
    p.graceUntil = this.time + KO_GRACE;
    p.ko = true;
    p.hp = 100;
    const entry = { slot: p.slot, why, time: this.time };
    this.koLog.push(entry);
    this.emit({ e: 'ko', ...entry });
  }

  applyStatus(p, id, dur, data = {}) {
    if (p.ko && STATUSES[id].speed === 0) return; // the KO'd can always keep moving
    p.statuses = p.statuses.filter((s) => s.id !== id);
    p.statuses.push({ id, end: this.time + dur, dur, ...data });
  }

  expireStatuses() {
    const popped = [];
    for (const p of this.players) {
      const gone = p.statuses.filter((s) => s.end <= this.time);
      if (!gone.length) continue;
      p.statuses = p.statuses.filter((s) => s.end > this.time);
      for (const s of gone) popped.push([p, s]);
    }
    // Everything that expires on the same tick resolves together, from one snapshot.
    for (const [p, s] of popped) {
      const entry = this.fight.onExpire?.[s.id]?.(s);
      if (entry) this.resolveHit({ ...entry, select: [p.slot] });
    }
  }

  /** Statuses with `dot` hurt every 3 seconds, like the game's damage over time. */
  tickDots(dt) {
    for (const p of this.players) {
      for (const s of p.statuses.filter((x) => x.dot)) {
        s.tick = (s.tick ?? 0) + dt;
        if (s.tick < DOT_TICK) continue;
        s.tick -= DOT_TICK;
        this.damage(p, { name: STATUSES[s.id].name, dmg: s.dot, kind: 'dot' });
      }
    }
  }

  finish() {
    this.phase = 'done';
    this.boss.cast = null;
    this.emit({ e: 'done', kos: this.koLog });
  }

  // ---- movement ---------------------------------------------------------------------------

  /** Server-side reposition. Bumping the epoch tells the owning client to accept it. */
  place(p, x, z) {
    [p.x, p.z] = keepInside(this.fight.arena, x, z, 0.3);
    p.epoch++;
  }

  speedOf(p) { return runSpeed(p.statuses); }

  /** Position report from a human's client. Movement is client-led, like the real game. */
  humanMove(slot, { x, z, y = 0, f, epoch }) {
    const p = this.player(slot);
    if (epoch !== p.epoch || ![x, z, y, f].every(Number.isFinite)) return;
    if (dist(x, z, p.x, p.z) > 4) { p.epoch++; return; } // far beyond any legal step; snap them back
    if (this.speedOf(p) === 0 && dist(x, z, p.x, p.z) > 0.5) { p.epoch++; return; }
    p.f = f;
    p.y = Math.max(0, Math.min(3, y));
    const { arena } = this.fight;
    if (pastEdge(arena, x, z) > 0) {
      this.overTheEdge(p);
      this.place(p, x, z);
      return;
    }
    p.x = x;
    p.z = z;
  }

  overTheEdge(p) {
    if (this.phase === 'running' && !p.ko) this.ko(p, this.fight.arena.wall ? `touching ${this.fight.arena.wall}` : 'falling off the platform');
  }

  moveBots(dt) {
    for (const p of this.players) {
      if (p.human) continue;
      const live = this.phase === 'running';
      const goal = live ? botTarget(this, p) : { pos: this.strat.lineup[p.slot] };
      if (live) botAbilities(this, p, goal);
      const d = dist(goal.pos[0], goal.pos[1], p.x, p.z);
      if (d < 0.05) {
        p.f = Math.atan2(this.boss.x - p.x, this.boss.z - p.z) + (goal.step?.face === 'away' ? Math.PI : 0);
        p.moving = false;
        continue;
      }
      const step = Math.min(d, this.speedOf(p) * dt);
      p.f = Math.atan2(goal.pos[0] - p.x, goal.pos[1] - p.z);
      p.x += ((goal.pos[0] - p.x) / d) * step;
      p.z += ((goal.pos[1] - p.z) / d) * step;
      p.moving = true;
    }
  }

  // ---- abilities --------------------------------------------------------------------------

  /** Returns true if the ability went off. */
  useAbility(slot, id, { f, tx, tz, target } = {}) {
    const p = this.player(slot);
    const ab = ABILITIES[id];
    if (!ab || !p.kit.includes(id)) return false;
    const max = ab.charges || 1;
    const cd = p.cds[id] || (p.cds[id] = { charges: max, next: 0 });
    this.refreshCharges(cd, ab);
    if (cd.charges < 1 || this.speedOf(p) === 0) return false;

    const face = Number.isFinite(f) ? f : p.f;
    const other = this.players.find((q) => q.slot === target && q !== p);
    switch (ab.type) {
      case 'status': this.applyStatus(p, ab.status, ab.dur); break;
      case 'provoke': this.aggro = p.slot; break;
      case 'dash': {
        const [x, z] = [p.x + Math.sin(face) * ab.range, p.z + Math.cos(face) * ab.range];
        // A platform's edge stops a dash. A death wall does not.
        if (this.fight.arena.wall && pastEdge(this.fight.arena, x, z) > 0) this.overTheEdge(p);
        this.place(p, x, z);
        break;
      }
      case 'toBoss': {
        const d = dist(p.x, p.z, this.boss.x, this.boss.z);
        if (d > ab.range + 3 || d < 3) return false;
        const k = 3 / d;
        this.place(p, this.boss.x + (p.x - this.boss.x) * k, this.boss.z + (p.z - this.boss.z) * k);
        break;
      }
      case 'toTarget':
        if (!other || dist(p.x, p.z, other.x, other.z) > ab.range) return false;
        this.place(p, other.x, other.z);
        break;
      case 'rescue': {
        if (!other || dist(p.x, p.z, other.x, other.z) > ab.range) return false;
        if (other.statuses.some((s) => STATUSES[s.id].steady)) return false;
        this.place(other, p.x, p.z);
        other.rescuedUntil = this.time + 1.5;
        break;
      }
      case 'ground': {
        if (![tx, tz].every(Number.isFinite)) return false;
        const d = dist(p.x, p.z, tx, tz);
        const k = d > ab.range ? ab.range / d : 1;
        this.place(p, p.x + (tx - p.x) * k, p.z + (tz - p.z) * k);
        break;
      }
      default: throw new Error(`Unknown ability type ${ab.type}`);
    }
    if (cd.charges === max) cd.next = this.clock() + ab.cd;
    cd.charges--;
    this.emit({ e: 'ability', slot, id, target: other?.slot });
    return true;
  }

  // Cooldowns tick between pulls too; reset() clears them.
  clock() { return this.time; }

  refreshCharges(cd, ab) {
    const max = ab.charges || 1;
    while (cd.charges < max && this.clock() >= cd.next) {
      cd.charges++;
      cd.next += ab.cd;
    }
  }

  snapshot() {
    return {
      time: +this.time.toFixed(3), phase: this.phase, grid: this.grid, aggro: this.aggro,
      boss: this.boss,
      adds: [...this.adds.values()].map(({ glide, ...a }) => a),
      tethers: this.tethers.map(({ id, from, to }) => ({ id, from, to })),
      players: this.players.map((p) => ({
        slot: p.slot, name: p.name, human: p.human, x: +p.x.toFixed(3), z: +p.z.toFixed(3), y: +(p.y || 0).toFixed(2),
        f: +p.f.toFixed(3), epoch: p.epoch, hp: Math.round(p.hp), ko: p.ko,
        // The condenser's hit count is deliberately not sent: counting it is the mechanic.
        statuses: p.statuses.map((s) => ({ id: s.id, left: +(s.end - this.time).toFixed(1) })),
        cds: Object.fromEntries(Object.entries(p.cds).map(([id, cd]) => {
          this.refreshCharges(cd, ABILITIES[id]);
          return [id, { charges: cd.charges, left: Math.max(0, +(cd.next - this.clock()).toFixed(1)) }];
        })),
        spot: p.human && this.phase === 'running' ? botTarget(this, p).pos : null,
      })),
    };
  }
}
