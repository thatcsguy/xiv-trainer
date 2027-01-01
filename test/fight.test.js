import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../server/sim.js';
import fight, { T, CAGE } from '../fights/m4s/fight.js';
import strat from '../fights/m4s/strat-pf.js';
import { FIGHTS } from '../fights/index.js';

import { DT, pull } from './helpers.js';

test('every variation gets rolled', () => {
  const seen = {};
  for (let seed = 1; seed <= 100; seed++) {
    const { vars } = pull(seed * 31, { checkpoint: 'edge2' });
    for (const k of ['burst', 'huntRole', 'huntBait', 'dance', 'danceBait', 'safeQuad', 'stars1', 'cleave2', 'stars2']) {
      (seen[k] ||= new Set()).add(vars[k]);
    }
  }
  for (const [k, set] of Object.entries(seen)) assert.equal(set.size, k === 'safeQuad' ? 4 : 2, k);
});

test('zaps add up: 16 hits, 4 different players a volley', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const { vars } = pull(seed, { checkpoint: 'edge2' });
    const got = {};
    for (const v of vars.zapOrder) {
      assert.equal(new Set(v).size, 4);
      v.forEach((s) => { got[s] = (got[s] || 0) + 1; });
    }
    for (const [s, c] of Object.entries(vars.cond)) assert.equal(got[s], c.n);
  }
});

test('a player who stands still dies, stays in, and the fight carries on', () => {
  const sim = new Sim({ fight, strat, seed: 5 });
  sim.player('R1').human = true;
  sim.start();
  while (sim.phase === 'running') sim.tick(DT);
  assert.equal(sim.phase, 'done');
  assert.ok(sim.koLog.some((k) => k.slot === 'R1'));
  assert.ok(sim.player('R1').ko);
  assert.ok(sim.time >= T.end);
  const x = sim.player('R1').x;
  sim.humanMove('R1', { x: x + 0.2, z: sim.player('R1').z, f: 0, epoch: sim.player('R1').epoch });
  assert.ok(Math.abs(sim.player('R1').x - x - 0.2) < 1e-9, 'a KO’d player can still move');
});

test('main tank without invuln dies to the second Wicked Jolt', () => {
  const sim = pull(9, { checkpoint: 'edge1', strat: { ...strat, uses: [] } });
  assert.ok(sim.koLog.some((k) => k.slot === 'T1' && k.why === 'Wicked Jolt with Magic Vulnerability Up'), JSON.stringify(sim.koLog));
});

test('provoke between the two Jolts works as a tank swap', () => {
  const s = {
    ...strat,
    uses: [{ slot: 'T2', ability: 'provoke', at: T.jolt + 6 }],
    steps: [...strat.steps, { id: 'swap', at: T.jolt, by: T.jolt + 6, spots: { ...strat.lineup, T1: [0, -7], T2: [7, 0], M1: [-4, 4], M2: [-2, 4], R2: [-6, 1] } },
      { id: 'back', at: T.jolt + 12, spots: strat.lineup }].sort((a, b) => a.at - b.at),
  };
  assert.deepEqual(pull(9, { checkpoint: 'edge1', strat: s }).koLog.filter((k) => k.time < T.jolt + 12), []);
});

test('walking off the platform is a KO', () => {
  const sim = new Sim({ fight, strat, seed: 3 });
  const p = sim.player('R1');
  p.human = true;
  sim.start();
  sim.tick(DT);
  p.x = 19.9;
  sim.humanMove('R1', { x: 20.3, z: 0 + p.z, f: 0, epoch: p.epoch });
  assert.equal(sim.koLog[0].why, 'falling off the platform');
  assert.ok(p.x < 20);
});

test('server rejects impossible steps and stale positions', () => {
  const sim = new Sim({ fight, strat, seed: 3 });
  const p = sim.player('R1');
  p.human = true;
  const [x, epoch] = [p.x, p.epoch];
  sim.humanMove('R1', { x: x + 15, z: p.z, f: 0, epoch });
  assert.equal(p.x, x);
  sim.humanMove('R1', { x: x + 0.1, z: p.z, f: 0, epoch });
  assert.equal(p.x, x, 'old epoch is ignored after a rejection');
});

