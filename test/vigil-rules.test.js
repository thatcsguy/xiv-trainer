// How mistakes in The Long Vigil play out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../server/sim.js';
import { botTarget } from '../server/bots.js';
import { dist } from '../shared/geometry.js';
import v1, { T as T1, AT as A1 } from '../fights/vigil/v1.js';
import s1 from '../fights/vigil/v1-strat.js';
import v2, { T as T2, AT as A2 } from '../fights/vigil/v2.js';
import s2 from '../fights/vigil/v2-strat.js';
import v3, { T as T3, AT as A3 } from '../fights/vigil/v3.js';
import s3 from '../fights/vigil/v3-strat.js';
import v4, { T as T4, AT as A4 } from '../fights/vigil/v4.js';
import s4 from '../fights/vigil/v4-strat.js';
import { DT } from './helpers.js';
import { run } from './vigil.js';

const why = (sim, slot) => sim.koLog.filter((k) => k.slot === slot).map((k) => k.why);
const SLOTS = ['T1', 'T2', 'H1', 'H2', 'M1', 'M2', 'R1', 'R2'];

test('the same pattern can be pulled again, and a new pull rolls a new one', () => {
  const sim = new Sim({ fight: v1, strat: s1, seed: 3 });
  sim.start('full');
  const first = structuredClone(sim.vars);
  sim.start('vigil', { again: true });
  assert.deepEqual(sim.vars, first);
  sim.start('full');
  assert.notDeepEqual(sim.vars, first);
});

test('two towers in a row kill through Fire Resistance Down', () => {
  // Follows the strat, but stays by their tower through the next wave.
  let killed = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const sim = new Sim({ fight: v1, strat: s1, seed });
    sim.start('vigil', { solo: true });
    const slot = sim.vars.vigil.first === 'sup' ? 'R1' : 'T1';
    sim.player(slot).human = true;
    while (sim.phase === 'running') {
      const p = sim.player(slot);
      const late = sim.time > T1.vigil + A1.vigil.hits[0] + 0.1;
      const north = sim.vars.vigil.order[1] === 1 ? 2.3 : -2.3;
      [p.x, p.z] = late ? [north, -13] : botTarget(sim, p).pos;
      sim.tick(DT);
    }
    if (why(sim, slot).some((w) => w.includes('Fire Resistance Down'))) killed++;
  }
  assert.ok(killed >= 10, `${killed}`);
});

test('the wave carries the adrift and leaves the anchored', () => {
  const sim = new Sim({ fight: v2, strat: s2, seed: 9 });
  sim.start('anchors', { solo: true });
  const at = T2.anchors + A2.anchors.waves[0];
  while (sim.time < at - 0.02) sim.tick(DT);
  const before = Object.fromEntries(sim.players.map((p) => [p.slot, [p.x, p.z, p.statuses.some((s) => s.id === 'anchored')]]));
  while (sim.time < at + 0.05) sim.tick(DT);
  for (const p of sim.players) {
    const [x, z, heavy] = before[p.slot];
    const moved = dist(x, z, p.x, p.z);
    assert.ok(heavy ? moved < 1 : Math.abs(moved - 16) < 1, `${p.slot} moved ${moved}`);
  }
});

test('knockback immunity in High Tide leaves you out of the next ring', () => {
  const sim = run(v2, s2, 5, { from: 'tide', uses: [{ slot: 'R1', ability: 'kbimmune', at: T2.tide + A2.tide.waves[0] - 1 }] });
  assert.ok(why(sim, 'R1').includes('Ring Pearl'), JSON.stringify(sim.koLog));
});

test('standing on the wrong colour is a KO, on your own it is not', () => {
  const sim = run(v3, s3, 4, {
    from: 'weighing', slot: 'R1',
    play: (s, p) => { const [x, z] = botTarget(s, p).pos; const flip = s.time > T3.weighing + A3.weighing.hits[0] - 1 ? -1 : 1; p.x = x * flip; p.z = z * flip; },
  });
  assert.ok(why(sim, 'R1').some((w) => w.endsWith('Judgment')), JSON.stringify(sim.koLog));
});

test('a pillar short of people says so and kills everyone', () => {
  const sim = run(v3, s3, 4, { from: 'weighing', slot: 'R1', play: (s, p) => { const [x, z] = botTarget(s, p).pos; p.x = x / 9; p.z = z / 9; } });
  for (const slot of SLOTS) assert.ok(why(sim, slot).some((w) => w.includes('a pillar was short of people')), slot);
});

test('a summons jumps to whoever is really nearest', () => {
  // Someone who wanders up to the Near bearer gets struck instead of the person meant to.
  for (let seed = 1; seed <= 8; seed++) {
    const sim = new Sim({ fight: v3, strat: s3, seed });
    sim.start('custody', { solo: true });
    const bearer = sim.vars.custody.near[0];
    const slot = SLOTS.find((s) => s[0] !== bearer[0] && s !== sim.vars.custody.far[0] && 'TH'.includes(s[0]) !== 'TH'.includes(bearer[0]));
    sim.player(slot).human = true;
    const struck = [];
    while (sim.phase === 'running' && sim.time < T3.custody + A3.custody.hits[0] + A3.custody.gap + 0.1) {
      const p = sim.player(slot);
      const b = sim.player(bearer);
      [p.x, p.z] = [b.x + 7 * Math.sign(-b.x || 1), b.z];
      sim.tick(DT);
      for (const e of sim.drain()) if (e.e === 'boom' && e.name === 'Summons: Near') struck.push(e.on);
    }
    assert.deepEqual(struck, [bearer, slot]);
  }
});

test('Recall puts everyone back where they stood', () => {
  const sim = new Sim({ fight: v4, strat: s4, seed: 2 });
  sim.start('clock', { solo: true });
  while (sim.time < T4.clock + A4.clock.mark - 0.02) sim.tick(DT);
  const planted = sim.players.map((p) => [p.x, p.z]);
  while (sim.time < T4.clock + A4.clock.rewind + 0.05) sim.tick(DT);
  sim.players.forEach((p, i) => assert.ok(dist(p.x, p.z, ...planted[i]) < 1.2, p.slot));
});

test('looking at the gaze kills, looking away does not', () => {
  for (const [turn, dies] of [[0, true], [Math.PI, false]]) {
    const sim = run(v4, s4, 6, { from: 'clock', slot: 'R1', play: (s, p) => { [p.x, p.z] = botTarget(s, p).pos; p.f = Math.atan2(-p.x, -p.z) + turn; } });
    assert.equal(why(sim, 'R1').includes('Waking Gaze'), dies);
  }
});
