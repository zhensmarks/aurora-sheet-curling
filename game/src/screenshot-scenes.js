// Deterministic showcase scenes for screenshots (?shot=cover|aim|sweep|
// house). Each one builds a real mid-game state with the normal game
// objects and renderer — stones in the house for both teams, a swept
// trail on the ice, and a populated scoreboard — then holds it still
// while the aurora and snow keep breathing.

import { SHEET, DIFFICULTIES } from './config.js';
import { rivalById } from './campaign.js';
import { iceConditionById, buildIceEnv } from './ice-conditions.js';
import { makeStone } from './game-state.js';

function place(game, team, x, y, rotation = 0) {
  const stone = makeStone(team, x, y);
  stone.rotation = rotation;
  game.stones.push(stone);
  return stone;
}

// A glossy brush trail following a gentle curling line into the house.
function sweptTrail(game, fromX, toX, baseY, curlAmount) {
  const points = [];
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push({
      x: fromX + (toX - fromX) * t,
      y: baseY + Math.sin(t * Math.PI * 0.62) * curlAmount * t,
    });
  }
  game.trails.push({ points, alpha: 0.95, persistent: true });
}

function sprayBurst(game, x, y) {
  // Fixed pseudo-random spray so the frame is identical every load.
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2 + (i % 5) * 0.21;
    const dist = 0.18 + (i % 7) * 0.09;
    game.particles.push({
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist * 0.8,
      vx: 0, vy: 0,
      life: 0.8, maxLife: 1,
      size: 1.2 + (i % 4) * 0.7,
      kind: 'spray',
    });
  }
}

// Replay ghost frozen mid-delivery: dashed path + translucent stone.
function replayGhost(game, team, fromX, toX, baseY, curlAmount) {
  const points = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push({
      x: fromX + (toX - fromX) * t,
      y: baseY + Math.sin(t * Math.PI * 0.62) * curlAmount * t,
      t: t * 4,
    });
  }
  game.ghost = {
    points, team, t: 2.6, duration: 4,
    point: points[Math.floor(steps * 0.65)],
  };
}

// A believable mid-end position: guards up, both teams in the house.
function midEndPosition(game) {
  place(game, 'aurora', 21.4, -0.7, 0.6);            // centre guard (FGZ)
  place(game, 'amber', 22.1, 1.6, 2.1);              // corner guard (FGZ)
  place(game, 'aurora', SHEET.houseX - 0.35, 1.05, 1.2);
  place(game, 'amber', SHEET.houseX + 0.5, -0.95, 2.8);
  place(game, 'amber', SHEET.houseX - 1.35, -1.25, 0.3);
  place(game, 'aurora', SHEET.houseX + 1.55, 1.15, 1.9);
  place(game, 'amber', SHEET.houseX + 0.15, 1.7, 2.4);
}

function baseScene(game) {
  game.phase = 'shot';
  game.mode = 'campaign';
  game.rival = rivalById('solveig');
  game.endsTotal = 8;
  game.stonesPerEnd = 8;
  game.end = 5;
  game.hammer = 'aurora';
  game.scores = { amber: [2, 0, 1, 0], aurora: [0, 1, 0, 2] };
  game.thrown = { amber: 5, aurora: 5 };
  game.spin = 0.6;
  game.power = 0;
  game.difficulty = 'club';
  game.iceSeed = 3;
  game.iceCondition = iceConditionById('patchy');
  game.ice = buildIceEnv(DIFFICULTIES.club, game.iceCondition, game.iceSeed, game.end);
  game.stats = {
    amber: { shots: 8, inHouse: 4, guards: 2, takeouts: 1, hogged: 0 },
    aurora: { shots: 8, inHouse: 3, guards: 2, takeouts: 2, hogged: 1 },
  };
  game.history = [
    'E5 Solveig — Freeze', 'E5 Amber — Draw in', 'E5 Solveig — Raise',
    'E5 Amber — Guard', 'E5 Solveig — Draw in',
  ];
}

