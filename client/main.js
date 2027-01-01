import * as THREE from 'three';
import { SLOTS, ABILITIES, STATUSES, RUN_SPEED, runSpeed } from '/shared/party.js';
import { Stage } from '/stage.js';
import { Boss, Knight, Member, loadKnights } from '/actors.js';
import { Fx, condenserCube, tetherLine } from '/fx.js';
import '/fx-vigil.js';
import { guideView } from '/guide.js';
import { Input, ACTIONS } from '/input.js';
import { Layout } from '/layout.js';
import { statusIcon, actionIcon, roleIcon } from '/icons.js';

const $ = (id) => document.getElementById(id);
const label = (slot) => SLOTS.find((s) => s.id === slot)?.label ?? slot;
const clockText = (t) => `${t < 0 ? '-' : ''}${Math.floor(Math.abs(t) / 60)}:${String(Math.floor(Math.abs(t) % 60)).padStart(2, '0')}`;

// ---- settings -------------------------------------------------------------------------------
const settings = { slot: 'R1', name: '', hints: false, spot: false, solo: true, bloom: true, sens: 1, inverty: false, binds: null, layout: null };
try { Object.assign(settings, JSON.parse(localStorage.getItem('xiv-trainer') || '{}')); } catch { /* start from defaults */ }
const save = () => { try { localStorage.setItem('xiv-trainer', JSON.stringify(settings)); } catch { /* private mode */ } };

// ---- world ----------------------------------------------------------------------------------
const stage = new Stage($('view'));
let boss = null; // the current fight's main enemy, picked by setFight
let bossModel = '';
let bossReady = null; // settles once its model has loaded
const foes = new Map(); // every other enemy on the field, by id
const ties = new Map(); // tethers, by id
const members = Object.fromEntries(SLOTS.map((s) => [s.id, new Member(stage.scene, s)]));
let state = null;   // latest snapshot
let stateAt = 0;    // performance.now() when it arrived
let mySlot = null;
let target = null;
let arena = null;
let waymarks = {};
const me = { speed: RUN_SPEED, x: 0, z: 0, y: 0, vy: 0, f: Math.PI, epoch: -1, ox: 0, oz: 0 };
const cam = { yaw: 0, pitch: 0.55, dist: 23, focus: new THREE.Vector3() };

const fightClock = () => (state?.paused ? state.time : state ? state.time + Math.min(0.25, (performance.now() - stateAt) / 1000) : 0);
const fx = new Fx(stage.scene, {
  get boss() { return boss; },
  memberPos: (slot) => members[slot].pos, aggro: () => state?.aggro ?? 'T1', hints: () => settings.hints, me: () => mySlot, round: () => arena.shape === 'circle', foe: (id) => foes.get(id)?.root.position,
});

const cubes = Object.fromEntries(SLOTS.map((s) => {
  const c = condenserCube();
  stage.scene.add(c);
  return [s.id, c];
}));

const marker = new THREE.Group();
{
  const mat = new THREE.MeshBasicMaterial({ color: 0xf2c063, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), mat);
  ring.rotation.x = -Math.PI / 2;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 4), mat);
  arrow.rotation.x = Math.PI;
  arrow.position.y = 3;
  marker.add(ring, arrow);
  marker.position.y = 0.07;
  marker.visible = false;
  stage.scene.add(marker);
}

// ---- interface ------------------------------------------------------------------------------
const plates = {};
const rows = {};
for (const s of SLOTS) {
  const plate = document.createElement('div');
  plate.className = `plate ${s.role}`;
  plate.innerHTML = `<span>${s.label}</span><span class="down" hidden>KO</span><small></small>`;
  $('labels').append(plate);
  plates[s.id] = { el: plate, down: plate.querySelector('.down'), name: plate.querySelector('small') };

  $('slot').add(new Option(`${s.label} (${s.kit.slice(2).map((k) => ABILITIES[k].name).join(', ')})`, s.id));
}

const HP_MAX = { tank: 294816, healer: 183275, dps: 187942 };

/** You first, then tanks, healers and DPS, as the game sorts it. */
const partyOrder = () => [...SLOTS].sort((a, b) => (b.id === mySlot) - (a.id === mySlot));

