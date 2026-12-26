// Bots read the strat, nothing else. Swap the strat data and they play differently.

/** The steps that apply to this pull's rolls, worked out once when the pull starts. */
export function stepsFor(strat, vars) {
  return strat.steps.filter((step) => Object.entries(step.when || {}).every(([k, v]) => vars[k] === v));
}

function currentStep(sim, p) {
  const now = sim.time - p.react;
  let found = null;
  for (const step of sim.steps) {
    if (step.at > now) break;
    found = step;
  }
  return found;
}

/** Which entry in step.spots belongs to this player: their slot, or a key built from their tags. */
export function spotFor(sim, p, step) {
  if (step.spots[p.slot]) return step.spots[p.slot];
  if (!step.key) return null;
  const tags = { slot: p.slot, group: p.group, role: p.role, ...sim.fight.tags(sim.vars, p, sim) };
  return step.spots[step.key.map((k) => tags[k]).join('-')] || null;
}

export function botTarget(sim, p) {
  if (p.rescuedUntil > sim.time) return { pos: [p.x, p.z] };
  const step = currentStep(sim, p);
  const spot = step && spotFor(sim, p, step);
  if (!spot) return { pos: sim.strat.lineup[p.slot] };
  const frame = sim.fight.frames[step.frame || 'arena'];
  if (!frame) throw new Error(`Strat step uses unknown frame ${step.frame}`);
  return { pos: frame(sim.vars, spot), step };
}

export function botAbilities(sim, p, goal) {
  for (const [i, use] of (sim.strat.uses || []).entries()) {
    if (use.slot !== p.slot || p.used.has(i) || sim.time < use.at || sim.time > use.at + 2) continue;
    p.used.add(i);
    sim.useAbility(p.slot, use.ability, use);
  }
  // Sprint if a normal run would arrive late.
  if (goal.step?.by && !p.statuses.some((s) => s.id === 'sprint')) {
    const need = Math.hypot(goal.pos[0] - p.x, goal.pos[1] - p.z) / 6;
    const left = goal.step.by - sim.time;
    if (need > left - 0.3 && need > 0.5 && left > 0) sim.useAbility(p.slot, 'sprint');
  }
}
