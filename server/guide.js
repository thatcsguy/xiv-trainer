// Draws the answer to a mechanic: runs it with bots on the same roll as the pull you are in, and takes a top-down
// picture at each step of the strat's guide.
import { Sim } from './sim.js';

const DT = 1 / 30;
const FLOOR = new Set(['tower', 'lantern', 'glass', 'chain', 'wave', 'surge', 'verdict', 'pool', 'echo', 'lights', 'ringtell']);

/** The mechanic a pull is in at a given time, if the fight has a guide for it. */
export function mechanicAt(fight, strat, time) {
  const found = fight.checkpoints.filter((c) => strat.guide?.[c.id] && c.t <= time).at(-1);
  return found?.id ?? null;
}

export function explain({ fight, strat }, id, seed) {
  const g = strat.guide?.[id];
  const cp = fight.checkpoints.find((c) => c.id === id);
  if (!g || !cp) return null;
  const sim = new Sim({ fight, strat, seed });
  sim.start(id, { solo: true });
  sim.drain();
  const shots = g.steps.map((s) => ({ at: s.at, now: s.now?.(sim.vars) ?? null, text: s.text, hits: [] }));
  let seen = new Map();
  while (sim.phase === 'running') {
    const before = sim.time;
    for (const s of shots) {
      if (s.players || s.at > before + DT * 1.5) continue;
      s.players = sim.players.map((p) => [p.slot, +p.x.toFixed(1), +p.z.toFixed(1)]);
      s.enemies = [sim.boss, ...sim.adds.values()].filter((e) => !e.hidden).map((e) => [+e.x.toFixed(1), +e.z.toFixed(1), +e.f.toFixed(2)]);
      s.fx = [...sim.fx.values()].filter((f) => FLOOR.has(f.fx)).map((f) => ({ ...f, left: +(f.end - before).toFixed(2) }));
    }
    sim.tick(DT);
    for (const e of sim.drain()) {
      if (e.e !== 'boom' || !e.shape) continue;
      for (const s of shots) if (sim.time > s.at - 0.02 && sim.time < s.at + 0.12) s.hits.push({ shape: e.shape, style: e.style, name: e.name });
    }
  }
  return { id, name: cp.name, idea: g.idea, tells: g.tells, wrong: g.wrong, steps: shots };
}
