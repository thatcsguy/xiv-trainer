// Picks the moments of a fight where something appears for the first time. The browser plays them behind its
// loading cover, so graphics drivers do their one-off work there and not in the middle of the first pull.
import { Sim } from './sim.js';

const DT = 1 / 30;
const DRAWN = new Set(['fx', 'boom', 'dive', 'beam', 'blink', 'ko']);

/** What makes an event look different from others of its kind. */
const look = (e) => [e.e, e.fx, e.style, e.shape?.k ?? e.shape, e.shape?.tiles, e.seq?.length, e.drop, e.small, e.kind, e.color].join();

/** Names for everything on screen in this snapshot that could need drawing in a new way. */
function* sights(s) {
  yield `grid ${s.grid}`;
  yield `wings ${s.boss.wings}`;
  yield `target ${s.boss.targetable}`;
  for (const e of [s.boss, ...s.adds]) {
    yield `${e.model} ${e.anim}`;
    if (e.cast) yield `cast ${e.model}`;
  }
  if (s.tethers.length) yield 'tether';
  for (const p of s.players) {
    if (p.ko) yield 'ko';
    // Near full or empty, the end of the HP bar meets its rounded corner, which the browser paints another way.
    if (p.hp > 95 || p.hp < 5) yield `hp ${p.hp}`;
    for (const { id } of p.statuses) yield `status ${id}`;
  }
}

export function preview({ fight, strat }) {
  const seen = new Set();
  const isNew = (key) => !seen.has(key) && !!seen.add(key);
  const frames = [];
  // One clean pull, and one where a player stands still, for what only shows up when things go wrong.
  for (const [seed, idle] of [[1, false], [2, true], ...(strat.guide ? [[3, false], [4, false], [5, false]] : [])]) {
    const sim = new Sim({ fight, strat, seed });
    sim.player('R1').human = idle;
    sim.start();
    sim.drain();
    while (sim.phase === 'running') {
      sim.tick(DT);
      const ev = sim.drain().filter((e) => DRAWN.has(e.e) && isNew(look(e)));
      const shot = sim.snapshot();
      const fresh = [...sights(shot)].filter(isNew);
      if (ev.length || fresh.length) frames.push(structuredClone({ ...shot, ev }));
    }
  }
  return frames;
}
