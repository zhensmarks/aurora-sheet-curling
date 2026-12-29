// Deterministic showcase scenes for screenshots (?shot=cover|aim|sweep|
// house). Each one builds a real mid-game state with the normal game
// objects and renderer — stones in the house for both teams, a swept
// trail on the ice, and a populated scoreboard — then holds it still
// while the aurora and snow keep breathing.

import { SHEET } from './config.js';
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

// A believable mid-end position: guards up, both teams in the house.
function midEndPosition(game) {
  place(game, 'aurora', 20.9, -0.7, 0.6);            // centre guard
  place(game, 'amber', 21.6, 1.5, 2.1);              // corner guard
  place(game, 'aurora', SHEET.houseX - 0.35, 1.05, 1.2);
  place(game, 'amber', SHEET.houseX + 0.5, -0.95, 2.8);
  place(game, 'amber', SHEET.houseX - 1.35, -1.25, 0.3);
  place(game, 'aurora', SHEET.houseX + 1.55, 1.15, 1.9);
  place(game, 'amber', SHEET.houseX + 0.15, 1.7, 2.4);
}

function baseScene(game) {
  game.phase = 'shot';
  game.end = 3;
  game.hammer = 'aurora';
  game.scores = { amber: [2, 0], aurora: [0, 1] };
  game.thrown = { amber: 4, aurora: 4 };
  game.spin = 0.6;
  game.power = 0;
}

export function applyScreenshotScene(game, name) {
  game.shotMode = name;
  baseScene(game);

  if (name === 'cover') {
    game.coverTitle = true;
    game.power = 51;
    game.thrown = { amber: 5, aurora: 4 };
    midEndPosition(game);
    place(game, 'amber', 14.6, 0.55, 0.9);           // stone on its way in
    sweptTrail(game, 8.5, 14.4, -0.15, 0.75);
    game.activeStone = game.stones[game.stones.length - 1];
    game.sweeping = true;
    game.brush.y = 0.75;
    sprayBurst(game, 15.5, 0.8);
    game.feedback = 'Sweep it home — Amber is drawing for two.';
    game.hint = 'Hold mouse or Space while a stone slides to sweep.';
    game.shotCall = 'Aurora holds the hammer. Amber needs shot stone.';
  } else if (name === 'aim') {
    midEndPosition(game);
    sweptTrail(game, 15.5, 24.6, 1.9, -0.55);        // last shot's trail
    const stone = place(game, 'amber', SHEET.releaseX, 0, 0.4);
    game.activeStone = stone;
    game.aimAngle = Math.atan2(0.55, SHEET.houseX - SHEET.releaseX);
    game.spin = -0.6;
    game.power = 52;
    game.feedback = 'Draw weight, curling up — thread it between the guards.';
    game.hint = 'Mouse aims · A/D sets curl · hold and release to throw.';
    game.shotCall = 'Aurora counts one. Draw closer, or take it out.';
  } else if (name === 'sweep') {
    game.thrown = { amber: 5, aurora: 4 };
    midEndPosition(game);
    const stone = place(game, 'amber', 17.8, 0.35, 1.1);
    game.activeStone = stone;
    game.sweeping = true;
    game.brush.y = 0.55;
    sweptTrail(game, 7.8, 17.7, -0.5, 0.95);
    sprayBurst(game, 18.7, 0.6);
    game.power = 51;
    game.feedback = 'Hard sweeping — holding the line past the guard.';
    game.hint = 'Sweeping cuts friction and straightens the curl.';
    game.shotCall = 'This draw has to reach the four-foot.';
  } else if (name === 'house') {
    game.thrown = { amber: 6, aurora: 6 };
    game.scores = { amber: [2, 0, 2], aurora: [0, 1, 0] };
    place(game, 'aurora', 20.9, -0.7, 0.6);
    place(game, 'amber', SHEET.houseX - 0.35, 0.42, 1.4);   // shot stone
    place(game, 'amber', SHEET.houseX + 0.72, -0.55, 2.6);  // second counter
    place(game, 'aurora', SHEET.houseX - 1.5, -1.05, 0.2);
    place(game, 'amber', SHEET.houseX + 1.6, 1.25, 2.0);
    place(game, 'aurora', SHEET.houseX + 0.2, 1.95, 1.1);
    place(game, 'aurora', SHEET.houseX - 2.15, 0.9, 2.9);
    sweptTrail(game, 16.5, 25.2, -1.15, 0.8);
    game.highlightScoring = true;
    game.banner = {
      title: 'Amber scores 2',
      sub: 'End 3 complete — Aurora takes the hammer',
    };
    game.feedback = 'Two counters in the house. Amber steals the end.';
    game.hint = 'Only the closest team scores.';
    game.shotCall = 'Amber leads 4–1 with one end to play.';
  }
  return game;
}
