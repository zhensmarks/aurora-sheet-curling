// The rival skip: reads the house, the score, the hammer and the ice,
// then calls a draw, guard, takeout, freeze, raise or peel in the style
// of whichever campaign skip is on the sheet (Mina paints draws, Bram
// walls up, Kaito hits everything, Solveig freezes and raises...).
// Execution error scales with difficulty and the rival's own precision.

import { SHEET, PHYSICS, clamp } from './config.js';
import {
  powerToSpeed, speedToPower, expectedCurl, distanceToButton, isInHouse,
} from './physics.js';
import { houseStones, totalScore, isInFreeGuardZone } from './game-state.js';

function gauss(sigma) {
  const u = Math.max(1e-9, Math.random());
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sigma;
}

function rivalName(game) {
  return game.rival ? game.rival.name : 'Aurora';
}

function styleWeights(game) {
  return game.rival ? game.rival.weights
    : { takeout: 0.7, guard: 0.65, draw: 0.8, freeze: 0.5, raise: 0.5 };
}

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

function drawPlan(game, targetX, targetY, label, kind = 'draw') {
  targetY = clamp(targetY, -2.4, 2.4);
  const spin = (targetY >= 0 ? 1 : -1) * (0.45 + Math.random() * 0.35) *
    (Math.random() < 0.85 ? 1 : -1);
  return {
    kind, label, sweep: Math.random() < 0.75,
    ...throwAt(targetX, targetY, 0, spin, game.ice),
  };
}

