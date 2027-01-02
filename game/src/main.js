// Aurora Sheet Curling — boot, turn flow, input interpretation, and the
// fixed-step game loop. Rendering, physics, AI, audio, and HUD each live
// in their own module; this file wires them together.

import { SHEET, PHYSICS, DIFFICULTIES, clamp } from './config.js';
import {
  RIVAL_SKIPS, rivalById, isRivalUnlocked, nextRivalId,
  loadCampaignProgress, recordCampaignResult, campaignSummary,
} from './campaign.js';
import {
  iceConditionForEnd, buildIceEnv, describeIce,
} from './ice-conditions.js';
import {
  createMatch, makeStone, resetEnd, currentThrower, endIsComplete,
  applyEndScore, matchWinner, resolveStoppedStones, isOutOfPlay,
  houseStones, teamName, isInFreeGuardZone,
} from './game-state.js';
import {
  powerToSpeed, stoneSpeed, anyStoneMoving, stepWorld, simulatePath,
  distanceToButton, isInHouse,
} from './physics.js';
import { planAiShot, shotCallForPlayer } from './ai-opponent.js';
import { computeView, screenToWorld, worldToScreen, renderSheet } from './render-sheet.js';
import {
  renderStones, spawnIceSpray, spawnPullIn, spawnImpactFx, updateParticles, updateFx,
} from './render-stones.js';
import { drawHouseCam } from './house-cam.js';
import { drawScorebug } from './scorebug.js';
import {
  CHALLENGE_STONES, challengePoints, challengeTier, nextTier,
  loadChallengeBest, recordChallengeBest,
} from './challenge.js';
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
game.challengeBest = loadChallengeBest();
let campaignProgress = loadCampaignProgress();
let selectedRivalId = nextRivalId(campaignProgress);
let selectedEnds = rivalById(selectedRivalId).ends;
let selectedStones = rivalById(selectedRivalId).stones;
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

// Start a match: a campaign rival (named skip, ladder progress) or a
// quick match vs Aurora, at the chosen length. Ice for end 1 is drawn
// from the match seed and announced before the first stone.
function newMatch({ mode = 'quick', rival = null, ends = 4, stones = 6 } = {}) {
  const muted = game.muted;
  const difficulty = game.difficulty;
  const houseCam = game.houseCam;
  const iceSeed = Math.floor(Math.random() * 6);
  game = createMatch({
    mode, rival, ends, stones, difficulty, iceSeed,
    iceCondition: iceConditionForEnd(1, iceSeed),
  });
  game.muted = muted;
  game.houseCam = houseCam;
  game.challengeBest = loadChallengeBest();
  audio.setMuted(muted);
  currentTrail = null;
  hideMenu();
  game.feedback = rival
    ? `${rival.name} · ${rival.title} holds the hammer — you throw first. ${describeIce(game.iceCondition)}`
    : `Aurora holds the hammer — you throw first. ${describeIce(game.iceCondition)}`;
  beginTurn();
}

function rematch() {
  if (game.mode === 'challenge') { startChallenge(); return; }
  newMatch({
    mode: game.mode, rival: game.rival,
    ends: game.endsTotal, stones: game.stonesPerEnd,
  });
}

function startCampaignMatch() {
  const rival = rivalById(selectedRivalId);
  if (!isRivalUnlocked(campaignProgress, rival.id)) return;
  newMatch({ mode: 'campaign', rival, ends: selectedEnds, stones: selectedStones });
}

function startQuickMatch() {
  newMatch({ mode: 'quick', ends: selectedEnds, stones: selectedStones });
}

