// Stone motion: friction, curl that grows as the stone slows, sweeping
// effects, and elastic stone-on-stone collisions. Pure logic, no DOM,
// so it can be unit-tested headlessly under Node.

import { SHEET, PHYSICS, clamp } from './config.js';

export function powerToSpeed(power) {
  const t = clamp(power, 0, 100) / 100;
  return PHYSICS.minThrowSpeed + t * (PHYSICS.maxThrowSpeed - PHYSICS.minThrowSpeed);
}

export function speedToPower(speed) {
  const t = (speed - PHYSICS.minThrowSpeed) /
    (PHYSICS.maxThrowSpeed - PHYSICS.minThrowSpeed);
  return clamp(t * 100, 0, 100);
}

// Speed needed to slide `distance` and stop, at plain (unswept) friction.
export function drawSpeedForDistance(distance, env = null) {
  const friction = env ? env.friction : PHYSICS.friction;
  return Math.sqrt(2 * friction * Math.max(0, distance));
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.houseX, stone.y - SHEET.houseY);
}

export function isInHouse(stone) {
  return distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius;
}

// Frost patches (changing-ice ends): inside a pale oval the ice grabs —
// friction jumps and the curl dies — until the stone slides clear.
// Sweeping still helps, so a swept stone can be carried through a patch.
export function frostPatchAt(env, x, y) {
  if (!env || !env.patches) return null;
  for (const patch of env.patches) {
    const nx = (x - patch.x) / patch.rx;
    const ny = (y - patch.y) / patch.ry;
    if (nx * nx + ny * ny <= 1) return patch;
  }
  return null;
}

// Lateral curl acceleration. Spin > 0 is a clockwise handle, which curls
// the stone to its right (toward +y while travelling +x). The effect is
// small at release speed and bites as the stone slows, like real ice.
function curlAcceleration(stone, speed, swept, env = null) {
  const slowFactor = clamp(1.55 - speed / 5.2, 0.18, 1.35);
  const scale = swept ? PHYSICS.sweptCurlScale : 1;
  const patch = frostPatchAt(env, stone.x, stone.y);
  const iceCurl = (env ? env.curlScale : 1) * (patch ? patch.curlScale : 1);
  return stone.spin * PHYSICS.curlStrength * slowFactor * scale * iceCurl;
}

// Advance one stone by dt. `sweep` is null or { side } where side is the
// lateral offset of the brush from the stone centre (-1..1); sweeping
// lowers friction, straightens curl, and bends the line a touch toward
// the brush.
export function stepStone(stone, dt, sweep = null, env = null) {
  const speed = stoneSpeed(stone);
  if (speed <= 0) return;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  const swept = Boolean(sweep);

  // Curl acts perpendicular to travel, toward the right for spin > 0.
  const curl = curlAcceleration(stone, speed, swept, env);
  let ax = -uy * curl;
  let ay = ux * curl;
  if (swept && sweep.side) {
    // Brush held to one side nudges the stone gently that way.
    ax += -uy * sweep.side * 0.028;
    ay += ux * sweep.side * 0.028;
  }
  stone.vx += ax * dt;
  stone.vy += ay * dt;

  // Friction opposes travel; a frost patch under the stone grabs it.
  const patch = frostPatchAt(env, stone.x, stone.y);
  const baseFriction = (env ? env.friction : PHYSICS.friction) *
    (patch ? patch.frictionScale : 1);
  const decel = baseFriction * (swept ? PHYSICS.sweptFrictionScale : 1);
  const newSpeed = stoneSpeed(stone);
  if (newSpeed <= decel * dt + PHYSICS.stopSpeed * 0.4) {
    stone.vx = 0;
    stone.vy = 0;
  } else {
    const keep = (newSpeed - decel * dt) / newSpeed;
    stone.vx *= keep;
    stone.vy *= keep;
  }

  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  // Handle rotation follows the spin while the stone travels.
  stone.rotation += stone.spin * stoneSpeed(stone) * dt * 0.55;
  stone.spin *= Math.pow(0.985, dt * 10);
}

// Equal-mass elastic collision between two stones. Returns impact
// strength (closing speed along the normal) or 0 when no hit happened.
export function collideStones(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = SHEET.stoneRadius * 2;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq === 0) return 0;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;

  // Separate the overlap so stones never stick together.
  const push = (minDist - dist) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;

  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return 0;
  const impulse = ((1 + PHYSICS.restitution) / 2) * closing;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;

  // A glancing hit passes a little rotation across.
  const tangent = (a.vx - b.vx) * -ny + (a.vy - b.vy) * nx;
  b.spin = clamp(b.spin + tangent * 0.03 + a.spin * 0.25, -1, 1);
  a.spin = clamp(a.spin * 0.55, -1, 1);
  a.contact = true;
  b.contact = true;
  return closing;
}

// Step every stone, resolve collisions, and report impacts via callback
// ({ x, y, strength, a, b }) for sound and ice-spray particles.
export function stepWorld(stones, dt, sweepForStone, onImpact, env = null) {
  for (const stone of stones) {
    if (!stone.inPlay) continue;
    const sweep = sweepForStone ? sweepForStone(stone) : null;
    stepStone(stone, dt, sweep, env);
  }
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (!a.inPlay || !b.inPlay) continue;
      const strength = collideStones(a, b);
      if (strength > 0 && onImpact) {
        onImpact({
          x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength, a, b,
          angle: Math.atan2(b.y - a.y, b.x - a.x),
          spin: a.spin,
        });
      }
    }
  }
}

export function anyStoneMoving(stones) {
  return stones.some((s) => s.inPlay && stoneSpeed(s) > 0);
}

// Simulate a hypothetical throw (ignoring other stones except as a stop
// marker) for the aim prediction dots. Returns sampled points, the
// resting point, and the first stone it would touch, if any.
export function simulatePath({ x, y, angle, power, spin }, obstacles = [], env = null) {
  const speed = powerToSpeed(power);
  const ghost = {
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    spin, rotation: 0, inPlay: true, contact: false,
  };
  const points = [{ x, y }];
  let hitStone = null;
  const dt = 1 / 90;
  for (let step = 0; step < 90 * 16; step++) {
    stepStone(ghost, dt, null, env);
    if (step % 7 === 0) points.push({ x: ghost.x, y: ghost.y });
    for (const other of obstacles) {
      if (!other.inPlay) continue;
      const d = Math.hypot(other.x - ghost.x, other.y - ghost.y);
      if (d <= SHEET.stoneRadius * 2) { hitStone = other; break; }
    }
    if (hitStone) break;
    if (ghost.x > SHEET.boardX || Math.abs(ghost.y) > SHEET.halfWidth) break;
    if (stoneSpeed(ghost) === 0) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return { points, restX: ghost.x, restY: ghost.y, hitStone };
}

// Expected sideways curl over a full draw, used by the AI to aim off.
export function expectedCurl(spin, power, env = null) {
  const sim = simulatePath(
    { x: SHEET.releaseX, y: 0, angle: 0, power, spin }, [], env);
  return sim.restY;
}
