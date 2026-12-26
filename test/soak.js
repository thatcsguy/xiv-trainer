// Bots must clear cleanly on every roll. Split over several files so node runs them in parallel.
import test from 'node:test';
import assert from 'node:assert/strict';
import fight from '../fights/m4s/fight.js';
import { pull } from './helpers.js';

export function soak(from, to) {
  test(`bots clear with no mistakes, pulls ${from}-${to}`, () => {
    for (let i = from; i <= to; i++) {
      const seed = i * 7919;
      const clipped = new Set();
      const sim = pull(seed, {
        each: (s) => s.players.forEach((p) => { if (p.statuses.some((x) => x.id === 'damagedown')) clipped.add(p.slot); }),
      });
      assert.deepEqual(sim.koLog, [], `seed ${seed}`);
      assert.deepEqual([...clipped], [], `clipped by something avoidable, seed ${seed}`);
    }
  });

  test(`bots clear from every checkpoint, pulls ${from}-${from + 9}`, () => {
    for (const cp of fight.checkpoints) {
      for (let i = from; i < from + 10; i++) assert.deepEqual(pull(i * 104729, { checkpoint: cp.id }).koLog, [], cp.id);
    }
  });
}