// Button Challenge: solo accuracy game. Two rival guards are pre-placed
// in front of the house; six Amber stones score by resting distance to
// the button (25/15/8/4, guard 1). Ice is drawn like a normal end.
function startChallenge() {
  newMatch({ mode: 'challenge', ends: 1, stones: CHALLENGE_STONES });
  // Pre-placed guards the draws must thread, freeze onto, or peel.
  for (const [x, y, rotation] of [[21.5, -0.85, 0.7], [22.35, 1.35, 2.2]]) {
    const guard = makeStone('aurora', x, y);
    guard.rotation = rotation;
    game.stones.push(guard);
  }
  game.thrown.aurora = CHALLENGE_STONES; // no rival turns; pips read spent
  const best = game.challengeBest;
  game.feedback = `Button Challenge — six stones, score by distance to the button.` +
    (best ? ` Your best is ${best} pts.` : ' Bronze starts at 25 pts.');
  game.hint = 'Draw around the guards: button 25 · four-foot 15 · eight-foot 8 · house 4.';
  game.shotCall = 'Thread the guards and sit on the button.';
}

// ---------------------------------------------------------- ladder menu
const menuOverlay = document.getElementById('menu-overlay');
const rivalList = document.getElementById('rival-list');

function renderCampaignMenu() {
  document.getElementById('campaign-summary').textContent =
    `${campaignSummary(campaignProgress)} · Next: ${rivalById(nextRivalId(campaignProgress)).name}`;
  rivalList.innerHTML = '';
  RIVAL_SKIPS.forEach((rival, i) => {
    const unlocked = isRivalUnlocked(campaignProgress, rival.id);
    const beaten = campaignProgress.beaten.includes(rival.id);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'rival-card' +
      (rival.id === selectedRivalId ? ' selected' : '') +
      (unlocked ? '' : ' locked');
    card.dataset.rival = rival.id;
    const badge = beaten ? '✓ BEATEN' : unlocked ? `SKIP ${i + 1}` : '🔒 LOCKED';
    card.innerHTML =
      `<span class="rival-top"><span class="rival-name" style="color:${rival.accent}">` +
      `${i + 1}. ${rival.name}</span><span class="rival-badge">${badge}</span></span>` +
      `<span class="rival-title">${rival.title}</span>` +
      `<span class="rival-style" style="display:block">${rival.style}</span>` +
      `<span class="rival-quote" style="display:block">“${rival.quote}”</span>` +
      `<span class="rival-format" style="display:block">${rival.ends} ends · ${rival.stones} stones/end</span>`;
    card.addEventListener('click', () => {
      audio.ensureStarted();
      if (!unlocked) {
        game.feedback = `${rival.name} is locked — beat ${RIVAL_SKIPS[i - 1].name} first.`;
        return;
      }
      selectedRivalId = rival.id;
      selectedEnds = rival.ends;
      selectedStones = rival.stones;
      renderCampaignMenu();
    });
    card.addEventListener('dblclick', () => {
      if (unlocked) startCampaignMatch();
    });
    rivalList.appendChild(card);
  });
  for (const b of document.querySelectorAll('[data-ends]')) {
    b.classList.toggle('selected', Number(b.dataset.ends) === selectedEnds);
  }
  for (const b of document.querySelectorAll('[data-stones]')) {
    b.classList.toggle('selected', Number(b.dataset.stones) === selectedStones);
  }
}

function showMenu() {
  game.phase = 'menu';
  renderCampaignMenu();
  menuOverlay.classList.remove('hidden');
}

function hideMenu() {
  menuOverlay.classList.add('hidden');
}