function buildParty() {
  $('party').replaceChildren(...partyOrder().map((s, i) => {
    const el = document.createElement('div');
    el.className = `member ${s.role}`;
    el.innerHTML = `<span class="num">${i + 1}</span><span class="job">${roleIcon(s)}<span class="enmity" hidden>A</span></span>
      <span><span class="who"><span>${s.label}</span><small></small><span class="kotag" hidden>KO</span></span>
      <span class="bars"><span><span class="bar hp"><i></i></span><span class="val hpval"></span></span><span><span class="bar mp"><i style="width:100%"></i></span><span class="val">10000</span></span></span></span>
      <span class="effects"></span>`;
    el.addEventListener('click', () => setTarget(s.id));
    const q = (c) => el.querySelector(c);
    rows[s.id] = { el, name: q('small'), ko: q('.kotag'), hp: q('.hp i'), hpval: q('.hpval'), enmity: q('.enmity'), effects: q('.effects'), icons: new Map() };
    return el;
  }));
}

/** Keep one icon per effect and only touch its timer, so nothing flickers and hovering works. */
function drawEffects(box, icons, statuses) {
  for (const [id, it] of icons) if (!statuses.some((s) => s.id === id)) { it.el.remove(); icons.delete(id); }
  for (const s of statuses) {
    let it = icons.get(s.id);
    if (!it) {
      const el = document.createElement('span');
      el.className = 'effect';
      el.dataset.status = s.id;
      el.innerHTML = `${statusIcon(s.id, STATUSES[s.id].good)}<b></b>`;
      box.append(el);
      it = { el, time: el.querySelector('b') };
      icons.set(s.id, it);
    }
    setText(it.time, String(Math.max(0, Math.ceil(s.left))));
  }
}

const tip = document.createElement('div');
tip.id = 'tip';
tip.hidden = true;
document.body.append(tip);
addEventListener('pointermove', (e) => {
  const hit = e.target.closest?.('[data-status], [data-action]');
  const def = hit && (hit.dataset.status ? STATUSES[hit.dataset.status] : ABILITIES[hit.dataset.action]);
  tip.hidden = !def || layout.editing;
  if (tip.hidden) return;
  if (tip.dataset.for !== def.name) { tip.dataset.for = def.name; tip.innerHTML = `<b>${def.name}</b>${def.desc}`; }
  tip.style.left = `${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${e.clientY + 18 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 10 : e.clientY + 18}px`;
});

function setTarget(slot) {
  target = slot === mySlot ? null : slot;
  for (const s of SLOTS) {
    rows[s.id].el.classList.toggle('targeted', s.id === target);
    plates[s.id].el.classList.toggle('targeted', s.id === target);
  }
}

function setText(el, text) { if (el.textContent !== text) el.textContent = text; }

let hotbar = [];
function buildHotbar() {
  const kit = SLOTS.find((s) => s.id === mySlot)?.kit ?? [];
  $('hotbar').replaceChildren(...kit.map((id, i) => {
    const b = document.createElement('button');
    b.className = 'slot';
    b.dataset.action = id;
    b.setAttribute('aria-label', ABILITIES[id].name);
    b.innerHTML = `<span class="key">${input.hint(`slot${i}`)}</span>${actionIcon(id)}<span class="ch"></span><span class="cd" hidden></span>`;
    b.addEventListener('click', () => { useAbility(i); $('view').focus(); });
    return b;
  }));
  hotbar = kit.map((id, i) => {
    const el = $('hotbar').children[i];
    return { id, cd: el.querySelector('.cd'), ch: el.querySelector('.ch') };
  });
}

function addLog(time, text, cls = '') {
  const d = document.createElement('div');
  d.className = cls;
  const t = document.createElement('time');
  t.textContent = clockText(time);
  d.append(t, text);
  $('log').prepend(d);
  while ($('log').children.length > 14) $('log').lastChild.remove();
}

let bannerTimer;
function banner(text) {
  $('banner').textContent = text;
  $('banner').classList.add('on');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => $('banner').classList.remove('on'), 2600);
}

function showResult(kos) {
  $('resulthead').textContent = kos.length ? `Over: ${kos.length} KO${kos.length > 1 ? 's' : ''}` : 'Clean run, no KOs';
  $('resultlist').replaceChildren(...kos.map((k) => {
    const li = document.createElement('li');
    li.textContent = `${clockText(k.time)}  ${label(k.slot)}: ${k.why}`;
    return li;
  }));
  if (!$('settings').open && !$('result').open) $('result').showModal();
}

