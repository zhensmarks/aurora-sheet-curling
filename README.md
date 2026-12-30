# Aurora Sheet Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/zhensmarks/aurora-sheet-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/zhensmarks/aurora-sheet-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Entered in the make.fun bounty [Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125).

Four ends under the northern lights: a complete top-down curling game in the
browser. You skip Amber against the Aurora AI over 4 ends, 6 stones a team per
end, with the hammer (last stone) passing to the team that did not score.

## Play

Open `game/index.html` in a browser — it plays offline, no build step, no
network requests. Or serve the folder with any static file server.

- **Mouse** aims, with a dotted predicted curl path to the resting point and
  an automatic **shot callout** (Draw / Guard / Takeout / Freeze — or a
  warning when the free guard zone protects your target).
- **Hold and release** mouse (or Space) to set the weight: the meter marks
  guard, draw and takeout zones.
- **A/D** or **Q/E** (or the on-screen curl buttons) sets the curl; arrow
  keys fine-aim.
- **Hold mouse/Space while your stone slides** to sweep: the brush scrubs the
  ice ahead of the stone, cutting friction, straightening the curl and leaving
  a glossy trail.
- **Touch** works too: drag to aim, lift to lock the line, then press-and-hold
  to charge and release to throw; hold while the stone slides to sweep.
- **Difficulty — Casual / Club / Championship** changes the ice itself
  (friction and how hard the curl bites) and how precisely the Aurora skip
  executes. Switch any time; it applies from the next throw.
- **H** help and rules, **M** mute, **R** restart.

Draws, guards and takeouts all matter: only the team closest to the button
scores, one point per stone closer than the opponent's best. Stones that stop
short of the guard zone are hogged and removed. The **free guard zone** is in
force for the first four deliveries of each end: knock an opponent guard out
of the amber zone and the stones are restored and your stone is removed
instead. The last stone of an end gets the full treatment — the camera eases
in on the house and time slows as it arrives. Match stats and a shot-by-shot
history run in the side panel.

Hard contact has weight now: ice crystals pull in before the hit, then a
white flash, expanding shockwave rings, curling ice spray, frost-crack
residue that melts away, a beat of hit-stop and a measured camera shake
(canvas only — the scoreboard never moves).

## How it is built

Plain ES modules, one job per file under `game/src/`: physics (friction, curl
that bites as the stone slows, elastic collisions), game state (ends, hammer,
scoring), the AI skip (draw/guard/takeout by situation), sheet and stone
rendering (procedural pebbled ice, animated aurora reflections, distance fog,
a breathing light pool over the house, brush trails, impact FX),
synthesized WebAudio sound (rumble, clack, brush, chime, wind), the DOM
scoreboard, and input. `main.ts` hands the entry in: it copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
vendored make.fun library.

MIT licensed.
