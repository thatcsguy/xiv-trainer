# Writing fights and strats

World space: x is east, z is south, the origin is the middle of the arena, one unit is one yalm. Times are seconds since the pull.

## A fight

A fight exports:

- `roll(rng)`: decide everything random, once per pull. Returns `vars`.
- `timeline(vars)`: a list of `{ t, do, ... }` entries.
- `onExpire`: what each status does when it runs out.
- `frames`: named coordinate systems for strats, `(vars, spot, { sim, player }) => [x, z]`.
- `tags(vars, player, sim)`: facts about a player that a strat may key spots on.
- `checkpoints`: places a pull can start from. `setup` is a list of entries, or a function of `vars` that returns one.
  A checkpoint with an `end` time can be practised alone: the pull stops there.
- `tier`: the heading it goes under in the duty list. Without one it is listed as a fight from the game.
- `model`: the main enemy's figure, `wicked-thunder` or a name from `KNIGHTS` in `client/actors.js`.
- `arena`: `{ shape: 'square' | 'circle', half, look }`. `wall: 'the death wall'` makes the edge lethal to touch and names it in the KO message. Without it, people fall off.

Add the fight and its strat to `fights/index.js`.

| `do` | Fields |
| --- | --- |
| `cast` | `name`, `dur`, `who`: castbar of the boss, or of the enemy with that id |
| `boss` | `x`, `z`, `f` (facing), `anim`, `wings`, `faceAggro`, `blink`, `hidden`, `targetable` |
| `enemy` | `id`, `name`, `model`, `x`, `z`, `f`, `anim`, `blink`: bring in another enemy, or change one that is there. `glide` slides it over that many seconds |
| `leave` | `ids` |
| `tether` | `id`, `from` (enemy), `to` (slot). Whoever steps onto the line takes it |
| `fx` | `fx` plus its own fields, `dur`: a tell drawn by `client/fx.js` |
| `grid` | `n`: tiles per side |
| `status` | `select`, `id`, `dur`, `data` |
| `hit` | see below |
| `expire` | `id`: end a status now, so it resolves together with other hits |
| `zone` | `name`, `shape`, `dur`, `delay`, `dmg`: ground that hurts once a second |
| `mark`, `rewind` | remember where everyone stands, and put them back there later |
| `call` | `fn(sim)`: for the rare thing data cannot say |
| `end` | finish the section |

If a new effect in `client/fx.js` uses a kind of material that is not there yet, add a sample to `warm()`, or the game will hitch the first time it appears.

The first time a browser opens a fight, it plays the first appearance of everything in it behind the loading cover, so graphics drivers finish their one-off work before the pull. `server/preview.js` picks those moments from two sample pulls, so new fights get this for free.

Leave out plain raidwides. If there is nothing to solve, it only costs practice time. `npm test` checks this.

Let failures play out as they would in the game: resolve the real AoE and let the damage and debuffs follow, rather than scripting a wipe. People learn the fight by seeing what went wrong.

A `hit` snapshots positions at the instant it fires.

- `shape` with no `select` is a fixed AoE. With `select`, a copy lands on each selected player. With neither, it hits everyone, and needs `inflict` to be worth including.
- `snap`: `n` centres a targeted `shape` on the floor tile the player stands in, on an n by n grid.
- `select`: `'all'`, `'sup'`, `'dps'`, `'aggro'`, a list of slots, `{ closest: n }`, `{ farthest: n }`, `{ status: id }`.
- `dmg` out of 100 HP, `others` for damage to people who are not the target, `tanks` for damage to any tank, `split: true` to share it.
- `kind`: `'phys'` or `'magic'`, tripled by the matching vulnerability. `pierce` ignores invulnerability.
- `inflict`: statuses applied. `inflictOthers`: extra statuses for people who are not the target. A status with `data: { dot }` hurts every 3s. `avoidable` adds Damage Down. `lightning` is tripled by Lightning Resistance Down. `charges` adds to an Electrical Condenser.
- `cone: { r, a }`: a cone from the boss, or from enemy `from`, at each selected player. `line` with `toTarget` ends at the target.
- `lock`: aim now, land this many seconds later.
- `select: { tether: id }`: whoever holds that tether. `falloff: { near, far, dmg }` makes the hit stronger up close.
- `nonTanks`: damage to anyone who is not a tank. `tankShare` is a tank's part of a `split` hit.
- `empty: { after, hit }`: a tower. If nobody stands in it, `hit` lands on everyone, once however many were missed.
  `min` is how many people it needs, and `because` in the inner hit goes into the KO message.
- `select: { closest: n, to }` or `{ farthest: n, to }` measures from an enemy's id or from a spot `[x, z]`.
- `knock: { from, d }` pushes away from an enemy or spot, `{ dir, d }` pushes everyone one way. A negative `d` draws in. Statuses marked `steady` in `shared/party.js`, and knockback immunity, stop it.
- `gaze`: only hits people looking at that enemy.
- `versus: { status: dmg }`: damage for people holding a status. `needs: status` kills anyone without it. `flip: [a, b]` swaps one status for the other on everyone hit.
- `element`: `'fire'` or `'water'`, tripled by a status whose `weakTo` names it.
- `pool: { name, r, dur }`: leaves burning ground where the target stood. People get 2.7s to step out.
- `telegraph: true` draws it on the floor beforehand. Without that it only shows with hidden hitboxes on.

## A strat

`lineup` is where everyone stands by default. `waymarks` places any of A to D and 1 to 4, such as `{ A: [-7.07, -7.07] }`. `steps` is a sorted list:

```js
{ id: 'hunt2', at: 21, by: 26.5, when: { huntRole: 'dps', huntBait: 'closest' }, frame: 'hunt2', spots: { T1: [-1, -3.4], ... } }
```

Bots use the latest step whose `at` has passed and whose `when` matches the pull. Set `at` after the tell appears, so bots do not know things early. `spots` is keyed by slot, or by the tags in `key` joined with `-`, such as `sup-short-3`. `uses` lists abilities to press at a time.

A spot can use a different frame from its step: `{ frame: 'tether', at: [...] }`.

`splits` are for groups that sort themselves out on the fly. `{ at, mark, frame, spots }` gives each player with that `mark` tag the spot that means the least walking, counting people as well as bots, and never changes it. Their number goes in `sim.places` for `tags` to use.

A step with `face: 'away'` turns bots away from the boss, for gazes.

`guide` is the text behind the Explain button, keyed by checkpoint id:

```js
guide: { weighing: { idea: '...', tells: ['...'], steps: [{ at, text, now: (vars) => '...' }], wrong: '...' } }
```

`now` is the answer for this pull. The pictures are not written by hand: `server/guide.js` runs the mechanic with bots on the same roll and takes a top-down picture at each step's `at`, so the explanation always matches what the strat really does. Set `at` to the moment of a hit to have the hit drawn.

A strat contains no code that runs during the fight, so one can be generated and swapped in.
