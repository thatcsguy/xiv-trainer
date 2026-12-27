import { Sim } from '../server/sim.js';
import fight from '../fights/m4s/fight.js';
import strat from '../fights/m4s/strat-pf.js';

export const DT = 1 / 30;

export function pull(seed, { checkpoint, each, fight: f = fight, strat: s = strat } = {}) {
  const sim = new Sim({ fight: f, strat: s, seed });
  sim.start(checkpoint);
  while (sim.phase === 'running') {
    sim.tick(DT);
    each?.(sim);
  }
  return sim;
}