// ---- network --------------------------------------------------------------------------------
let ws;
const send = (msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };

const onEvent = {
  fx: (e) => fx.start(e),
  boom: (e) => fx.boom(e, state.time),
  dive: (e) => fx.dive(e, state.time),
  beam: (e) => fx.beam(e.slot, state.time),
  blink: (e) => fx.blink(e, state.time),
  dmg: (e) => { if (e.slot === mySlot) addLog(state.time, `You were hit by ${e.name}`); },
  ko: (e) => {
    addLog(e.time, `${label(e.slot)} KO: ${e.why}`, 'ko');
    banner(`${label(e.slot)} was KO'd: ${e.why}`);
  },
  ability: (e) => addLog(state.time, `${label(e.slot)}: ${ABILITIES[e.id].name}${e.target ? ` on ${label(e.target)}` : ''}`),
  reset: () => { fx.clear(); $('log').replaceChildren(); $('banner').classList.remove('on'); },
  start: () => { if ($('result').open) $('result').close(); },
  done: (e) => { fx.clear(); showResult(e.kos); },
};

function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => { $('offline').hidden = true; send({ t: 'join', slot: settings.slot, name: settings.name }); };
  ws.onclose = () => { $('offline').hidden = false; setTimeout(connect, 1000); };
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.t === 'guide') openGuide(m);
    else if (m.t === 's') {
      if (rehearsal) { rehearsal.live = m; rehearsal.fx.push(...m.ev.filter((e) => e.e === 'fx')); return; }
      show(m);
    } else if (m.t === 'welcome') {
      setFight(m);
      guides = m.guides;
      $('explain').disabled = $('why').disabled = !guides.length;
      $('stratnotes').textContent = `Bots play "${m.strat.name}": ${m.strat.notes}`;
      waymarks = m.strat.waymarks;
      stage.setWaymarks(m.strat.waymarks);
      const was = $('checkpoint').value;
      $('checkpoint').replaceChildren(...m.fight.checkpoints.map((c) => new Option(c.name, c.id)));
      if (m.fight.checkpoints.some((c) => c.id === was)) $('checkpoint').value = was;
      if (queued?.fight === m.fight.id) $('checkpoint').value = queued.from;
      showSolo();
      fx.clear();
      fx.warm();
      if (rehearsed.has(m.fight.id)) { rehearsal = null; $('cover').hidden = true; m.fx.forEach((f) => fx.start(f)); startQueued(); } else rehearse(m);
    } else if (m.t === 'joined') {
      mySlot = m.slot;
      buildParty();
      setTarget(null);
      buildHotbar();
      for (const s of SLOTS) {
        members[s.id].dot.visible = s.id === mySlot;
        plates[s.id].el.classList.toggle('me', s.id === mySlot);
      }
    } else if (m.t === 'denied') {
      banner(`${label(m.slot)} is taken. Pick another slot in Settings.`);
      $('slot').value = settings.slot = mySlot ?? settings.slot;
      if (!mySlot) openSettings();
    }
  };
}

/** Draw one snapshot from the server. */
function show(m) {
  state = m;
  stateAt = performance.now();
  for (const e of m.ev) onEvent[e.e]?.(e);
  onSnapshot();
}

const rehearsed = new Set(); // fights this tab has already been through
let rehearsal = null; // while one runs: { live, fx } keeps what the server sends meanwhile
const nextFrame = () => new Promise(requestAnimationFrame);

/**
 * Play the first appearance of everything in a fight behind the loading cover. Graphics drivers finish their work on
 * a shader, texture or panel when it is first really drawn, so this draws the real things, in view.
 */
async function rehearse({ fight, preview, fx: running }) {
  const run = rehearsal = { live: null, fx: [...running] };
  $('cover').textContent = `Loading ${fight.name}`;
  $('cover').hidden = false;
  await Promise.all([bossReady, loadKnights().catch(modelFailed)]);
  try {
    for (const shot of preview) {
      // Tells grow and fade in, so show them as if they had been out for a moment.
      const ev = shot.ev.map((e) => (e.e === 'fx' ? { ...e, at: shot.time - 0.6, end: Math.max(e.end, shot.time + 1) } : e));
      if (rehearsal !== run) return;
      show({ ...shot, ev });
      for (let i = 0; i < 3; i++) await nextFrame();
    }
    stage.settle();
    for (let i = 0; i < 6; i++) await nextFrame();
  } catch (e) { console.error(e); }
  if (rehearsal !== run) return;
  rehearsal = null;
  rehearsed.add(fight.id);
  onEvent.reset();
  me.epoch = -1; // take our place from the server again
  if (run.live) show({ ...run.live, ev: [] });
  for (const f of run.fx) if (f.end > fightClock()) fx.start(f);
  $('cover').hidden = true;
  startQueued();
}

