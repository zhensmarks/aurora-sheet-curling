// Aurora Sheet Curling — boot, turn flow, input interpretation, and the
// fixed-step game loop. Rendering, physics, AI, audio, and HUD each live
// in their own module; this file wires them together.

import { SHEET, MATCH, PHYSICS, clamp } from './config.js';
import {
  createMatch, makeStone, resetEnd, currentThrower, endIsComplete,
  applyEndScore, matchWinner, resolveStoppedStones, isOutOfPlay,
  houseStones, teamName,
} from './game-state.js';
import {
  powerToSpeed, stoneSpeed, anyStoneMoving, stepWorld, simulatePath,
  distanceToButton, isInHouse,
} from './physics.js';
import { planAiShot, shotCallForPlayer } from './ai-opponent.js';
import { computeView, screenToWorld, renderSheet } from './render-sheet.js';
import { renderStones, spawnIceSpray, updateParticles } from './render-stones.js';
import { collectHud, buildHud, updateHud } from './scoreboard.js';
import { attachInput } from './input.js';
import { audio } from './audio.js';
import { applyScreenshotScene } from './screenshot-scenes.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const hud = collectHud();
buildHud(hud);
const helpOverlay = document.getElementById('help-overlay');

let game = createMatch();
let view = computeView(960, 540);
let mouseWorld = { x: SHEET.houseX, y: 0 };
let currentTrail = null;
let lastClackAt = 0;

// ---------------------------------------------------------------- setup
function resize() {
  const wrap = canvas.parentElement;
  const width = wrap.clientWidth;
  const height = wrap.clientHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.dataset.dpr = String(dpr);
  view = computeView(width, height);
}
window.addEventListener('resize', resize);

function newMatch() {
  const muted = game.muted;
  game = createMatch();
  game.muted = muted;
  audio.setMuted(muted);
  currentTrail = null;
  game.feedback = 'Aurora holds the hammer — you throw first.';
  beginTurn();
}

// ------------------------------------------------------------- turn flow
function beginTurn() {
  const thrower = currentThrower(game);
  if (!thrower) {
    finishEnd();
    return;
  }
  const stone = makeStone(thrower, SHEET.releaseX, 0);
  game.stones.push(stone);
  game.activeStone = stone;
  game.power = 0;
  game.sweeping = false;
  currentTrail = null;

  if (thrower === 'amber') {
    game.phase = 'aim';
    game.aimAngle = Math.atan2(-game.spin * 0.55, SHEET.houseX - SHEET.releaseX);
    game.hint = 'Mouse aims · A/D sets curl · hold mouse or Space, release to throw.';
    game.shotCall = shotCallForPlayer(game);
  } else {
    game.phase = 'ai-aim';
    game.aiPlan = planAiShot(game);
    game.aiTimer = 1.5;
    game.aimAngle = game.aiPlan.angle;
    game.spin = game.aiPlan.spin;
    game.hint = 'Aurora is in the hack…';
    game.shotCall = game.aiPlan.label;
  }
}

function throwStone(power) {
  const stone = game.activeStone;
  if (!stone) return;
  const speed = powerToSpeed(power);
  stone.vx = Math.cos(game.aimAngle) * speed;
  stone.vy = Math.sin(game.aimAngle) * speed;
  stone.spin = game.spin;
  stone.thrown = true;
  stone.contact = false;
  game.thrown[stone.team] += 1;
  game.removedThisShot = [];
  game.phase = 'sliding';
  game.sweeping = false;
  currentTrail = null;
  if (stone.team === 'aurora') game.feedback = game.aiPlan.label;
  game.hint = stone.team === 'amber'
    ? 'Hold mouse or Space to sweep — move the mouse to place the brush.'
    : 'Aurora delivers… watch the line.';
  audio.whoosh();
}