test('movement abilities', () => {
  const sim = new Sim({ fight, strat, seed: 3 });
  const r1 = sim.player('R1');
  sim.place(r1, 0, 0);
  for (let i = 0; i < 3; i++) assert.ok(sim.useAbility('R1', 'enavant', { f: 0 }) === true);
  assert.equal(sim.useAbility('R1', 'enavant', { f: 0 }), false, 'out of charges');
  assert.ok(r1.z > 19 && r1.z < 20, 'dashes stop at the edge');
  sim.place(sim.player('H1'), 0, 0);
  assert.ok(sim.useAbility('H1', 'rescue', { target: 'R1' }));
  assert.equal(r1.z, 0);
  assert.equal(sim.useAbility('R1', 'shukuchi', { tx: 1, tz: 1 }), false, 'not in this kit');
  sim.useAbility('M1', 'shukuchi', { tx: 19, tz: 19 });
  assert.ok(Math.hypot(sim.player('M1').x - strat.lineup.M1[0], sim.player('M1').z - strat.lineup.M1[1]) <= 20.01);
});

test('the cage leaves true south and the strat tiles safe', () => {
  for (const [r, c] of [[4, 2], [3, 0], [3, 4], [0, 0], [0, 4]]) assert.equal(CAGE[r][c], '.');
});

const countsBeforeCage = (sim) => Object.fromEntries(sim.players.map((p) => [p.slot, p.statuses.find((s) => s.id === 'condenser').count]));

test('on clock spots every counted line hits exactly one person', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const sim = new Sim({ fight, strat, seed: seed * 17 });
    sim.start('edge2');
    while (sim.time < T.cage1 - 6) sim.tick(DT);
    assert.deepEqual(countsBeforeCage(sim), Object.fromEntries(sim.players.map((p) => [p.slot, sim.vars.cond[p.slot].n])));
  }
});

test('stacking during the counted lines makes huge explosions that wipe the party', () => {
  const stacked = { ...strat, steps: strat.steps.map((s) => (s.id === 'edge2clock' ? { ...s, spots: Object.fromEntries(Object.keys(s.spots).map((k) => [k, [0, 7]])) } : s)) };
  const sim = pull(3, { checkpoint: 'edge2', strat: stacked });
  assert.equal(new Set(sim.koLog.filter((k) => /Spark \(\d+ stacks\)/.test(k.why)).map((k) => k.slot)).size, 8);
});

test('tanks and melees hold the square next to the boss in Electrope Edge 1', () => {
  for (const step of strat.steps.filter((s) => s.id.startsWith('edge1'))) {
    for (const [slot, [l, r]] of Object.entries(step.spots)) assert.equal(l < 10 && r < 10, 'TM'.includes(slot[0]), `${step.id} ${slot}`);
  }
});

test('Witch Hunt has exactly two moments of damage, and the lines swap between them', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const { vars, timeline } = pull(seed * 13);
    const hits = timeline.filter((e) => e.do === 'hit' && e.t > T.hunt && e.t < T.narrow);
    assert.deepEqual([...new Set(hits.map((e) => e.t))], [T.hunt1, T.hunt2]);
    const lines = (t) => hits.filter((e) => e.t === t && e.name === 'Burst').map((e) => e.shape.x);
    const inner = [-8, 0, 8];
    const outer = [-16, 16];
    assert.deepEqual(lines(T.hunt1), vars.burst === 'inner' ? inner : outer);
    assert.deepEqual(lines(T.hunt2), vars.burst === 'inner' ? outer : inner);
  }
});

test('no plain raidwides: every hit needs a position, a target or a debuff', () => {
  for (const f of FIGHTS) {
    const { timeline } = pull(1, f);
    for (const e of timeline.filter((x) => x.do === 'hit')) assert.ok(e.shape || e.cone || e.select || e.line || e.inflict || e.knock || e.gaze, `${f.fight.id}: ${e.name} at ${e.t}`);
  }
});