export function applyScreenshotScene(game, name) {
  game.shotMode = name;
  baseScene(game);

  if (name === 'cover') {
    game.coverTitle = true;
    game.power = 51;
    game.thrown = { amber: 6, aurora: 6 };
    midEndPosition(game);
    place(game, 'amber', 14.6, 0.55, 0.9);           // stone on its way in
    sweptTrail(game, 8.5, 14.4, -0.15, 0.75);
    game.activeStone = game.stones[game.stones.length - 1];
    game.sweeping = true;
    game.brush.y = 0.75;
    sprayBurst(game, 15.5, 0.8);
    replayGhost(game, 'aurora', 4.5, 24.9, 1.9, -0.85);
    game.crowd = 0.85;
    game.celebrate = 0.9;
    game.shotType = 'DRAW';
    game.feedback = 'Sweep through the frost — Amber draws for two vs Solveig.';
    game.hint = 'Hold mouse or Space while a stone slides to sweep.';
    game.shotCall = 'Solveig the Freezer holds the hammer. Amber needs shot stone.';
  } else if (name === 'campaign') {
    game.rival = rivalById('kaito');
    game.iceCondition = iceConditionById('big-curl');
    game.ice = buildIceEnv(DIFFICULTIES.club, game.iceCondition, game.iceSeed, game.end);
    midEndPosition(game);
    sweptTrail(game, 9.5, 21.5, -1.2, 0.8);
    game.feedback = 'Campaign ladder — Kaito the Hammer is next.';
    game.hint = 'Beat each skip to unlock the next.';
    game.shotCall = 'Kaito hits everything that counts.';
    game.history = [
      'E4 Amber — Draw in', 'E4 Bram — Guard', 'E4 Amber — Takeout',
      'E4 Bram — Draw in', 'E4 Amber — Draw in',
    ];
  } else if (name === 'aim') {
    game.rival = rivalById('kaito');
    game.iceCondition = iceConditionById('big-curl');
    game.ice = buildIceEnv(DIFFICULTIES.club, game.iceCondition, game.iceSeed, game.end);
    midEndPosition(game);
    sweptTrail(game, 15.5, 24.6, 1.9, -0.55);        // last shot's trail
    const stone = place(game, 'amber', SHEET.releaseX, 0, 0.4);
    game.activeStone = stone;
    game.aimAngle = Math.atan2(0.9, SHEET.houseX - SHEET.releaseX);
    game.spin = -0.6;
    game.power = 53;
    game.history = [
      'E5 Kaito — Takeout', 'E5 Amber — Guard', 'E5 Kaito — Draw in',
      'E5 Amber — Draw in', 'E5 Kaito — Guard',
    ];
    replayGhost(game, 'aurora', 4.5, 25.4, -1.7, 0.8);
    game.crowd = 0.4;
    game.feedback = 'Draw weight, curling up — thread it between the guards.';
    game.hint = 'Mouse aims · A/D sets curl · hold and release to throw.';
    game.shotCall = 'Kaito counts one. Draw closer, or take it out.';
  } else if (name === 'sweep') {
    game.thrown = { amber: 6, aurora: 6 };
    midEndPosition(game);
    const stone = place(game, 'amber', 20.62, -0.32, 1.1);
    game.activeStone = stone;
    game.sweeping = true;
    game.brush.y = 0.62;
    sweptTrail(game, 7.8, 20.5, -0.5, 0.35);
    sprayBurst(game, 21.05, -0.55);
    game.power = 51;
    game.shotType = 'PEEL THE GUARD';
    // Impact peak frozen mid-collision: flash, shockwave, frost residue.
    game.fx.push(
      { kind: 'flash', x: 21.05, y: -0.55, age: 0.03, life: 0.16, strength: 3.4 },
      { kind: 'ring', x: 21.05, y: -0.55, age: 0.16, life: 0.55, strength: 3.4 },
      { kind: 'ring', x: 21.05, y: -0.55, age: 0.07, life: 0.7, strength: 2.4 },
      { kind: 'residue', x: 21.05, y: -0.55, age: 0.25, life: 3.2, strength: 3.4, seed: 424242, angle: 0.2 },
    );
    sprayBurst(game, 21.05, -0.55);
    game.feedback = 'Contact! Amber peels Solveig\u2019s guard — sweep the roll.';
    game.hint = 'Sweeping cuts friction and straightens the curl.';
    game.shotCall = 'This draw has to reach the four-foot.';
  } else if (name === 'house') {
    game.thrown = { amber: 7, aurora: 8 };
    game.hammer = 'amber';
    game.scores = { amber: [2, 0, 1, 0, 2, 0, 1], aurora: [0, 1, 0, 2, 0, 1, 0] };
    game.end = 8;
    game.iceCondition = iceConditionById('aurora-run');
    game.ice = buildIceEnv(DIFFICULTIES.club, game.iceCondition, game.iceSeed, game.end);
    place(game, 'aurora', 21.4, -0.7, 0.6);
    place(game, 'amber', SHEET.houseX - 0.35, 0.42, 1.4);   // shot stone
    place(game, 'amber', SHEET.houseX + 0.72, -0.55, 2.6);  // second counter
    place(game, 'aurora', SHEET.houseX - 1.5, -1.05, 0.2);
    place(game, 'amber', SHEET.houseX + 1.6, 1.25, 2.0);
    place(game, 'aurora', SHEET.houseX + 0.2, 1.95, 1.1);
    place(game, 'aurora', SHEET.houseX - 2.15, 0.9, 2.9);
    sweptTrail(game, 16.5, 24.4, -1.15, 0.8);
    const last = place(game, 'amber', 24.15, -0.55, 0.7);
    game.activeStone = last;
    game.sweeping = true;
    game.brush.y = -0.95;
    game.lastStone = true;
    game.drama = 1;
    game.cameraZoom = 1.11;
    game.crowd = 1;
    game.shotType = 'DRAW';
    game.power = 51;
    game.feedback = 'Last stone of end 8 sliding for two — hold the line!';
    game.hint = 'Slow motion at the house. Hold to sweep.';
    game.shotCall = 'Amber needs this inside Solveig\u2019s best to score two and take the rung.';
  } else if (name === 'challenge') {
    // Button Challenge mid-run: guards up, three scoring stones down,
    // fourth stone on the tracer, challenge scorebug live.
    game.mode = 'challenge';
    game.rival = null;
    game.endsTotal = 1;
    game.stonesPerEnd = 6;
    game.end = 1;
    game.scores = { amber: [], aurora: [] };
    game.thrown = { amber: 3, aurora: 6 };
    game.challengeBest = 58;
    game.iceCondition = iceConditionById('aurora-run');
    game.ice = buildIceEnv(DIFFICULTIES.club, game.iceCondition, game.iceSeed, game.end);
    place(game, 'aurora', 21.5, -0.85, 0.7);         // pre-placed guard
    place(game, 'aurora', 22.35, 1.35, 2.2);         // pre-placed guard
    place(game, 'amber', SHEET.houseX + 0.25, 0.28, 1.4);  // 25 pts
    place(game, 'amber', SHEET.houseX + 0.95, -0.85, 2.6); // 8 pts
    place(game, 'amber', SHEET.houseX - 0.9, 1.35, 0.3);   // 8 pts
    sweptTrail(game, 9.5, 24.9, -0.4, 0.55);
    const stone = place(game, 'amber', SHEET.releaseX, 0, 0.4);
    game.activeStone = stone;
    game.aimAngle = Math.atan2(0.05, SHEET.houseX - SHEET.releaseX);
    game.spin = 0.45;
    game.power = 48;
    game.crowd = 0.55;
    game.celebrate = 0.35;
    game.shotType = 'DRAW';
    game.history = [
      'Challenge — Draw in', 'Challenge — Draw in', 'Challenge — Draw in',
    ];
    game.feedback = 'Button Challenge — 41 pts on the ice, Silver pace. Gold at 60.';
    game.hint = 'Stone 4 of 6 · button 25 · four-foot 15 · eight-foot 8.';
    game.shotCall = 'Challenge stone 4/6 · 41 pts · Gold at 60';
  } else if (name.startsWith('impact')) {
    game.thrown = { amber: 4, aurora: 4 };
    place(game, 'aurora', 24.9, 0.35, 1.2);
    place(game, 'amber', SHEET.houseX + 0.5, -0.95, 2.8);
    place(game, 'aurora', 21.4, -0.7, 0.6);
    const stone = place(game, 'amber', 24.12, 0.22, 0.9);
    game.activeStone = stone;
    game.shotType = 'TAKEOUT';
    game.power = 74;
    if (name === 'impact-before') {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        game.particles.push({
          x: 24.5 + Math.cos(a) * 0.75, y: 0.3 + Math.sin(a) * 0.6,
          vx: 0, vy: 0, life: 0.2, maxLife: 0.22,
          size: 1.4 + (i % 3), kind: 'pull',
        });
      }
      game.feedback = 'Takeout weight — contact coming.';
    } else if (name === 'impact') {
      game.fx.push(
        { kind: 'flash', x: 24.5, y: 0.3, age: 0.02, life: 0.16, strength: 3.8 },
        { kind: 'ring', x: 24.5, y: 0.3, age: 0.14, life: 0.55, strength: 3.8 },
        { kind: 'residue', x: 24.5, y: 0.3, age: 0.2, life: 3.2, strength: 3.8, seed: 777001, angle: 0.1 },
      );
      sprayBurst(game, 24.5, 0.3);
      game.feedback = 'Impact! Aurora\u2019s stone is on its way out.';
    } else {
      game.fx.push(
        { kind: 'residue', x: 24.5, y: 0.3, age: 1.6, life: 3.2, strength: 3.8, seed: 777001, angle: 0.1 },
        { kind: 'ring', x: 24.5, y: 0.3, age: 0.5, life: 0.55, strength: 2.0 },
      );
      game.feedback = 'Frost residue marks the hit as stones roll clear.';
    }
    game.hint = 'Hit-stop, shockwave and frost on every hard contact.';
    game.shotCall = 'Takeout called on the shot stone.';
  }
  return game;
}
