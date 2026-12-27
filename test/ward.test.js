// Strength of the Ward: bots clear every roll, and mistakes play out as the mechanic would.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../server/sim.js';
import { botTarget } from '../server/bots.js';
import fight, { T, DRAGOONS, NON_TANKS } from '../fights/dsr-strength/fight.js';
import strat from '../fights/dsr-strength/strat-pf.js';
import m4s from '../fights/m4s/fight.js';
import m4sStrat from '../fights/m4s/strat-pf.js';
import { bearing, dist } from '../shared/geometry.js';
import { DT, pull } from './helpers.js';

const ward = (seed, opts) => pull(seed, { fight, strat, ...opts });
/** A pull where one slot is a person. `play` runs every tick until the section ends. */
function withHuman(seed, slot, play, checkpoint) {
  const sim = new Sim({ fight, strat, seed });
  sim.player(slot).human = true;
  sim.start(checkpoint);
  while (sim.phase === 'running') { sim.tick(DT); play(sim, sim.player(slot)); }
  return sim;
}
/** Put someone exactly somewhere, as if they had walked there. */
const put = (p, [x, z]) => { p.x = x; p.z = z; };
const kosOf = (sim, slot) => sim.koLog.filter((k) => k.slot === slot).map((k) => k.why);

for (const cp of fight.checkpoints) {
  test(`bots clear with no mistakes from "${cp.name}"`, () => {
    for (let i = 1; i <= 200; i++) {
      const sim = ward(i * 7919, { checkpoint: cp.id });
      assert.deepEqual(sim.koLog, [], `seed ${i * 7919}`);
      assert.ok(!sim.players.some((p) => p.statuses.some((s) => s.id === 'damagedown')), `clipped, seed ${i * 7919}`);
    }
  });
}

test('every variation gets rolled, and the safe line is really safe', () => {
  const seen = { safe: new Set(), guerrique: new Set(), thordan: new Set() };
  for (let i = 1; i <= 200; i++) {
    const { vars } = ward(i * 31, { checkpoint: 'wall' });
    for (const k of Object.keys(seen)) seen[k].add(vars[k]);
    assert.ok(!vars.dragoons.some((b) => b % 180 === vars.safe % 180));
  }
  assert.deepEqual(Object.values(seen).map((s) => s.size), [4, 4, 8]);
});

test('touching the death wall is a KO that names it', () => {
  const sim = withHuman(3, 'R1', (s, p) => {
    if (s.time > 5 && s.time < 5.2) s.humanMove('R1', { x: p.x, z: p.z, f: 0, epoch: p.epoch });
    if (s.time < 5) { const n = Math.min(0.19, 22 - Math.hypot(p.x, p.z)); s.humanMove('R1', { x: p.x, z: p.z + n, f: 0, epoch: p.epoch }); }
  });
  assert.equal(kosOf(sim, 'R1')[0], 'touching the death wall');
});

test('T1 ends up with the left tether and T2 with the right, stretched far enough', () => {
  for (let seed = 1; seed <= 40; seed++) {
    ward(seed, {
      checkpoint: 'wall',
      each: (s) => {
        if (s.time < T.bash - 0.1 || s.time > T.bash - 0.05) return;
        assert.deepEqual(Object.fromEntries(s.tethers.map((t) => [t.id, t.to])), { left: 'T1', right: 'T2' });
        for (const t of s.tethers) assert.ok(dist(s.player(t.to).x, s.player(t.to).z, s.enemy(t.from).x, s.enemy(t.from).z) > 20);
      },
    });
  }
});

test('a tether nobody takes kills the person holding it', () => {
  const sim = withHuman(4, 'T1', (_s, p) => { if (_s.time > T.marks) put(p, bearing(20, _s.vars.thordan + 100)); }, 'wall');
  const holder = sim.tethers.find((t) => t.id === 'left')?.to ?? sim.vars.seeds.left;
  assert.ok(kosOf(sim, holder).some((w) => w.includes('Holy Shield Bash')), JSON.stringify(sim.koLog));
});

