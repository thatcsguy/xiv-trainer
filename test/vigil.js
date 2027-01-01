// The Long Vigil: every mechanic of a fight can be cleared by the bots, punishes standing still, and can be explained.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../server/sim.js';
import { explain, mechanicAt } from '../server/guide.js';
import { SLOTS } from '../shared/party.js';
import { DT } from './helpers.js';

const PULLS = 50;

export function run(fight, strat, seed, { from, solo = true, slot, play, uses } = {}) {
  const sim = new Sim({ fight, strat: uses ? { ...strat, uses } : strat, seed });
  if (slot) sim.player(slot).human = true;
  sim.start(from, { solo });
  sim.clipped = new Set();
  while (sim.phase === 'running') {
    play?.(sim, sim.player(slot));
    sim.tick(DT);
    for (const p of sim.players) if (p.statuses.some((s) => s.id === 'damagedown')) sim.clipped.add(p.slot);
  }
  return sim;
}

export function checkFight(fight, strat) {
  for (const cp of fight.checkpoints) {
    test(`${fight.name}: bots clear "${cp.name}" with no mistakes`, () => {
      for (let i = 1; i <= PULLS; i++) {
        const sim = run(fight, strat, i * 7919, { from: cp.id });
        assert.deepEqual(sim.koLog, [], `seed ${i * 7919}`);
        assert.deepEqual([...sim.clipped], [], `clipped, seed ${i * 7919}`);
      }
    });
    if (!cp.end) continue;
    test(`${fight.name}: "${cp.name}" stops when it is over and kills people who do nothing`, () => {
      let dead = 0;
      const slots = SLOTS.map((s) => s.id);
      for (let i = 1; i <= 24; i++) {
        const sim = run(fight, strat, i * 104729, { from: cp.id, slot: slots[i % 8] });
        assert.ok(Math.abs(sim.time - cp.end) < 0.1);
        if (sim.koLog.length) dead++;
      }
      assert.ok(dead >= 20, `only ${dead} of 24 punished`);
    });
    test(`${fight.name}: "${cp.name}" can be explained`, () => {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const g = explain({ fight, strat }, cp.id, seed);
        assert.ok(g.idea && g.wrong && g.tells.length && g.steps.length);
        for (const s of g.steps) {
          assert.equal(s.players?.length, 8, 'every step has a picture');
          assert.ok(!/undefined|NaN|null/.test(`${s.text} ${s.now ?? ''}`), s.now);
        }
      }
      assert.equal(mechanicAt(fight, strat, cp.t + 5), cp.id);
    });
  }
}