// ------------------------------------------------------------- turn flow
function beginTurn() {
  game.ice = buildIceEnv(DIFFICULTIES[game.difficulty], game.iceCondition, game.iceSeed, game.end);
  game.lastStone = false;
  game.touchAimLocked = false;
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
    game.shotCall = game.mode === 'challenge'
      ? `Challenge stone ${game.thrown.amber + 1}/${game.stonesPerEnd} · ` +
        `${challengePoints(game)} pts on the ice` +
        (nextTier(challengePoints(game))
          ? ` · ${nextTier(challengePoints(game)).name} at ${nextTier(challengePoints(game)).min}`
          : ' · Aurora pace!')
      : shotCallForPlayer(game);
  } else {
    game.phase = 'ai-aim';
    game.aiPlan = planAiShot(game);
    game.aiTimer = 1.5;
    game.aimAngle = game.aiPlan.angle;
    game.spin = game.aiPlan.spin;
    game.hint = `${game.rival ? game.rival.name : 'Aurora'} is in the hack…`;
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
  // Snapshot for free-guard-zone restoration, taken before delivery.
  game.deliveredBeforeShot = game.thrown.amber + game.thrown.aurora;
  game.preShot = game.stones
    .filter((s) => s !== stone)
    .map((s) => ({ stone: s, x: s.x, y: s.y, inPlay: s.inPlay, spin: s.spin, rotation: s.rotation }));
  game.lastStone = game.deliveredBeforeShot === game.stonesPerEnd * 2 - 1;
  // Record the delivery for the replay ghost.
  game.shotPath = [{ x: stone.x, y: stone.y, t: 0 }];
  game.shotClock = 0;
  game.ghost = null;
  game.thrown[stone.team] += 1;
  game.removedThisShot = [];
  game.phase = 'sliding';
  game.sweeping = false;
  currentTrail = null;
  if (stone.team === 'aurora' && game.aiPlan) game.feedback = game.aiPlan.label;
  game.hint = game.lastStone
    ? 'Last stone of the end — hold to sweep it home.'
    : stone.team === 'amber'
      ? 'Hold mouse or Space to sweep — move the mouse to place the brush.'
      : `${game.rival ? game.rival.name : 'Aurora'} delivers… watch the line.`;
  audio.whoosh();
}

function classifyShot(stone, removed) {
  const name = teamName(stone.team, game);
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
  if (isInFreeGuardZone(stone)) {
    return `Guard in place for ${name}.`;
  }
  if (distanceToButton(stone) < SHEET.houseRadius + 1.2) {
    return `Just outside the house for ${name}.`;
  }
  return `${name}'s stone comes to rest.`;
}

function recordShot(stone, forcedKind, removed) {
  const stats = game.stats[stone.team];
  stats.shots += 1;
  const tookOut = removed.filter((r) => r.stone.team !== stone.team).length;
  stats.takeouts += tookOut;
  if (removed.some((r) => r.stone === stone && r.reason === 'hogged')) stats.hogged += 1;
  let kind = forcedKind;
  if (!kind) {
    if (tookOut > 0) kind = 'Takeout';
    else if (stone.inPlay && isInHouse(stone)) { kind = 'Draw in'; stats.inHouse += 1; }
    else if (stone.inPlay && isInFreeGuardZone(stone)) { kind = 'Guard'; stats.guards += 1; }
    else if (!stone.inPlay) kind = 'Out';
    else kind = 'Rest';
  } else if (stone.inPlay && isInHouse(stone)) {
    stats.inHouse += 1;
  }
  game.history.push(`E${game.end} ${teamName(stone.team, game)} — ${kind}`);
  if (game.history.length > 24) game.history.shift();
}