function setFight({ fights, fight }) {
  $('bossname').textContent = fight.boss;
  const tiers = [...new Set(fights.map((f) => f.tier))];
  $('fight').replaceChildren(...tiers.map((tier) => {
    const g = document.createElement('optgroup');
    g.label = tier ?? 'From the game';
    g.append(...fights.filter((f) => f.tier === tier).map((f) => new Option(f.name, f.id)));
    return g;
  }));
  duties = fights;
  $('fight').value = fight.id;
  arena = fight.arena;
  stage.setArena(fight.arena);
  if (bossModel === fight.model) return;
  bossModel = fight.model;
  boss?.dispose();
  boss = fight.model === 'wicked-thunder' ? new Boss(stage.scene) : new Knight(stage.scene, fight.model);
  bossReady = boss.load().catch(modelFailed);
}

function modelFailed(e) { console.error(e); banner('An enemy model failed to load'); }

/** Keep one figure per enemy and one line per tether, matching the snapshot. */
function syncField() {
  const now = performance.now();
  for (const [id, f] of foes) if (!state.adds.some((a) => a.id === id && a.model === f.model)) { f.dispose(); foes.delete(id); }
  for (const a of state.adds) {
    let f = foes.get(a.id);
    if (!f) {
      f = Object.assign(new Knight(stage.scene, a.model), { model: a.model });
      f.load().catch(modelFailed);
      foes.set(a.id, f);
    }
    f.buf.push({ at: now, x: a.x, z: a.z, y: 0, f: a.f });
    if (f.buf.length > 12) f.buf.shift();
  }
  for (const [id, t] of ties) if (!state.tethers.some((x) => x.id === id)) { t.dispose(); ties.delete(id); }
  for (const t of state.tethers) if (!ties.has(t.id)) ties.set(t.id, tetherLine(stage.scene));
}

const foeRows = new Map();
/** The enemy list: the only place to see what someone you cannot target is casting. */
function drawEnemyList(clock) {
  const list = state.adds.length || !state.boss.targetable ? [{ id: 'boss', name: $('bossname').textContent, cast: state.boss.cast }, ...state.adds] : [];
  for (const [id, r] of foeRows) if (!list.some((e) => e.id === id)) { r.el.remove(); foeRows.delete(id); }
  for (const e of list) {
    let r = foeRows.get(e.id);
    if (!r) {
      const el = document.createElement('div');
      el.className = 'foe';
      el.innerHTML = '<span></span><div class="casting"><i></i><b></b></div>';
      $('enemies').append(el);
      r = { el, name: el.querySelector('span'), bar: el.querySelector('i'), cast: el.querySelector('b') };
      foeRows.set(e.id, r);
    }
    setText(r.name, e.name);
    r.el.classList.toggle('on', !!e.cast);
    if (!e.cast) continue;
    setText(r.cast, e.cast.name);
    r.bar.style.transform = `scaleX(${Math.min(1, Math.max(0, (clock - e.cast.at) / e.cast.dur))})`;
  }
}

function onSnapshot() {
  syncField();
  const now = performance.now();
  for (const p of state.players) {
    const m = members[p.slot];
    m.buf.push({ at: now, x: p.x, z: p.z, y: p.y, f: p.f });
    if (m.buf.length > 12) m.buf.shift();
    m.setKo(p.ko);

    const row = rows[p.slot];
    row.el.classList.toggle('ko', p.ko);
    row.ko.hidden = !p.ko;
    row.hp.style.width = `${p.hp}%`;
    setText(row.hpval, String(Math.round((HP_MAX[SLOTS.find((s) => s.id === p.slot).role] * p.hp) / 100)));
    setText(row.name, p.human ? p.name || (p.slot === mySlot ? 'You' : 'Player') : '');
    row.enmity.hidden = p.slot !== state.aggro;
    drawEffects(row.effects, row.icons, p.statuses);
    setText(plates[p.slot].name, p.human ? p.name || '' : '');
    plates[p.slot].down.hidden = !p.ko;

    if (p.slot === mySlot) onMySnapshot(p);
  }
  const live = state.phase === 'running';
  $('enemy').hidden = false;
  $('enemy').classList.toggle('gone', !state.boss.targetable);
  $('cast').classList.toggle('on', !!state.boss.cast && state.boss.targetable);
  if (state.boss.cast) setText($('castname'), state.boss.cast.name);
  setText($('clock'), clockText(live || state.phase === 'done' ? Math.max(0, state.time) : 0));
  stage.setGrid(state.grid);
}

