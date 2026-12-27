# Writing fights and strats

World space: x is east, z is south, the origin is the middle of the arena, one unit is one yalm. Times are seconds since the pull.

## A fight

A fight exports:

- `roll(rng)`: decide everything random, once per pull. Returns `vars`.
- `timeline(vars)`: a list of `{ t, do, ... }` entries.
- `onExpire`: what each status does when it runs out.
- `frames`: named coordinate systems for strats, `(vars, spot) => [x, z]`.
- `tags(vars, player)`: facts about a player that a strat may key spots on.
- `checkpoints`: places a pull can start from.

| `do` | Fields |
| --- | --- |
| `cast` | `name`, `dur`: boss castbar |
| `boss` | `x`, `z`, `f` (facing), `anim`, `wings`, `faceAggro`, `blink` |
| `fx` | `fx` plus its own fields, `dur`: a tell drawn by `client/fx.js` |
| `grid` | `n`: tiles per side |
| `status` | `select`, `id`, `dur`, `data` |
| `hit` | see below |
| `expire` | `id`: end a status now, so it resolves together with other hits |
| `end` | finish the section |

Leave out plain raidwides. If there is nothing to solve, it only costs practice time. `npm test` checks this.

Let failures play out as they would in the game: resolve the real AoE and let the damage and debuffs follow, rather than scripting a wipe. People learn the fight by seeing what went wrong.

A `hit` snapshots positions at the instant it fires.

- `shape` with no `select` is a fixed AoE. With `select`, a copy lands on each selected player. With neither, it hits everyone, and needs `inflict` to be worth including.
- `snap`: `n` centres a targeted `shape` on the floor tile the player stands in, on an n by n grid.
- `select`: `'all'`, `'sup'`, `'dps'`, `'aggro'`, a list of slots, `{ closest: n }`, `{ farthest: n }`, `{ status: id }`.
- `dmg` out of 100 HP, `others` for damage to people who are not the target, `tanks` for damage to any tank, `split: true` to share it.
- `kind`: `'phys'` or `'magic'`, tripled by the matching vulnerability. `pierce` ignores invulnerability.
- `inflict`: statuses applied. `inflictOthers`: extra statuses for people who are not the target. A status with `data: { dot }` hurts every 3s. `avoidable` adds Damage Down. `lightning` is tripled by Lightning Resistance Down. `charges` adds to an Electrical Condenser.
- `telegraph: true` draws it on the floor beforehand. Without that it only shows with hidden hitboxes on.

## A strat

`lineup` is where everyone stands by default. `waymarks` places any of A to D and 1 to 4, such as `{ A: [-7.07, -7.07] }`. `steps` is a sorted list:

```js
{ id: 'hunt2', at: 21, by: 26.5, when: { huntRole: 'dps', huntBait: 'closest' }, frame: 'hunt2', spots: { T1: [-1, -3.4], ... } }
```

Bots use the latest step whose `at` has passed and whose `when` matches the pull. Set `at` after the tell appears, so bots do not know things early. `spots` is keyed by slot, or by the tags in `key` joined with `-`, such as `sup-short-3`. `uses` lists abilities to press at a time.

A strat contains no code that runs during the fight, so one can be generated and swapped in.