function classifyShot(stone, removed) {
  const name = teamName(stone.team);
  const hogged = removed.some((r) => r.stone === stone && r.reason === 'hogged');
  const out = removed.some((r) => r.stone === stone && r.reason === 'out');
  const tookOut = removed.some((r) => r.stone.team !== stone.team);
  if (hogged) return `Hogged! ${name}'s stone stops short of the hog line.`;
  if (out && stone.x > SHEET.backLineX) return `Through the house — too much weight from ${name}.`;
  if (out) return `Off the side — ${name}'s stone is out of play.`;
  if (tookOut) return `Takeout! ${name} removes a stone from play.`;
  const inHouse = houseStones(game);
  if (inHouse[0] === stone) return `Shot stone! ${name} sits closest to the button.`;
  if (isInHouse(stone)) {
    return stone.contact
      ? `Hit and roll — ${name} stays in the house.`
      : `Drawn into the house by ${name}.`;
  }
  if (stone.contact) return `${name} makes contact and rolls out.`;
  if (stone.x > SHEET.farHogX - 4.5 && stone.x < SHEET.farHogX && Math.abs(stone.y) < 2.6) {
    return `Guard in place for ${name}.`;
  }
  if (distanceToButton(stone) < SHEET.houseRadius + 1.2) {
    return `Just outside the house for ${name}.`;
  }
  return `${name}'s stone comes to rest.`;
}

function finishShot() {
  const stone = game.activeStone;
  const removed = [...game.removedThisShot, ...resolveStoppedStones(game)];
  game.sweeping = false;
  audio.setBrush(false);
  audio.setRumble(0);
  if (stone) {
    game.feedback = classifyShot(stone, removed);
    if (removed.some((r) => r.reason === 'hogged')) audio.lowThud();
  }
  game.activeStone = null;
  game.power = 0;
  if (endIsComplete(game)) finishEnd();
  else beginTurn();
}

function finishEnd() {
  const result = applyEndScore(game);
  game.highlightScoring = true;
  game.phase = 'banner';
  game.bannerTimer = 3.8;
  if (result.team) {
    game.banner = {
      title: `${teamName(result.team)} scores ${result.points}`,
      sub: `End ${game.end} complete — ${teamName(game.hammer)} takes the hammer`,
    };
    game.feedback = `${teamName(result.team)} takes ${result.points} from end ${game.end}.`;
    audio.chime(result.points);
  } else {
    game.banner = {
      title: 'Blank end',
      sub: `No score — ${teamName(game.hammer)} keeps the hammer`,
    };
    game.feedback = 'Nobody in the house. A blank end.';
  }
  game.hint = 'Scoring stones are ringed. Next end coming up…';
}

function advanceAfterBanner() {
  game.banner = null;
  const winner = matchWinner(game);
  const regulationDone = game.end >= MATCH.ends;
  if (regulationDone && winner) {
    game.phase = 'over';
    game.banner = {
      title: `${teamName(winner)} wins the match`,
      sub: 'Press R or Restart for another four ends',
    };
    game.feedback = winner === 'amber'
      ? 'You take the match under the aurora. Beautiful curling.'
      : 'Aurora takes the match. The ice will remember.';
    game.hint = 'Press R or the Restart button to play again.';
    game.shotCall = 'Final score is on the board.';
    audio.chime(3);
    return;
  }
  game.end += 1;
  resetEnd(game);
  game.feedback = regulationDone
    ? 'Tied after four ends — one extra end decides it.'
    : `End ${game.end}. ${teamName(game.hammer)} holds the hammer.`;
  beginTurn();
}

// ---------------------------------------------------------------- update
function sweepForStone(stone) {
  if (!game.sweeping || stone !== game.activeStone) return null;
  return { side: clamp((game.brush.y - stone.y) / 1.1, -1, 1) };
}

function onImpact(impact) {
  if (impact.strength < 0.25) return;
  spawnIceSpray(game, impact.x, impact.y, impact.strength);
  if (game.time - lastClackAt > 0.06) {
    audio.clack(impact.strength);
    lastClackAt = game.time;
  }
}

