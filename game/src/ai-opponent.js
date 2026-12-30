// The Aurora skip: reads the house and calls a draw, guard, or takeout,
// then executes with human-like error in line, weight, and curl.

import { SHEET, PHYSICS, clamp } from './config.js';
import {
  powerToSpeed, speedToPower, expectedCurl, distanceToButton, isInHouse,
} from './physics.js';
import { houseStones } from './game-state.js';

function gauss(sigma) {
  // Box-Muller, one sample.
  const u = Math.max(1e-9, Math.random());
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sigma;
}

// Is the straight corridor from release to `target` blocked by a stone
// (a guard) that is not the target itself?
function lineBlocked(game, target) {
  const x0 = SHEET.releaseX;
  const y0 = 0;
  for (const stone of game.stones) {
    if (!stone.inPlay || stone === target) continue;
    if (stone.x <= x0 + 1 || stone.x >= target.x - 0.4) continue;
    const t = (stone.x - x0) / (target.x - x0);
    const lineY = y0 + (target.y - y0) * t;
    if (Math.abs(stone.y - lineY) < SHEET.stoneRadius * 1.7) return stone;
  }
  return null;
}

// Build a throw that arrives at (targetX, targetY) with `arrivalSpeed`
// left over (0 for a draw that stops there), aiming off for the curl.
function throwAt(targetX, targetY, arrivalSpeed, spin, env = null) {
  const dx = targetX - SHEET.releaseX;
  const travel = Math.hypot(dx, targetY);
  const friction = env ? env.friction : PHYSICS.friction;
  const speed = Math.sqrt(arrivalSpeed * arrivalSpeed +
    2 * friction * travel);
  const power = speedToPower(speed);
  const curl = expectedCurl(spin, power, env);
  const aimY = targetY - curl * (dx / Math.max(1, SHEET.houseX - SHEET.releaseX));
  const angle = Math.atan2(aimY, dx);
  return { angle, power, spin };
}

export function planAiShot(game) {
  const inHouse = houseStones(game);
  const shotStone = inHouse[0] || null;
  const aiCounting = shotStone && shotStone.team === 'aurora';
  const oppCounting = shotStone && shotStone.team === 'amber';
  const stonesLeft = 6 - game.thrown.aurora;
  const lastStone = stonesLeft === 1;
  let plan;

  if (oppCounting && distanceToButton(shotStone) < 2.3 &&
      !lineBlocked(game, shotStone) && Math.random() < 0.85) {
    // Takeout: hit the shot stone square with weight to spare.
    const spin = (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.3);
    plan = {
      kind: 'takeout',
      label: 'Aurora calls the takeout.',
      sweep: false,
      ...throwAt(shotStone.x, shotStone.y, 3.4, spin, game.ice),
    };
  } else if (aiCounting && !lastStone && Math.random() < 0.65) {
    // Guard the counting stone: stop in front of the house, on its line.
    const guardY = clamp(shotStone.y * 0.85, -2.4, 2.4);
    const spin = guardY >= 0 ? 0.5 : -0.5;
    plan = {
      kind: 'guard',
      label: 'Aurora puts up a guard.',
      sweep: Math.random() < 0.6,
      ...throwAt(SHEET.farHogX - 1.1, guardY, 0, spin, game.ice),
    };
  } else {
    // Draw: to the button, or tucked beside/behind an opponent stone.
    let targetX = SHEET.houseX;
    let targetY = 0;
    if (oppCounting) {
      targetX = shotStone.x + 0.55;
      targetY = shotStone.y + (shotStone.y >= 0 ? -0.85 : 0.85);
    } else if (aiCounting) {
      targetY = shotStone.y >= 0 ? -1.1 : 1.1;
      targetX = SHEET.houseX - 0.4;
    }
    targetY = clamp(targetY, -2.2, 2.2);
    const spin = (targetY >= 0 ? 1 : -1) * (0.45 + Math.random() * 0.35) *
      (Math.random() < 0.85 ? 1 : -1);
    plan = {
      kind: 'draw',
      label: oppCounting ? 'Aurora draws around it.' : 'Aurora draws to the button.',
      sweep: Math.random() < 0.75,
      ...throwAt(targetX, targetY, 0, spin, game.ice),
    };
  }

  // Sweeping carries the stone farther, so a swept draw/guard is thrown
  // lighter to land on the same spot.
  if (plan.sweep) {
    plan.power = speedToPower(powerToSpeed(plan.power) * 0.91);
  }

  // Human-like execution error, scaled by difficulty: Casual sprays it,
  // Championship is metronomic.
  const err = game.ice ? game.ice.aiErrorScale : 1;
  plan.angle += gauss(0.0055 * err);
  plan.power = clamp(plan.power + gauss(1.5 * err), 5, 98);
  plan.spin = clamp(plan.spin + gauss(0.08 * err), -1, 1);
  return plan;
}

// A short tactical line for the side panel, from the player's view.
export function shotCallForPlayer(game) {
  const inHouse = houseStones(game);
  const shot = inHouse[0];
  if (!shot) return 'Empty house — draw to the button and set the end up.';
  if (shot.team === 'amber') {
    return inHouse.length > 1 && inHouse[1].team === 'amber'
      ? 'You are counting two. Guard them, or draw a third.'
      : 'You hold shot stone. A guard in front protects it.';
  }
  const guard = game.stones.find((s) => s.inPlay && s.team === 'aurora' &&
    s.x >= SHEET.guardZoneX && s.x <= SHEET.houseFrontX && Math.abs(s.y) < 2.2);
  if (guard) return 'Aurora is guarding. Curl around it, or peel the guard away.';
  return isInHouse(shot) && distanceToButton(shot) < 1.0
    ? 'Aurora sits on the button. Takeout weight, hit it square.'
    : 'Aurora counts one. Draw closer, or take it out.';
}