const myIcons = new Map();
function onMySnapshot(p) {
  if (p.epoch !== me.epoch) {
    // The server moved us (dash, Rescue, reset). Glide the model there; the hitbox is there already.
    const far = Math.hypot(p.x - me.x, p.z - me.z) > 30 || me.epoch < 0;
    me.ox = far ? 0 : me.x + me.ox - p.x;
    me.oz = far ? 0 : me.z + me.oz - p.z;
    me.x = p.x; me.z = p.z; me.epoch = p.epoch;
  }
  me.speed = runSpeed(p.statuses);
  drawEffects($('mystatus'), myIcons, p.statuses);
  marker.visible = settings.spot && !!p.spot;
  if (p.spot) { marker.position.x = p.spot[0]; marker.position.z = p.spot[1]; }
  for (const h of hotbar) {
    const cd = p.cds[h.id];
    const max = ABILITIES[h.id].charges || 1;
    const out = !!cd && cd.charges < 1;
    h.cd.hidden = !out;
    if (out) setText(h.cd, String(Math.ceil(cd.left)));
    setText(h.ch, max > 1 ? String(cd ? cd.charges : max) : '');
  }
}

// ---- actions --------------------------------------------------------------------------------
const ray = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function aimPoint() {
  if (input.usingPad) return { x: me.x + Math.sin(me.f) * 15, z: me.z + Math.cos(me.f) * 15 };
  ray.setFromCamera(new THREE.Vector2((input.pointer.x / innerWidth) * 2 - 1, 1 - (input.pointer.y / innerHeight) * 2), stage.camera);
  const hit = ray.ray.intersectPlane(ground, new THREE.Vector3());
  return hit ? { x: hit.x, z: hit.z } : null;
}

function useAbility(i) {
  const id = hotbar[i]?.id;
  if (!id) return;
  const ab = ABILITIES[id];
  if ((ab.type === 'rescue' || ab.type === 'toTarget') && !target) { banner('Target a party member first (Tab or click the party list)'); return; }
  const aim = ab.type === 'ground' ? aimPoint() : null;
  send({ t: 'pos', x: me.x, z: me.z, y: me.y, f: me.f, epoch: me.epoch });
  send({ t: 'act', id, f: me.f, target, tx: aim?.x, tz: aim?.z });
}

const pull = (again = false) => { send({ t: 'start', from: $('checkpoint').value, solo: settings.solo, again: again === true }); $('view').focus(); };

// ---- duty list and explanations ---------------------------------------------------------------
let duties = []; // every fight and its mechanics
let guides = []; // mechanics of this fight that can be explained
let queued = null; // picked in the duty list, starts once its fight has loaded
function startQueued() { if (queued && queued.fight === $('fight').value) { queued = null; pull(); } }
function showSolo() {
  const mech = duties.find((f) => f.id === $('fight').value)?.mechanics.find((c) => c.id === $('checkpoint').value);
  $('sololabel').hidden = !mech?.solo;
}
function enter(fight, from) {
  $('duty').close();
  queued = { fight, from };
  if ($('fight').value !== fight) { send({ t: 'fight', id: fight }); return; }
  $('checkpoint').value = from;
  showSolo();
  startQueued();
}
function openDuties() {
  if ($('duty').open) return;
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text ?? '' });
  $('dutylist').replaceChildren(...[...new Set(duties.map((f) => f.tier))].sort((a, b) => !a - !b).flatMap((tier) => [
    el('h3', '', tier ?? 'From the game'),
    ...duties.filter((f) => f.tier === tier).map((f) => {
      const row = el('div', 'duty');
      const buttons = el('div', 'mechs');
      buttons.append(...f.mechanics.map((c, i) => {
        const b = el('button', i ? '' : 'primary', c.name);
        b.onclick = () => enter(f.id, c.id);
        return b;
      }));
      row.append(el('b', '', f.name), buttons);
      return row;
    }),
  ]));
  input.held.clear();
  $('duty').showModal();
}