function recordTrailPoint() {
  const stone = game.activeStone;
  if (!stone || !stone.inPlay) return;
  if (!currentTrail) {
    currentTrail = { points: [], alpha: 0.95, persistent: false };
    game.trails.push(currentTrail);
  }
  const last = currentTrail.points[currentTrail.points.length - 1];
  if (!last || Math.hypot(stone.x + 0.9 - last.x, game.brush.y - last.y) > 0.16) {
    currentTrail.points.push({ x: stone.x + 0.9, y: game.brush.y });
    if (currentTrail.points.length > 260) currentTrail.points.shift();
  }
}

function updateSliding(dt) {
  const stone = game.activeStone;
  // The Aurora skip sweeps her own draws and guards.
  if (stone && stone.team === 'aurora' && game.aiPlan) {
    game.sweeping = Boolean(game.aiPlan.sweep) && stone.inPlay &&
      stone.x > 8 && stone.x < 23.5 && stoneSpeed(stone) > 1.1;
    if (game.sweeping) game.brush.y = stone.y;
  }
  if (game.sweeping) recordTrailPoint();
  else currentTrail = null;

  stepWorld(game.stones, dt, sweepForStone, onImpact);

  // Stones crossing a side line or the back line leave play at once.
  for (const s of game.stones) {
    if (s.inPlay && isOutOfPlay(s)) {
      s.inPlay = false;
      game.removedThisShot.push({ stone: s, reason: 'out' });
      spawnIceSpray(game, clamp(s.x, 0, SHEET.boardX), clamp(s.y, -5, 5), 1.2);
    }
  }

  const fastest = Math.max(0, ...game.stones
    .filter((s) => s.inPlay).map((s) => stoneSpeed(s)));
  audio.setRumble(fastest);
  audio.setBrush(game.sweeping && fastest > 0.4);

  if (!anyStoneMoving(game.stones)) finishShot();
}

function tick(dt) {
  game.time += dt;
  if (game.phase === 'shot') return; // showcase scenes hold still

  updateParticles(game, dt);
  for (const trail of game.trails) {
    if (!trail.persistent) trail.alpha -= dt / 7;
  }
  game.trails = game.trails.filter((t) => t.alpha > 0.02);
  for (const stone of game.stones) {
    if (!stone.inPlay && stone.fade > 0) stone.fade = Math.max(0, stone.fade - dt * 1.3);
  }

  if (game.phase === 'charging') {
    game.power += game.chargeDirection * 62 * dt;
    if (game.power >= 100) { game.power = 200 - game.power; game.chargeDirection = -1; }
    if (game.power <= 0) { game.power = -game.power; game.chargeDirection = 1; }
  } else if (game.phase === 'ai-aim') {
    game.aiTimer -= dt;
    const chargeProgress = clamp(1 - game.aiTimer / 0.8, 0, 1);
    game.power = game.aiPlan.power * chargeProgress * chargeProgress;
    if (game.aiTimer <= 0) throwStone(game.aiPlan.power);
  } else if (game.phase === 'sliding') {
    updateSliding(dt);
  } else if (game.phase === 'banner') {
    game.bannerTimer -= dt;
    if (game.bannerTimer <= 0) advanceAfterBanner();
  }
}

// ----------------------------------------------------------------- input
function updateAimFromMouse() {
  if (game.phase !== 'aim' && game.phase !== 'charging') return;
  const angle = Math.atan2(mouseWorld.y, mouseWorld.x - SHEET.releaseX);
  game.aimAngle = clamp(angle, -0.24, 0.24);
}

function pressAction() {
  audio.ensureStarted();
  if (!helpOverlay.classList.contains('hidden')) return;
  if (game.phase === 'aim') {
    game.phase = 'charging';
    game.power = 0;
    game.chargeDirection = 1;
  } else if (game.phase === 'sliding' &&
             game.activeStone && game.activeStone.team === 'amber') {
    game.sweeping = true;
    game.brush.y = clamp(mouseWorld.y, -SHEET.halfWidth, SHEET.halfWidth);
  } else if (game.phase === 'banner') {
    game.bannerTimer = Math.min(game.bannerTimer, 0.05);
  }
}