test('a pull starts straight away', () => {
  const sim = new Sim({ fight, strat, seed: 1 });
  sim.start();
  assert.equal(sim.time, 0);
});

test('waymarks are the four letters, centred on the edge of the point-blank circle', () => {
  assert.deepEqual(Object.keys(strat.waymarks), ['A', 'B', 'C', 'D']);
  for (const [x, z] of Object.values(strat.waymarks)) assert.ok(Math.abs(Math.hypot(x, z) - 10) < 1e-9);
});

test('condenser explosions cover rings of tiles around the tile the player is in', () => {
  // R1 is off-centre in the tile centred on (8, 8). Each probe is just inside or outside the blast's edge.
  for (const [count, half] of [[1, 4], [2, 12], [3, 20], [4, 28]]) {
    const sim = new Sim({ fight, strat, seed: 3 });
    const probes = { M1: [8 - half + 0.1, 8], M2: [8, 8 - half + 0.1], H1: [8 - half - 0.1, 8], H2: [8, 8 - half - 0.1] };
    for (const p of sim.players) Object.assign(p, { x: 99, z: 99 });
    sim.place(sim.player('R1'), 11.5, 4.5);
    // Place directly, since the bigger blasts reach past the arena.
    for (const [slot, [x, z]] of Object.entries(probes)) Object.assign(sim.player(slot), { x, z });
    const hit = [];
    sim.damage = (v) => hit.push(v.slot);
    sim.player('R1').statuses = [{ id: 'condenser', end: 0, count }];
    sim.expireStatuses();
    assert.deepEqual(hit.sort(), ['M1', 'M2', 'R1'], `${count} stacks`);
  }
});

/** Set off condensers with the given stacks, with everyone else out of the way. */
function explode(stacks, spots) {
  const sim = new Sim({ fight, strat, seed: 3 });
  sim.phase = 'running';
  for (const p of sim.players) Object.assign(p, { x: 99, z: 99 });
  for (const [slot, [x, z]] of Object.entries(spots)) Object.assign(sim.player(slot), { x, z });
  for (const [slot, count] of Object.entries(stacks)) sim.player(slot).statuses = [{ id: 'condenser', end: 0, count }];
  sim.expireStatuses();
  return sim;
}

test('4 stacks in a corner still leaves the far edge safe', () => {
  const sim = explode({ R1: 4 }, { R1: [-16, -16], H1: [8, 8], H2: [16, 16] });
  assert.deepEqual(sim.koLog.map((k) => k.slot).sort(), ['H1', 'R1']);
  assert.equal(sim.player('H2').hp, 100);
});

test('one clipped explosion hurts and bleeds, two kill', () => {
  const one = explode({ R1: 2 }, { R1: [0, 0], H1: [8, 0] });
  assert.equal(one.koLog.length, 0);
  assert.deepEqual(one.player('H1').statuses.map((s) => s.id).sort(), ['lightningdown', 'sustained']);
  assert.deepEqual(one.player('R1').statuses.map((s) => s.id), ['lightningdown']);
  const two = explode({ R1: 2, R2: 2 }, { R1: [0, 0], R2: [16, 0], H1: [8, 0] });
  assert.deepEqual(two.koLog.map((k) => k.slot), ['H1']);
  for (let i = 0; i < 150; i++) one.tickDots(DT);
  assert.equal(one.player('H1').hp, 15);
});

test('Wicked Jolt kills a non-tank in the line but not the other tank', () => {
  const sim = new Sim({ fight, strat, seed: 3 });
  for (const p of sim.players) Object.assign(p, { x: 0, z: 99 });
  for (const [i, slot] of ['T1', 'T2', 'R1'].entries()) Object.assign(sim.player(slot), { x: 0, z: -5 - i });
  sim.start();
  for (const [i, slot] of ['T1', 'T2', 'R1'].entries()) Object.assign(sim.player(slot), { x: 0, z: -5 - i });
  sim.resolveHit(sim.timeline.find((e) => e.name === 'Wicked Jolt' && e.do === 'hit'));
  assert.deepEqual(sim.koLog.map((k) => k.slot), ['R1']);
});
