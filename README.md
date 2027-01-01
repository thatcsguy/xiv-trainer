# XIV Trainer

A browser trainer for FFXIV encounters. A server runs the fight for up to 8 players, and bots that follow a written strat fill every empty slot.

Encounters so far:

- **M4S, Wicked Thunder**: from the pull up to (not including) Ion Cluster.
- **DSR, Strength of the Ward**: from the first castbar through the tower soaks.
- **The Long Vigil (Savage)**: an original four-fight tier made for this trainer. V1S The Lamplighter, V2S The Undertow, V3S Justicars Verity and Censure, V4S Nocturne, the Unsleeping. Four central mechanics each. [How it was designed](docs/the-long-vigil.md).

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm start
```

Open http://localhost:3000 and press **Pull**. You start as Ranged 1; change slot in Settings. Pick the encounter with **Fight** next to the Pull button; it changes for everyone connected. `FIGHT=dsr-strength npm start` starts on that one.

**Duty list** has every fight and every major mechanic as a button. In The Long Vigil, a mechanic you pick on its own stops when it is over. Untick **Only this** to play on from there.

**Explain** (The Long Vigil only) pauses the pull and shows what the current mechanic is, what to look for, and where everyone goes, with pictures drawn from the pattern you are in. After a pull, **Same pattern again** repeats that exact roll. Pausing pauses it for everyone connected.

To let others on your network join, start it with `HOST=0.0.0.0` (PowerShell: `$env:HOST="0.0.0.0"; npm start`) and have them open `http://<your-ip>:3000`. Anyone who can reach that address can join, pull and reset.

## Controls

Defaults below. Everything except the sticks and mouse camera can be rebound under Settings > Keybinds, with two keyboard or mouse bindings and one controller binding each. Shift, Ctrl, Alt, LT and RT combinations work.

| Action | Keyboard and mouse | Controller |
| --- | --- | --- |
| Move (legacy, relative to camera) | WASD | Left stick |
| Turn camera (cursor hides while held) | Drag with either mouse button, or left and right arrows | Right stick |
| Run forward | Hold both mouse buttons | |
| Zoom | Wheel, PgUp / PgDn | D-pad up / down |
| Jump | Space | A / Cross |
| Action bar | 1 to 5 | X, B, Y, RB, RT |
| Target party member | F1 to F8, Tab for next, or click the party list | LB / L1 |
| Pull / reset | Enter / Backspace | Menu / View |
| Explain this mechanic | K | Left stick click |
| Duty list | U | Right stick click |
| Show hidden hitboxes | H | |
| Show my spot in the strat | G | |
| Edit screen layout | L | |

In layout mode, drag any panel, scroll over it to resize, and use the arrow keys to nudge. The action bar can be one row, two rows or a column. Keybinds and layout are saved in your browser.

A KO is announced with its cause, and the player stays in as a ghost: they can keep moving, still get targeted, and still count for stacks. The list of KOs comes up at the end.

## Layout

| Path | What it is |
| --- | --- |
| `fights/m4s/fight.js` | The encounter: random rolls, timeline, sizes, damage |
| `fights/m4s/strat-pf.js` | The strat the bots follow, as data |
| `fights/dsr-strength/` | The same two files for Strength of the Ward |
| `fights/vigil/` | The Long Vigil: `v1.js` to `v4.js` are the fights, `v1-strat.js` to `v4-strat.js` the strats and explanations, `lib.js` what they share |
| `fights/index.js` | The list of encounters |
| `server/` | Fight engine, bots, web server |
| `shared/` | Shapes, party slots, movement abilities |
| `client/` | three.js client |
| `tools/blender/build_boss.py` | Generates `client/assets/boss.glb` (`pip install bpy`) |
| `tools/blender/build_knights.py` | Generates `client/assets/knights.glb`: Thordan and his knights |
| `docs/the-long-vigil.md` | The design of the original tier, and what it was based on |
| `docs/authoring.md` | How to write a fight or a strat |
| `docs/m4s-accuracy.md`, `docs/dsr-strength-accuracy.md` | What is sourced and what is estimated |

`npm test` runs the bots through hundreds of random pulls of each encounter plus the engine tests.