function finishShot() {
  const stone = game.activeStone;
  const removed = [...game.removedThisShot, ...resolveStoppedStones(game)];
  game.sweeping = false;
  audio.setBrush(false);
  audio.setRumble(0);
  if (stone) {
    // Free guard zone: an opponent guard removed during the first four
    // deliveries is restored, and the thrown stone is taken out instead.
    const fgzViolation = game.deliveredBeforeShot < 4 && game.preShot &&
      removed.some((r) => r.stone.team !== stone.team &&
        game.preShot.some((snap) => snap.stone === r.stone && snap.inPlay &&
          isInFreeGuardZone({ ...snap.stone, x: snap.x, y: snap.y, inPlay: true })));
    if (fgzViolation) {
      for (const snap of game.preShot) {
        snap.stone.x = snap.x; snap.stone.y = snap.y;
        snap.stone.inPlay = snap.inPlay; snap.stone.spin = snap.spin;
        snap.stone.rotation = snap.rotation;
        snap.stone.vx = 0; snap.stone.vy = 0; snap.stone.fade = 1;
      }
      stone.inPlay = false;
      game.feedback =
        `Free guard zone! The guard is restored and ${teamName(stone.team, game)}'s stone is removed.`;
      recordShot(stone, 'FGZ foul', removed);
      audio.lowThud();
    } else {
      game.feedback = classifyShot(stone, removed);
      recordShot(stone, null, removed);
      if (removed.some((r) => r.reason === 'hogged')) audio.lowThud();
    }
    // Crowd reacts to takeouts and shot stones; replay ghost starts.
    const tookOut = removed.some((r) => r.stone.team !== stone.team);
    const isShot = houseStones(game)[0] === stone;
    if (tookOut) game.crowd = Math.min(1, game.crowd + 0.75);
    else if (isShot) game.crowd = Math.min(1, game.crowd + 0.45);
    if (tookOut || isShot) {
      game.celebrate = Math.min(1, game.celebrate + (tookOut ? 0.55 : 0.4));
    }
    if (game.mode === 'challenge') {
      const pts = challengePoints(game);
      const tier = challengeTier(pts);
      game.feedback += ` Challenge tally: ${pts} pts` +
        (tier ? ` (${tier.name} pace).` : '.');
    }
    if (game.shotPath.length > 4) {
      game.ghost = {
        points: game.shotPath,
        team: stone.team,
        t: 0,
        duration: game.shotPath[game.shotPath.length - 1].t,
        point: game.shotPath[0],
      };
    }
  }
  game.lastStone = false;
  game.activeStone = null;
  game.power = 0;
  if (endIsComplete(game)) finishEnd();
  else beginTurn();
}

function finishEnd() {
  if (game.mode === 'challenge') {
    const pts = challengePoints(game);
    const tier = challengeTier(pts);
    const { best, isRecord } = recordChallengeBest(pts);
    game.challengeBest = best;
    game.highlightScoring = true;
    game.celebrate = 1;
    game.crowd = 1;
    game.phase = 'banner';
    game.bannerTimer = 4.2;
    game.banner = {
      title: tier ? `${tier.name} — ${pts} points` : `${pts} points`,
      sub: (isRecord ? 'New personal best! ' : `Best ${best} pts · `) +
        'R run it again · L ladder',
    };
    game.feedback = tier
      ? `Button Challenge complete: ${pts} pts, ${tier.name} medal.`
      : `Button Challenge complete: ${pts} pts — Bronze starts at 25.`;
    game.hint = 'Counting stones are ringed. R for another run.';
    game.shotCall = 'Final challenge tally is on the scorebug.';
    audio.chime(tier ? 3 : 1);
    return;
  }
  const result = applyEndScore(game);
  game.crowd = Math.max(game.crowd,
    result.points >= 2 ? 1 : result.points === 1 ? 0.65 : 0.25);
  if (result.points >= 1) game.celebrate = 1;
  game.highlightScoring = true;
  game.phase = 'banner';
  game.bannerTimer = 3.8;
  if (result.team) {
    game.banner = {
      title: `${teamName(result.team, game)} scores ${result.points}`,
      sub: `End ${game.end} complete — ${teamName(game.hammer, game)} takes the hammer · next ice: ${iceConditionForEnd(game.end + 1, game.iceSeed).name}`,
    };
    game.feedback = `${teamName(result.team, game)} takes ${result.points} from end ${game.end}.`;
    audio.chime(result.points);
  } else {
    game.banner = {
      title: 'Blank end',
      sub: `No score — ${teamName(game.hammer, game)} keeps the hammer · next ice: ${iceConditionForEnd(game.end + 1, game.iceSeed).name}`,
    };
    game.feedback = 'Nobody in the house. A blank end.';
  }
  game.hint = 'Scoring stones are ringed. Next end coming up…';
}

