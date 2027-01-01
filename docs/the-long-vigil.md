# The Long Vigil (Savage)

Four original fights. Nothing here exists in the game; the building blocks are borrowed from how the real ones work, and the names, sequences and numbers are made up. Mechanic sizes and timings are judgement, checked only against what the bots can walk.

## What the real central mechanics have in common

Square Enix's battle designers describe savage as several decisions at once with lenient time to react, familiar pieces mixed with a new idea, and hints that let a group work out the answer ([GameSpot](https://www.gamespot.com/articles/how-final-fantasy-xivs-toughest-battles-are-designed-a-deep-dive-on-savage-raids/1100-6517559/), [Game Developer](https://www.gamedeveloper.com/design/balancing-challenge-and-collaboration-in-i-final-fantasy-xiv-i-s-raid-battles)). Looking at the big ones, such as [Ultimate Relativity](https://www.icy-veins.com/ffxiv/futures-rewritten-ultimate-guide-for-phase-3-oracle-of-darkness) and [Crystallize Time](https://www.icy-veins.com/ffxiv/futures-rewritten-ultimate-guide-for-phase-4-enter-the-dragon), these patterns keep coming back:

1. **Information comes early and is used late.** Stored attacks, debuff timers, a position planted now and paid for later.
2. **Everyone has a job and the jobs rotate.** Limit cuts, tower sets, bait and soak.
3. **One small rule, applied under load.** The rule is easy. Keeping track of it while doing something else is not.
4. **The hazard is also the tool.** A knockback you need, a debuff that lets you soak.
5. **Two known mechanics at once** for the finale, rather than a new one.

## The fights

Each fight teaches its pieces separately and then combines them.

| Fight | Mechanic | The idea | Kin to |
| --- | --- | --- | --- |
| V1S The Lamplighter (memory) | Evening Procession | Four half-room swings shown, then repeated, forwards or backwards by castbar | Stored cleaves |
| | Night Rounds | Numbers 1 to 8 carry lanterns out of a turning half-room beam | Limit cut |
| | Candlelight Vigil | Four tower sets, swapping roles, safe quarters shown once | Tower body checks |
| | Last Light | Procession and Rounds together | |
| V2S The Undertow (movement) | Tidechain | Orbs slide along chains; length tells the order | Exaflare and chain reading |
| | Anchors Aweigh | The wave is the only way to reach the wells in time | Required knockbacks |
| | Falling Pearls | Being struck is the permission to soak, in random order | Debuff-gated towers |
| | High Tide | Tidechain with the wave as transport | |
| V3S Justicars Verity and Censure (colour) | Weighing of Hearts | Your colour is safe ground, and every hit swaps it | Light and dark |
| | Order in the Court | Two soak, two bait, four wait, in a loop | Rotating jobs |
| | Chain of Custody | A strike jumps to the nearest or the farthest | Near and distant world |
| | The Appeal | Three stored verdicts, possibly reversed, swapping colour each time | |
| V4S Nocturne, the Unsleeping (time) | Echoing Steps | The boss walks the mechanic first and leaves echoes | Replayed clones |
| | Stopped Clock | Timed debuffs, with a copy of you planted halfway and returned to at the end | Time mechanics |
| | Moonset | Two rotating lights while stacks sort themselves out by debuff | Apocalypse |
| | The Long Vigil | The other three bosses' rules inside one Recall | Tier finale |

## The bots' strat

Chosen to be easy to call rather than to squeeze out uptime:

- Light parties are T1 H1 M1 R1 (left, facing the boss) and T2 H2 M2 R2 (right).
- Bots hold positions decided before the pull where they can, so a player only has to know their own spot.
- Groups stand just past the middle for half-room hits, so every move is a few steps.

The exact spots are in `fights/vigil/v1-strat.js` to `v4-strat.js`, and the Explain button shows them for the pull you are in.

## Failures

There are no scripted wipes except empty or short towers, which kill the room as they do in savage, and the missed tower is marked where it stood. Everything else kills whoever it hits, and the KO message names the cause.

## Not modelled

Boss HP, enrage, healing and uptime. The fights are clean for bots, and only the bots have tested them, so expect timings to need a human's opinion.
