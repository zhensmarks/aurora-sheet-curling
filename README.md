# Aurora Sheet Curling — Shot Tracer, Button Challenge & Broadcast Scorebug

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/zhensmarks/aurora-sheet-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/zhensmarks/aurora-sheet-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Entered in the make.fun bounty [Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125).

A complete top-down curling game under the northern lights, with a
**campaign ladder of six named rival skips**, **ice that changes every
end**, a broadcast **house cam** that measures the shot stone live, a
glowing **shot tracer** that shows where your delivery will rest, a TV
**scorebug** lower-third, and a solo **Button Challenge** accuracy
mode. You skip Amber; the hammer (last stone) passes to the team that
did not score, and a blank end keeps it.

## Shot tracer & broadcast presentation

Aiming draws a tracer ribbon down the predicted curling line — energy
flowing toward the house, chevrons marking the curl — ending in a
translucent **ghost stone** where this weight and line would rest,
tagged with its distance to the button (or a CONTACT burst on the
target stone for takeouts). A broadcast **scorebug** sits over the
bottom stand like a TV graphic: LIVE tag, both scores, end, hammer and
ice condition, immune to camera shake and last-stone zoom. The ice
itself is polished: aurora curtains shimmer in reflection streaks
across the sheet, stones cast team-tinted reflections, floodlight
pools rake in from both ends, fast stones streak a motion ribbon, and
scores burst aurora rays and ice-crystal confetti over the house.

## Button Challenge

Press **B** (or the ladder-screen button) for a solo accuracy game:
six stones, two rival guards pre-placed in front of the house, no
opponent turns. Every stone still in play scores by resting distance
to the button — **25** on the button, **15** four-foot, **8**
eight-foot, **4** in the house, **1** guard — with Bronze/Silver/Gold/
Aurora medals at 25/40/60/90 and a personal best saved on the device.
Thread draws between the guards, freeze onto them, or peel them away;
the challenge scorebug tracks your tally and medal pace live.

## Campaign ladder

Beat each skip to unlock the next — progress saves in `localStorage`:

1. **Mina, the Draw Master** — paints the button, rarely hits (4 ends · 6 stones)
2. **Bram, the Guardwall** — builds a wall of guards and hides behind it (4 · 6)
3. **Kaito, the Hammer** — aggressive takeouts on anything that counts (4 · 8)
4. **Solveig, the Freezer** — freezes onto your shot stone, raises her own guards (8 · 6)
5. **Viktor, the Surgeon of Ends** — all-round tactician: guards, peels, freezes, blanks (8 · 8)
6. **Auralis, Aurora Champion** — championship precision on keen ice (8 · 8)

Each rival really calls the game their own way: the AI reads the house, the
score, the hammer and stones remaining, then chooses between draw, guard,
takeout, **freeze, raise and peel** with style weights per skip, executing
with that skip's own precision. Match length is yours to set on the ladder
screen — **4 or 8 ends, 6 or 8 stones per end** — or play a quick match
against Aurora.

## Changing ice

Every end announces a new named ice condition, and it truly changes the
physics for both skips: **Keen & Glassy** (fast, stones run long),
**Heavy Frost** (slow and grippy), **Big Curl Night** (curl bites hard),
**Patchy Frost** (pale frost ovals on the sheet grab your stone — sweep
through them), **Straight & Slow**, and the slick **Aurora Run**. The aim
preview, the rival's weight calls and your sweep all play on the same ice.

## Play

Open `game/index.html` in a browser — it plays offline, no build step, no
network requests. Or serve the folder with any static file server.

- **Mouse** aims, with the **shot tracer** ribbon predicting the curling
  path to a ghost stone at the resting point (distance to the button
  tagged) and an automatic **shot callout** (Draw / Guard / Takeout /
  Freeze — or a warning when the free guard zone protects your target).
- **Hold and release** mouse (or Space) to set the weight: the meter marks
  guard, draw and takeout zones.
- **A/D** or **Q/E** (or the on-screen curl buttons) sets the curl; arrow
  keys fine-aim.
- **Hold mouse/Space while your stone slides** to sweep: the brush scrubs the
  ice ahead of the stone, cutting friction, straightening the curl and leaving
  a glossy trail.
- **Touch** works too: drag to aim, lift to lock the line, then press-and-hold
  to charge and release to throw; hold while the stone slides to sweep.
- **Difficulty — Casual / Club / Championship** scales the ice and how
  precisely the rival skip executes, on top of the end's ice condition.
- **L** campaign ladder, **B** Button Challenge, **H** help and rules,
  **M** mute, **+/-** volume, **R** rematch.
- **C** toggles the **house cam**: a picture-in-picture close-up of the
  house with the shot stone ringed and measured — distance to the button
  and how far it leads the opponent's best, updated every stone.
- **V** replays the last delivery as a translucent **ghost stone** on its
  dashed path while the next skip aims (it also runs automatically after
  every shot). Counting stones are measured on the sheet at the end of
  each end, and the crowd in the stands — team hats, string lights,
  floodlight cones — bounces and throws its arms up on takeouts and
  scores.

Only the team closest to the button scores, one point per stone closer than
the opponent's best. Stones that stop short of the guard zone are hogged and
removed. The **free guard zone** is in force for the first four deliveries of
each end: knock an opponent guard out of the amber zone and the stones are
restored and your stone is removed instead. The last stone of an end gets
the full treatment — the camera eases in on the house and time slows as it
arrives. Match stats and a shot-by-shot history run in the side panel.

Hard contact has weight: ice crystals pull in before the hit, then a white
flash, expanding shockwave rings, curling ice spray, frost-crack residue
that melts away, a beat of hit-stop and a measured camera shake (canvas
only — the scoreboard never moves).

## How it is built

Plain ES modules, one job per file under `game/src/`: `campaign.js` (rival
skips, ladder progress), `challenge.js` (Button Challenge ring scoring,
medal tiers, saved best), `scorebug.js` (broadcast lower-third),
`ice-conditions.js` (changing ice, frost patches),
`physics.js` (friction, curl that bites as the stone slows, frost-patch grab,
elastic collisions), `game-state.js` (ends, hammer, scoring),
`ai-opponent.js` (draw/guard/takeout/freeze/raise/peel by situation and
rival style), sheet and stone rendering (procedural pebbled ice with
polished lanes, frost patches, aurora curtain reflection streaks,
floodlight pools, stone reflections, shot tracer with ghost rest,
speed ribbon, celebration rays and confetti, distance fog, brush
trails, impact FX), synthesized WebAudio sound (rumble, clack, brush,
chime, layered wind/crowd/aurora-pad ambience with volume control),
the DOM scoreboard, input, and screenshot scenes. `main.ts` hands the entry in: it copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
vendored make.fun library.

MIT licensed.