export function planAiShot(game) {
  const name = rivalName(game);
  const w = styleWeights(game);
  const inHouse = houseStones(game);
  const shotStone = inHouse[0] || null;
  const aiCounting = shotStone && shotStone.team === 'aurora';
  const oppCounting = shotStone && shotStone.team === 'amber';
  const countingFor = (team) => {
    let n = 0;
    for (const s of inHouse) { if (s.team === team) n++; else break; }
    return n;
  };
  const aiCount = aiCounting ? countingFor('aurora') : 0;
  const oppCount = oppCounting ? countingFor('amber') : 0;
  const stonesLeft = game.stonesPerEnd - game.thrown.aurora;
  const lastStone = stonesLeft === 1;
  const scoreDiff = totalScore(game, 'aurora') - totalScore(game, 'amber');
  const endsLeft = game.endsTotal - game.end;
  const desperate = scoreDiff < 0 && endsLeft <= 1;
  const protecting = scoreDiff > 0 && endsLeft <= 1;
  const delivered = game.thrown.amber + game.thrown.aurora;
  const ownGuard = game.stones.find((s) => s.team === 'aurora' &&
    isInFreeGuardZone(s));
  const oppGuard = game.stones.find((s) => s.team === 'amber' &&
    isInFreeGuardZone(s));
  let plan = null;

  // Raise: tap our own guard up into the house when it sits on the line
  // to a counting opponent stone — Solveig and Viktor live for this.
  if (!plan && oppCounting && ownGuard && delivered >= 4 &&
      Math.abs(ownGuard.y - shotStone.y) < 1.1 &&
      Math.random() < 0.55 * w.raise) {
    const spin = (ownGuard.y >= 0 ? 1 : -1) * 0.35;
    plan = {
      kind: 'raise', sweep: false,
      label: `${name} calls the raise — guard up into the house!`,
      ...throwAt(ownGuard.x, ownGuard.y, 1.7, spin, game.ice),
    };
  }

  // Freeze: draw in and sit touching the opponent's shot stone, so it
  // cannot be hit without moving both. The Freezer's signature.
  if (!plan && oppCounting && distanceToButton(shotStone) < 1.6 &&
      !lastStone && Math.random() < 0.55 * w.freeze) {
    plan = drawPlan(game, shotStone.x - SHEET.stoneRadius * 2 - 0.04,
      shotStone.y, `${name} freezes onto your shot stone.`, 'freeze');
  }

  // Takeout: opponent counting, line open. Aggressive skips hit even a
  // single counter; a desperate skip hits anything; a protecting skip
  // with the lead late would rather blank than risk the roll-out.
  if (!plan && oppCounting && distanceToButton(shotStone) < 2.4 &&
      !lineBlocked(game, shotStone)) {
    const urge = (0.35 + 0.65 * w.takeout) *
      (oppCount >= 2 ? 1.25 : 1) * (desperate ? 1.3 : 1) *
      (protecting && oppCount === 1 ? 0.45 : 1);
    if (Math.random() < Math.min(0.97, urge)) {
      const spin = (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.3);
      plan = {
        kind: 'takeout', sweep: false,
        label: oppCount >= 2
          ? `${name} must hit — takeout on your counters!`
          : `${name} calls the takeout.`,
        ...throwAt(shotStone.x, shotStone.y, 3.4, spin, game.ice),
      };
    }
  }

  // Peel: an opponent guard is strangling the house late in the end —
  // remove it with weight (only once the free guard zone has expired).
  if (!plan && oppGuard && delivered >= 4 && stonesLeft <= 3 &&
      (aiCounting || desperate) && Math.random() < 0.65 * w.takeout + 0.15) {
    const spin = (Math.random() < 0.5 ? -1 : 1) * 0.35;
    plan = {
      kind: 'peel', sweep: false,
      label: `${name} peels your guard away.`,
      ...throwAt(oppGuard.x, oppGuard.y, 3.9, spin, game.ice),
    };
  }

  // Guard: protect counters, or (Bram-style) set a corner guard early
  // with the hammer to build the end around.
  const wantsGuard = (aiCounting && !lastStone) ||
    (!shotStone && game.hammer === 'aurora' && delivered < 4 &&
     Math.random() < 0.55 * w.guard);
  if (!plan && wantsGuard && Math.random() < 0.35 + 0.6 * w.guard) {
    const corner = !aiCounting || Math.abs(shotStone.y) > 1.2;
    const guardY = corner
      ? (Math.random() < 0.5 ? -1.7 : 1.7)
      : clamp(shotStone.y * 0.85, -2.4, 2.4);
    const spin = guardY >= 0 ? 0.5 : -0.5;
    plan = {
      kind: 'guard', sweep: Math.random() < 0.6,
      label: aiCount >= 2
        ? `${name} guards the counters.`
        : corner && !aiCounting
          ? `${name} sets a corner guard and waits.`
          : `${name} puts up a guard.`,
      ...throwAt(SHEET.farHogX - 1.1, guardY, 0, spin, game.ice),
    };
  }

  // Draw: to the button, tucked behind our own guard, beside the shot
  // stone, or to the back of the house when already counting.
  if (!plan) {
    let targetX = SHEET.houseX;
    let targetY = 0;
    let label = `${name} draws to the button.`;
    if (oppCounting) {
      targetX = shotStone.x + 0.55;
      targetY = shotStone.y + (shotStone.y >= 0 ? -0.85 : 0.85);
      label = `${name} draws around it.`;
    } else if (aiCounting) {
      targetY = shotStone.y >= 0 ? -1.1 : 1.1;
      targetX = SHEET.houseX - 0.4;
      label = `${name} draws for another counter.`;
    } else if (ownGuard) {
      targetX = ownGuard.x + 2.6;
      targetY = ownGuard.y * 0.9;
      label = `${name} draws in behind the guard.`;
    }
    if (lastStone && game.hammer === 'aurora' && oppCounting) {
      label = `${name} with the hammer — draw for the end.`;
    }
    plan = drawPlan(game, targetX, targetY, label);
  }

  if (plan.sweep) {
    plan.power = speedToPower(powerToSpeed(plan.power) * 0.91);
  }

  // Human-like execution error: difficulty ice times the rival's own
  // precision. Mina sprays it; Auralis is metronomic.
  const err = (game.ice ? game.ice.aiErrorScale : 1) *
    (game.rival ? game.rival.errorScale : 1);
  plan.angle += gauss(0.0055 * err);
  plan.power = clamp(plan.power + gauss(1.5 * err), 5, 98);
  plan.spin = clamp(plan.spin + gauss(0.08 * err), -1, 1);
  return plan;
}

// A short tactical line for the side panel, from the player's view.
export function shotCallForPlayer(game) {
  const name = rivalName(game);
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
  if (guard) return `${name} is guarding. Curl around it, freeze, or peel it away.`;
  return isInHouse(shot) && distanceToButton(shot) < 1.0
    ? `${name} sits on the button. Takeout weight, hit it square.`
    : `${name} counts one. Draw closer, freeze, or take it out.`;
}