function releaseAction() {
  if (game.phase === 'charging') throwStone(game.power);
  else if (game.phase === 'sliding') game.sweeping = false;
}

attachInput(canvas, {
  onPointerMove(pointer) {
    mouseWorld = screenToWorld(view, pointer.x, pointer.y);
    updateAimFromMouse();
    if (game.sweeping && game.activeStone && game.activeStone.team === 'amber') {
      game.brush.y = clamp(mouseWorld.y, -SHEET.halfWidth, SHEET.halfWidth);
    }
  },
  onPress(pointer) {
    mouseWorld = screenToWorld(view, pointer.x, pointer.y);
    updateAimFromMouse();
    pressAction();
  },
  onRelease() {
    releaseAction();
  },
  onKeyDown(key) {
    audio.ensureStarted();
    const playerAiming = game.phase === 'aim' || game.phase === 'charging';
    if (key === 'm') toggleMute();
    else if (key === 'h' || key === '?') toggleHelp();
    else if (key === 'r') { hideHelp(); newMatch(); }
    else if ((key === 'a' || key === 'q') && playerAiming) {
      game.spin = clamp(game.spin - 0.2, -1, 1);
    } else if ((key === 'd' || key === 'e') && playerAiming) {
      game.spin = clamp(game.spin + 0.2, -1, 1);
    } else if (key === 'arrowup' && playerAiming) {
      game.aimAngle = clamp(game.aimAngle - 0.0035, -0.24, 0.24);
    } else if (key === 'arrowdown' && playerAiming) {
      game.aimAngle = clamp(game.aimAngle + 0.0035, -0.24, 0.24);
    } else if (key === ' ') {
      pressAction();
    } else if (key === 'enter' && game.phase === 'over') {
      newMatch();
    }
  },
  onKeyUp(key) {
    if (key === ' ') releaseAction();
  },
});

function toggleMute() {
  game.muted = !game.muted;
  audio.ensureStarted();
  audio.setMuted(game.muted);
}
function toggleHelp() {
  helpOverlay.classList.toggle('hidden');
}
function hideHelp() {
  helpOverlay.classList.add('hidden');
}
document.getElementById('help-button').addEventListener('click', () => {
  audio.ensureStarted();
  toggleHelp();
});
document.getElementById('help-close').addEventListener('click', hideHelp);
document.getElementById('sound-button').addEventListener('click', toggleMute);
document.getElementById('restart-button').addEventListener('click', () => {
  audio.ensureStarted();
  hideHelp();
  newMatch();
});

// ---------------------------------------------------------------- render
function currentPrediction() {
  const aiming = game.phase === 'aim' || game.phase === 'charging' ||
    game.phase === 'ai-aim' ||
    (game.phase === 'shot' && game.shotMode === 'aim');
  if (!aiming || !game.activeStone) return null;
  const previewPower = game.power > 3 ? game.power : 52;
  return simulatePath({
    x: SHEET.releaseX, y: 0,
    angle: game.aimAngle, power: previewPower, spin: game.spin,
  }, game.stones.filter((s) => s !== game.activeStone));
}

function render() {
  const dpr = Number(canvas.dataset.dpr || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderSheet(ctx, view, game);
  renderStones(ctx, view, game, currentPrediction());
  updateHud(hud, game);
}

let lastTimestamp = performance.now();
let accumulator = 0;
function frame(now) {
  const elapsed = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  accumulator += elapsed;
  while (accumulator >= PHYSICS.fixedStep) {
    tick(PHYSICS.fixedStep);
    accumulator -= PHYSICS.fixedStep;
  }
  render();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ boot
resize();
const shotName = new URLSearchParams(window.location.search).get('shot');
if (['cover', 'aim', 'sweep', 'house'].includes(shotName)) {
  applyScreenshotScene(game, shotName);
} else {
  game.feedback = 'Aurora holds the hammer — you throw first.';
  beginTurn();
}
render();
requestAnimationFrame(frame);