function advanceAfterBanner() {
  if (game.mode === 'challenge') {
    // Keep the medal banner up as the final screen until R or L.
    game.phase = 'over';
    return;
  }
  game.banner = null;
  const winner = matchWinner(game);
  const regulationDone = game.end >= game.endsTotal;
  if (regulationDone && winner) {
    game.phase = 'over';
    let ladderNote = '';
    if (game.mode === 'campaign' && game.rival && !game.campaignRecorded) {
      game.campaignRecorded = true;
      const change = recordCampaignResult(
        campaignProgress, game.rival.id, winner === 'amber');
      if (change.champion) ladderNote = ' · 🏆 Aurora Champion — ladder complete!';
      else if (change.unlockedRival) {
        ladderNote = ` · 🔓 ${change.unlockedRival.name} unlocked on the ladder!`;
        selectedRivalId = change.unlockedRival.id;
        selectedEnds = change.unlockedRival.ends;
        selectedStones = change.unlockedRival.stones;
      } else if (winner !== 'amber') {
        ladderNote = ` · ${game.rival.name} keeps the rung — rematch with R.`;
      }
    }
    game.banner = {
      title: `${teamName(winner, game)} wins the match`,
      sub: `Amber ${game.stats.amber.inHouse} in house/${game.stats.amber.takeouts} takeouts · ` +
        `${teamName('aurora', game)} ${game.stats.aurora.inHouse}/${game.stats.aurora.takeouts}` +
        `${ladderNote} — L ladder · R rematch`,
    };
    game.feedback = winner === 'amber'
      ? (game.rival
        ? `You beat ${game.rival.name} under the aurora.${ladderNote}`
        : 'You take the match under the aurora. Beautiful curling.')
      : `${teamName('aurora', game)} takes the match. The ice will remember.`;
    game.hint = 'Press L for the campaign ladder, or R for a rematch.';
    game.shotCall = 'Final score is on the board.';
    audio.chime(3);
    return;
  }
  game.end += 1;
  resetEnd(game);
  // Changing ice: a new named condition every end, announced up front.
  game.iceCondition = iceConditionForEnd(game.end, game.iceSeed);
  game.ice = buildIceEnv(DIFFICULTIES[game.difficulty],
    game.iceCondition, game.iceSeed, game.end);
  game.feedback = regulationDone
    ? `Tied after ${game.endsTotal} ends — one extra end decides it. ${describeIce(game.iceCondition)}`
    : `End ${game.end}. ${teamName(game.hammer, game)} holds the hammer. ${describeIce(game.iceCondition)}`;
  beginTurn();
}

// ---------------------------------------------------------------- update
function sweepForStone(stone) {
  if (!game.sweeping || stone !== game.activeStone) return null;
  return { side: clamp((game.brush.y - stone.y) / 1.1, -1, 1) };
}