/** Explains the mechanic you are in, or the one picked in the menu. The fight waits while you read if you play alone. */
function askGuide(id) {
  if (!guides.length) { banner('This fight has no explanations yet'); return; }
  const live = state && state.phase !== 'idle';
  send({ t: 'pause', on: true });
  send({ t: 'guide', id: id ?? (live ? undefined : guides.includes($('checkpoint').value) ? $('checkpoint').value : guides[0]) });
}
function openGuide({ guide, live, paused }) {
  if (!guide) { askGuide(guides[0]); return; }
  const mechs = duties.find((f) => f.id === $('fight').value).mechanics.filter((c) => guides.includes(c.id));
  $('guidename').textContent = guide.name;
  $('guidetabs').replaceChildren(...mechs.map((c) => {
    const b = document.createElement('button');
    b.textContent = c.name;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(c.id === guide.id));
    b.onclick = () => askGuide(c.id);
    return b;
  }));
  $('guidestate').textContent = `${live ? 'The pictures show the pattern of this pull.' : 'The pictures show an example pattern.'}${paused ? ' The fight is paused.' : ''}`;
  $('guidebody').replaceChildren(...guideView(guide, { slot: mySlot, arena, marks: waymarks, live }));
  $('guidebody').scrollTop = 0;
  requestAnimationFrame(() => $('guidebody').focus());
  input.held.clear();
  if ($('result').open) $('result').close();
  if (!$('guide').open) $('guide').showModal();
}
const reset = () => { send({ t: 'reset' }); $('view').focus(); };
function toggle(key) { settings[key] = !settings[key]; $(key).checked = settings[key]; save(); }

const layout = new Layout(settings.layout, (l) => { settings.layout = l; save(); });

const input = new Input($('view'), settings.binds, (a) => {
  if (a === 'inputmode') { buildHotbar(); return; }
  if (rehearsal) return;
  if (document.querySelector('dialog[open]')) {
    if (a === 'explain' && $('guide').open) $('guide').close();
    else if (a === 'explain' && $('result').open) askGuide();
    if (a === 'duty' && $('duty').open) $('duty').close();
    if (a === 'pull' && $('result').open) pull();
    return;
  }
  if (a === 'layout') { layout.edit(!layout.editing); return; }
  if (layout.editing) return;
  if (a.startsWith('slot')) useAbility(Number(a.slice(4)));
  else if (a.startsWith('party')) setTarget(partyOrder()[Number(a.slice(5)) - 1].id);
  else if (a === 'jump') { if (me.y === 0) me.vy = 6.2; }
  else if (a === 'target') {
    const others = partyOrder().filter((s) => s.id !== mySlot);
    setTarget(others[(others.findIndex((s) => s.id === target) + 1) % others.length].id);
  } else if (a === 'pull') { if (state?.phase !== 'running') pull(); }
  else if (a === 'explain') askGuide();
  else if (a === 'duty') openDuties();
  else if (a === 'reset') reset();
  else if (a === 'hints') { toggle('hints'); banner(`Hidden hitboxes ${settings.hints ? 'shown' : 'hidden'}`); }
  else if (a === 'spot') { toggle('spot'); banner(`Strat spot ${settings.spot ? 'shown' : 'hidden'}`); }
});

function saveBinds() { settings.binds = structuredClone(input.binds); save(); buildHotbar(); buildBinds(); }