test('a tank who does not stretch the tether dies to it', () => {
  // Follows the strat, then runs at the paladin once the leaps and puddles have gone off.
  const sim = withHuman(6, 'T1', (s, p) => {
    if (s.time < T.puddles + 0.05) { put(p, botTarget(s, p).pos); return; }
    if (s.time > T.bash) return;
    const src = s.enemy(s.tethers.find((t) => t.to === 'T1').from);
    const d = dist(src.x, src.z, p.x, p.z);
    if (d > 9) put(p, [src.x + ((p.x - src.x) * 9) / d, src.z + ((p.z - src.z) * 9) / d]);
  }, 'wall');
  assert.ok(kosOf(sim, 'T1').some((w) => w.startsWith('Holy Shield Bash') && w.includes('too short')), JSON.stringify(sim.koLog));
});

test('the split starts from where everyone stands, player included, and is never changed', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const roll = ward(seed, { checkpoint: 'wall' }).vars;
    const slot = roll.divers[0];
    // Wait next to one of the three leap spots, then wander off: the others must not reshuffle.
    for (const [n, b] of [-98, 180, 98].entries()) {
      let first;
      withHuman(seed, slot, (s, p) => {
        if (s.time < T.marks + 0.1) put(p, bearing(19, s.vars.thordan + b));
        else { first ||= { ...s.places }; put(p, [0, 0]); assert.deepEqual({ ...s.places }, first); }
      }, 'wall');
      const taken = NON_TANKS.filter((s) => roll.divers.includes(s)).map((s) => first[s]).sort();
      assert.deepEqual(taken.map(String), ['0', '1', '2']);
      if (first[slot] !== n && first[slot] !== String(n)) assert.fail(`seed ${seed}: stood at ${n}, given ${first[slot]}`);
    }
  }
});

test('an empty tower sets off one Eternal Conviction on everyone', () => {
  const sim = withHuman(8, 'R1', (s, p) => { if (s.time > T.rageHit) put(p, bearing(3, s.vars.thordan + 200)); else put(p, botTarget(s, p).pos); }, 'wall');
  assert.deepEqual([...new Set(sim.koLog.map((k) => k.why))], ['Eternal Conviction']);
  for (const slot of NON_TANKS) assert.equal(kosOf(sim, slot).length, 1, slot);
  assert.equal(new Set(sim.koLog.map((k) => k.time)).size, 1);
});

test("Ascalon's Mercy aims and lands between the third and fourth quake rings", () => {
  const { timeline } = ward(1);
  const hits = (name) => timeline.filter((e) => e.do === 'hit' && e.name === name);
  const [, , third, fourth] = hits('Heavy Impact').map((e) => e.t);
  const [mercy] = hits("Ascalon's Mercy Concealed");
  const bar = timeline.find((e) => e.do === 'cast' && e.name === mercy.name);
  assert.ok(third < mercy.t && mercy.t + mercy.lock < fourth);
  assert.ok(Math.abs(bar.t + bar.dur - mercy.t) < 1e-9, 'aimed as the castbar ends');
});

test("Ascalon's Mercy keeps its aim once the castbar ends", () => {
  const stay = withHuman(2, 'R1', (s, p) => { if (s.time > T.middle) put(p, bearing(8, s.vars.safe + 90)); });
  assert.ok(kosOf(stay, 'R1').includes("Ascalon's Mercy Concealed"));
  // The same spot, left only after the aim is locked.
  const moved = withHuman(2, 'R1', (s, p) => { if (s.time > T.middle && s.time < T.mercyHit + 0.2) put(p, bearing(8, s.vars.safe + 90 + (s.time > T.mercyLock + 0.1 ? 40 : 0))); });
  assert.ok(!kosOf(moved, 'R1').some((w) => w.includes("Ascalon's Mercy")), JSON.stringify(moved.koLog));
});

test('dragoons land where the marked players stand', () => {
  const sim = ward(12, { checkpoint: 'wall' });
  for (const [id] of DRAGOONS) assert.ok(sim.adds.has(id));
});

test('switching fights leaves nothing of the old one behind', () => {
  const sim = new Sim({ fight, strat, seed: 1 });
  sim.start('wall');
  while (sim.time < T.tethers + 1) sim.tick(DT);
  assert.ok(sim.adds.size && sim.tethers.length && sim.fx.size);
  sim.load(m4s, m4sStrat);
  assert.deepEqual([sim.adds.size, sim.tethers.length, sim.fx.size, sim.phase === 'running'], [0, 0, 0, false]);
  sim.start();
  while (sim.phase === 'running') sim.tick(DT);
  assert.deepEqual(sim.koLog, []);
});