function onImpact(impact) {
  if (impact.strength < 0.25) return;
  spawnIceSpray(game, impact.x, impact.y, impact.strength, impact.angle, impact.spin);
  if (impact.strength > 0.7) {
    spawnImpactFx(game, impact);
    impact.a.squash = 0.16;
    impact.b.squash = 0.16;
    // Hit-stop + measured shake on the canvas only — DOM UI never moves.
    if (impact.strength > 1.4) {
      game.hitStop = Math.min(0.07, impact.strength * 0.016);
      game.shake = Math.min(1, impact.strength / 4.5);
    }
  }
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

  // Anticipation: crystals pull in toward the contact point just before
  // a fast stone arrives at another stone.
  if (stone && stone.inPlay && stoneSpeed(stone) > 2.2 && Math.random() < 0.5) {
    for (const other of game.stones) {
      if (other === stone || !other.inPlay) continue;
      const d = Math.hypot(other.x - stone.x, other.y - stone.y);
      if (d > SHEET.stoneRadius * 2 && d < 1.7) {
        spawnPullIn(game, (stone.x + other.x) / 2, (stone.y + other.y) / 2);
        break;
      }
    }
  }

  stepWorld(game.stones, dt, sweepForStone, onImpact, game.ice);

  // Sample the thrown stone's path for the replay ghost.
  if (stone && stone.inPlay) {
    game.shotClock = (game.shotClock || 0) + dt;
    const last = game.shotPath[game.shotPath.length - 1];
    if (!last || game.shotClock - last.t >= 0.07) {
      game.shotPath.push({ x: stone.x, y: stone.y, t: game.shotClock });
      if (game.shotPath.length > 220) game.shotPath.shift();
    }
  }

  // Stones crossing a side line or the back line leave play at once.
  for (const s of game.stones) {
    if (s.inPlay && isOutOfPlay(s)) {
      s.inPlay = false;
      game.removedThisShot.push({ stone: s, reason: 'out' });
      spawnIceSpray(game, clamp(s.x, 0, SHEET.boardX), clamp(s.y, -5, 5), 1.2, 0, s.spin);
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
  updateFx(game, dt);
  game.shake = Math.max(0, game.shake - dt * 5.5);
  game.crowd = Math.max(0, game.crowd - dt * 0.22);
  game.celebrate = Math.max(0, (game.celebrate || 0) - dt * 0.28);
  audio.setCrowd(game.crowd);
  // Replay ghost runs at 1.6x, holds at rest, then clears for the throw.
  if (game.ghost && game.phase !== 'sliding') {
    game.ghost.t += dt * 1.6;
    const pts = game.ghost.points;
    if (game.ghost.t > game.ghost.duration + 1.1) {
      game.ghost = null;
    } else {
      let i = pts.length - 1;
      while (i > 0 && pts[i].t > game.ghost.t) i -= 1;
      const a = pts[i];
      const b = pts[Math.min(i + 1, pts.length - 1)];
      const span = Math.max(0.001, b.t - a.t);
      const f = clamp((game.ghost.t - a.t) / span, 0, 1);
      game.ghost.point = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
  }
  // Last-stone drama: ease zoom/vignette in as the stone nears the house.
  const dramaTarget = game.lastStone && game.phase === 'sliding' &&
    game.activeStone && game.activeStone.x > 16 ? 1 : 0;
  game.drama += clamp(dramaTarget - game.drama, -dt * 1.4, dt * 1.4);
  game.cameraZoom = 1 + game.drama * 0.11;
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
  if (!menuOverlay.classList.contains('hidden')) return;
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

function pointerToWorld(pointer) {
  // Undo the last-stone camera zoom so aim/sweep stay under the finger.
  let { x, y } = pointer;
  if (view.zoom && view.zoom !== 1) {
    x = view.zoomCx + (x - view.zoomCx) / view.zoom;
    y = view.zoomCy + (y - view.zoomCy) / view.zoom;
  }
  return screenToWorld(view, x, y);
}

let touchAiming = false;
attachInput(canvas, {
  onPointerMove(pointer) {
    mouseWorld = pointerToWorld(pointer);
    updateAimFromMouse();
    if (game.sweeping && game.activeStone && game.activeStone.team === 'amber') {
      game.brush.y = clamp(mouseWorld.y, -SHEET.halfWidth, SHEET.halfWidth);
    }
  },
  onPress(pointer) {
    mouseWorld = pointerToWorld(pointer);
    updateAimFromMouse();
    // Touch: first drag only aims; lift to lock, then hold to charge.
    if (pointer.type === 'touch' && game.phase === 'aim' && !game.touchAimLocked) {
      touchAiming = true;
      game.hint = 'Drag to aim, lift to lock the line.';
      return;
    }
    pressAction();
  },
  onRelease(pointer) {
    if (touchAiming) {
      touchAiming = false;
      game.touchAimLocked = true;
      game.hint = 'Line locked — press and hold to charge, release to throw.';
      return;
    }
    releaseAction();
  },
  onKeyDown(key) {
    audio.ensureStarted();
    const playerAiming = game.phase === 'aim' || game.phase === 'charging';
    if (key === 'm') toggleMute();
    else if (key === 'b') { hideHelp(); startChallenge(); }
    else if (key === '+' || key === '=') {
      const level = audio.adjustVolume(0.1);
      game.feedback = `Volume ${Math.round(level * 100)}%.`;
    } else if (key === '-' || key === '_') {
      const level = audio.adjustVolume(-0.1);
      game.feedback = `Volume ${Math.round(level * 100)}%.`;
    }
    else if (key === 'c') {
      game.houseCam = !game.houseCam;
      game.feedback = game.houseCam
        ? 'House cam on — shot stone measured live.'
        : 'House cam off.';
    } else if (key === 'v' && game.ghost) {
      game.ghost.t = 0; // replay the last delivery again
    } else if (key === 'h' || key === '?') toggleHelp();
    else if (key === 'r') { hideHelp(); rematch(); }
    else if (key === 'l') { hideHelp(); showMenu(); }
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
    } else if (key === 'enter' && game.phase === 'menu') {
      startCampaignMatch();
    } else if (key === 'enter' && game.phase === 'over') {
      rematch();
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
  rematch();
});
document.getElementById('ladder-button').addEventListener('click', () => {
  audio.ensureStarted();
  hideHelp();
  showMenu();
});
document.getElementById('start-campaign-button')
  .addEventListener('click', () => { audio.ensureStarted(); startCampaignMatch(); });
document.getElementById('quick-match-button')
  .addEventListener('click', () => { audio.ensureStarted(); startQuickMatch(); });
document.getElementById('challenge-button')
  .addEventListener('click', () => { audio.ensureStarted(); startChallenge(); });
for (const button of document.querySelectorAll('[data-ends]')) {
  button.addEventListener('click', () => {
    selectedEnds = Number(button.dataset.ends);
    renderCampaignMenu();
  });
}
for (const button of document.querySelectorAll('[data-stones]')) {
  button.addEventListener('click', () => {
    selectedStones = Number(button.dataset.stones);
    renderCampaignMenu();
  });
}
for (const button of document.querySelectorAll('#difficulty-row button')) {
  button.addEventListener('click', () => {
    audio.ensureStarted();
    game.difficulty = button.dataset.difficulty;
    // Apply at once before a throw / between ends; mid-slide it waits for
    // the next throw so a stone never changes ice under itself.
    if (['aim', 'charging', 'banner', 'over', 'menu'].includes(game.phase)) {
      game.ice = buildIceEnv(DIFFICULTIES[game.difficulty],
        game.iceCondition, game.iceSeed, game.end);
    }
    game.feedback = `Difficulty: ${DIFFICULTIES[game.difficulty].name} — ${DIFFICULTIES[game.difficulty].blurb}.`;
  });
}
function nudgeCurl(delta) {
  audio.ensureStarted();
  if (game.phase === 'aim' || game.phase === 'charging') {
    game.spin = clamp(game.spin + delta, -1, 1);
  }
}
document.getElementById('curl-left').addEventListener('click', () => nudgeCurl(-0.2));
document.getElementById('curl-right').addEventListener('click', () => nudgeCurl(0.2));

// ---------------------------------------------------------------- render
function currentPrediction() {
  const aiming = game.phase === 'aim' || game.phase === 'charging' ||
    game.phase === 'ai-aim' ||
    (game.phase === 'shot' &&
      (game.shotMode === 'aim' || game.shotMode === 'challenge'));
  if (!aiming || !game.activeStone) return null;
  const previewPower = game.power > 3 ? game.power : 52;
  const prediction = simulatePath({
    x: SHEET.releaseX, y: 0,
    angle: game.aimAngle, power: previewPower, spin: game.spin,
  }, game.stones.filter((s) => s !== game.activeStone), game.ice);
  game.shotType = shotTypeFor(prediction);
  return prediction;
}

// Automatic shot callout from where the preview says the stone will go.
function shotTypeFor(prediction) {
  const active = game.activeStone;
  if (!active) return 'DRAW';
  if (prediction.hitStone) {
    const target = prediction.hitStone;
    if (target.team !== active.team && isInFreeGuardZone(target) &&
        game.thrown.amber + game.thrown.aurora < 4) return 'FGZ — PROTECTED';
    if (target.team === active.team) return 'FREEZE / TAP';
    return isInFreeGuardZone(target) ? 'PEEL THE GUARD' : 'TAKEOUT';
  }
  const rest = { x: prediction.restX, y: prediction.restY, inPlay: true };
  if (distanceToButton(rest) <= SHEET.houseRadius) return 'DRAW';
  if (isInFreeGuardZone(rest)) return 'GUARD';
  if (rest.x < SHEET.guardZoneX) return 'TOO SOFT — HOGGED';
  if (rest.x > SHEET.backLineX) return 'THROUGH THE HOUSE';
  return 'DRAW WEIGHT';
}

function render() {
  const dpr = Number(canvas.dataset.dpr || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Camera: last-stone zoom toward the house + impact shake, canvas only.
  const zoom = game.cameraZoom || 1;
  const housePx = worldToScreen(view, SHEET.houseX, 0);
  view.zoom = zoom;
  view.zoomCx = housePx.x;
  view.zoomCy = housePx.y;
  if (zoom !== 1 || game.shake > 0) {
    const shakePx = game.shake * game.shake * 7;
    ctx.translate(housePx.x + (Math.random() - 0.5) * 2 * shakePx,
                  housePx.y + (Math.random() - 0.5) * 2 * shakePx);
    ctx.scale(zoom, zoom);
    ctx.translate(-housePx.x, -housePx.y);
  }
  renderSheet(ctx, view, game);
  renderStones(ctx, view, game, currentPrediction());
  // House cam in screen space: immune to drama zoom and impact shake.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (game.phase !== 'menu') drawHouseCam(ctx, view, game);
  if (game.phase !== 'menu') drawScorebug(ctx, view, game);
  updateHud(hud, game);
}

let lastTimestamp = performance.now();
let accumulator = 0;
function frame(now) {
  const elapsed = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  let timeScale = 1;
  if (game.hitStop > 0) {
    game.hitStop -= elapsed;
    timeScale = 0.06; // frozen beat on hard contact, sweep input still live
  } else if (game.drama > 0.4 && game.activeStone && game.activeStone.x > 20.5) {
    timeScale = 0.62; // last stone glides into the house in slow motion
  }
  accumulator += elapsed * timeScale;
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
if (['cover', 'aim', 'sweep', 'house', 'campaign', 'challenge',
     'impact-before', 'impact', 'impact-after'].includes(shotName)) {
  applyScreenshotScene(game, shotName);
  if (shotName === 'campaign') {
    // Ladder mid-climb for the screenshot: two skips beaten, third next.
    campaignProgress = {
      unlocked: 3, beaten: ['mina', 'bram'], wins: 2, losses: 1, champion: false,
    };
    selectedRivalId = 'kaito';
    selectedEnds = 8;
    selectedStones = 8;
    game.phase = 'shot';
    renderCampaignMenu();
    menuOverlay.classList.remove('hidden');
  }
} else {
  // First screen is the campaign ladder over a live sheet; Enter or
  // "Play selected skip" drops straight into the match.
  // A dressed sheet behind the ladder: guards up, both teams counting.
  for (const [team, x, y] of [
    ['aurora', 21.4, -0.7], ['amber', 22.1, 1.6],
    ['aurora', SHEET.houseX - 0.35, 1.05], ['amber', SHEET.houseX + 0.5, -0.95],
    ['amber', SHEET.houseX - 1.35, -1.25], ['aurora', SHEET.houseX + 1.55, 1.15],
  ]) game.stones.push(makeStone(team, x, y));
  game.feedback = 'Choose your skip — the ladder awaits.';
  game.hint = 'Beat each rival to unlock the next. Ice changes every end.';
  showMenu();
}
render();
requestAnimationFrame(frame);
