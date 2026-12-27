import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../server/sim.js';
import fight, { T, CAGE } from '../fights/m4s/fight.js';
import strat from '../fights/m4s/strat-pf.js';

import { DT, pull } from './helpers.js';

test('every variation gets rolled', () => {
  const seen = {};
  for (let seed = 1; seed <= 100; seed++) {
    const { vars } = pull(seed * 31, { checkpoint: 'edge2' });
    for (const k of ['burst', 'huntRole', 'huntBait', 'dance', 'danceBait', 'safeQuad', 'stars1', 'cage1', 'cage2', 'cleave2', 'stars2']) {
      (seen[k] ||= new Set()).add(vars[k]);
    }
  }
  for (const [k, set] of Object.entries(seen)) assert.equal(set.size, ['safeQuad', 'cage1', 'cage2'].includes(k) ? 4 : 2, k);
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
  assert.ok(sim.koLog.some((k) => k.slot === 'T1' && k.why === 'Wicked Jolt while vulnerable'), JSON.stringify(sim.koLog));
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

test('the cage reads differently in every rotation and leaves the strat tiles safe', () => {
  const turn = (g) => g.map((_, r) => g.map((_, c) => g[4 - c][r]).join(''));
  const seen = new Set();
  let g = CAGE;
  for (let i = 0; i < 4; i++) { seen.add(g.join('|')); g = turn(g); }
  assert.equal(seen.size, 4);
  for (const [r, c] of [[0, 2], [1, 0], [1, 4], [4, 0], [4, 4]]) assert.equal(CAGE[r][c], '.');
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
  const { timeline } = pull(1);
  for (const e of timeline.filter((x) => x.do === 'hit')) assert.ok(e.shape || e.select || e.line || e.inflict, `${e.name} at ${e.t}`);
});

test('a pull starts straight away', () => {
  const sim = new Sim({ fight, strat, seed: 1 });
  sim.start();
  assert.equal(sim.time, 0);
});