function buildBinds() {
  const at = $('bindlist').scrollTop;
  const out = [];
  let group = '';
  const make = (cls, ...kids) => { const d = document.createElement('div'); d.className = cls; d.append(...kids); return d; };
  for (const a of ACTIONS) {
    if (a.group !== group) {
      group = a.group;
      const h = document.createElement('h3');
      h.textContent = group;
      out.push(h);
      if (out.length === 1) out.push(make('bindrow head', '', ...['Key 1', 'Key 2', 'Controller'].map((t) => { const s = document.createElement('span'); s.textContent = t; return s; })));
    }
    out.push(make('bindrow', a.label, ...[0, 1, 'pad'].map((slot) => {
      const b = document.createElement('button');
      const token = slot === 'pad' ? input.binds[a.id].pad : input.binds[a.id].keys[slot];
      b.textContent = input.name(token) || '\u2013';
      b.setAttribute('aria-label', `${a.label}, ${slot === 'pad' ? 'controller' : `key ${slot + 1}`}: ${input.name(token) || 'none'}`);
      b.onclick = () => {
        if (input.capture) return;
        b.classList.add('listening');
        b.textContent = 'Press...';
        $('bindmsg').textContent = '';
        input.startCapture(a.id, slot, (taken) => {
          saveBinds();
          if (taken) $('bindmsg').textContent = `That was bound to "${taken}", which is now unbound.`;
        });
      };
      b.oncontextmenu = (e) => { e.preventDefault(); if (!input.capture) { input.bind(a.id, slot, null); saveBinds(); } };
      return b;
    })));
  }
  $('bindlist').replaceChildren(...out);
  $('bindlist').scrollTop = at;
}

function showTab(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  document.querySelectorAll('[data-page]').forEach((p) => { p.hidden = p.dataset.page !== name; });
}
document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
showTab('general');
$('resetbinds').onclick = () => { input.resetBinds(); saveBinds(); };
$('editlayout').onclick = () => { $('settings').close(); layout.edit(true); };
$('settings').addEventListener('cancel', (e) => { if (input.capture) e.preventDefault(); });
$('settings').addEventListener('close', () => { if (input.capture) input.finishCapture(null); });

function openSettings() { input.held.clear(); if (!$('settings').open) $('settings').showModal(); }
$('pull').onclick = () => pull();
$('explain').onclick = () => askGuide();
$('why').onclick = () => askGuide();
$('same').onclick = () => { $('result').close(); pull(true); };
$('duties').onclick = openDuties;
$('dutyclose').onclick = () => $('duty').close();
$('guideclose').onclick = () => $('guide').close();
// The key that opened a window closes it too.
for (const [dialog, action] of [['guide', 'explain'], ['duty', 'duty']]) {
  $(dialog).addEventListener('keydown', (e) => { if (input.binds[action].keys.includes(e.code)) { e.preventDefault(); $(dialog).close(); } });
}
$('result').addEventListener('keydown', (e) => { if (input.binds.explain.keys.includes(e.code)) { e.preventDefault(); askGuide(); } });
$('guide').addEventListener('close', () => { send({ t: 'pause', on: false }); $('view').focus(); });
$('checkpoint').onchange = () => { showSolo(); $('view').focus(); };
$('solo').checked = settings.solo;
$('solo').onchange = () => { settings.solo = $('solo').checked; save(); $('view').focus(); };
$('reset').onclick = reset;
$('fight').onchange = () => { send({ t: 'fight', id: $('fight').value }); $('view').focus(); };
$('menu').onclick = openSettings;
$('close').onclick = () => $('settings').close();
$('settings').addEventListener('close', () => $('view').focus());
$('again').onclick = () => pull();
$('dismiss').onclick = () => $('result').close();
$('slot').value = settings.slot;
$('name').value = settings.name;
$('slot').onchange = () => { settings.slot = $('slot').value; save(); send({ t: 'join', slot: settings.slot, name: settings.name }); };
$('name').onchange = () => { settings.name = $('name').value.trim(); save(); send({ t: 'join', slot: mySlot ?? settings.slot, name: settings.name }); };
for (const k of ['hints', 'spot', 'bloom', 'inverty']) {
  $(k).checked = settings[k];
  $(k).onchange = () => { settings[k] = $(k).checked; stage.useBloom = settings.bloom; if (k === 'bloom') fx.warm(); save(); };
}
stage.useBloom = settings.bloom;
$('sens').value = settings.sens;
$('sens').oninput = () => { settings.sens = Number($('sens').value); save(); };

// ---- frame ----------------------------------------------------------------------------------
function moveMe(dt) {
  const { fwd, right } = layout.editing || document.querySelector('dialog[open]') ? { fwd: 0, right: 0 } : input.move();
  const mag = Math.hypot(fwd, right);
  if (mag > 0.01 && me.speed > 0) {
    const s = Math.sin(cam.yaw);
    const c = Math.cos(cam.yaw);
    // Camera looks along (-sin yaw, -cos yaw); its right is (cos yaw, -sin yaw).
    const dx = -s * fwd + c * right;
    const dz = -c * fwd - s * right;
    me.f = Math.atan2(dx, dz);
    const v = me.speed * dt;
    me.x += dx * v;
    me.z += dz * v;
  }
  if (me.vy || me.y > 0) {
    me.vy -= 18 * dt;
    me.y = Math.max(0, me.y + me.vy * dt);
    if (me.y === 0) me.vy = 0;
  }
  const settle = Math.exp(-dt * 14);
  me.ox *= settle;
  me.oz *= settle;
}

function interpolate(buf, at) {
  let b = buf[buf.length - 1];
  let a = b;
  for (let i = buf.length - 1; i > 0; i--) {
    if (buf[i - 1].at <= at) { a = buf[i - 1]; b = buf[i]; break; }
  }
  const k = b.at > a.at ? Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at))) : 1;
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, y: a.y + (b.y - a.y) * k, f: b.f };
}

const v3 = new THREE.Vector3();
function placeLabel(el, x, y, z) {
  v3.set(x, y, z).project(stage.camera);
  const on = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2;
  el.style.display = on ? '' : 'none';
  if (on) el.style.transform = `translate(${((v3.x + 1) / 2) * innerWidth}px, ${((1 - v3.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
}

let last = performance.now();
let sentAt = 0;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (nowMs - last) / 1000));
  last = nowMs;
  input.poll(dt);
  const look = input.takeLook();
  cam.yaw += look.yaw * settings.sens;
  cam.pitch = Math.min(1.5, Math.max(0.06, cam.pitch + look.pitch * settings.sens * (settings.inverty ? -1 : 1)));
  cam.dist = Math.min(46, Math.max(5, cam.dist * 1.1 ** look.zoom));
  if (!state) { stage.render(); return; }

  const now = performance.now();
  if (mySlot && !rehearsal) {
    moveMe(dt);
    if (now - sentAt > 30) { sentAt = now; send({ t: 'pos', x: me.x, z: me.z, y: me.y, f: me.f, epoch: me.epoch }); }
  }
  for (const p of state.players) {
    const m = members[p.slot];
    if (p.slot === mySlot) m.update(me.x + me.ox, me.y, me.z + me.oz, me.f, dt);
    else if (m.buf.length) { const q = interpolate(m.buf, now - 70); m.update(q.x, q.y, q.z, q.f, dt); }
    const cube = cubes[p.slot];
    cube.visible = p.statuses.some((s) => s.id === 'condenser');
    if (cube.visible) { cube.position.set(m.pos.x, 3.2 + m.pos.y, m.pos.z); cube.rotation.set(0.6, now / 600, 0.4); }
  }
  const clock = fightClock();
  boss?.update(state.boss, dt, clock);
  for (const a of state.adds) {
    const f = foes.get(a.id);
    f.update({ ...a, ...interpolate(f.buf, now - 70) }, dt);
  }
  for (const t of state.tethers) ties.get(t.id).update((t.from === 'boss' ? boss : foes.get(t.from)).root.position, members[t.to].pos, clock);
  drawEnemyList(clock);
  fx.tick(clock);
  if (state.boss.cast) {
    const c = state.boss.cast;
    $('castfill').style.transform = `scaleX(${Math.min(1, Math.max(0, (clock - c.at) / c.dur))})`;
  }

  const f = mySlot ? members[mySlot].pos : v3.set(0, 0, 0);
  cam.focus.set(f.x, 2.4, f.z);
  stage.camera.position.set(
    cam.focus.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
    Math.max(0.3, cam.focus.y + Math.sin(cam.pitch) * cam.dist),
    cam.focus.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
  );
  stage.camera.lookAt(cam.focus);
  if (rehearsal) { stage.camera.position.set(0, 48, 40); stage.camera.lookAt(0, 0, 0); } // everything in view
  stage.camera.updateMatrixWorld();
  for (const s of SLOTS) { const q = members[s.id].pos; placeLabel(plates[s.id].el, q.x, q.y + 2.2, q.z); }
  marker.children[1].position.y = 3 + Math.sin(now / 250) * 0.2;
  stage.render();
}

buildParty();
buildHotbar();
buildBinds();
connect();
requestAnimationFrame(frame);
