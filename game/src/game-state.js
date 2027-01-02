// Match state and curling rules: ends, hammer, throw order, hog/out
// removal, and end scoring. No rendering or DOM here.

import { SHEET, MATCH, TEAMS, DIFFICULTIES, otherTeam } from './config.js';
import { ICE_CONDITIONS, buildIceEnv } from './ice-conditions.js';
import { distanceToButton, isInHouse } from './physics.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team, x, y,
    vx: 0, vy: 0,
    spin: 0,
    rotation: (nextStoneId * 0.7) % (Math.PI * 2),
    inPlay: true,
    contact: false,   // has touched another stone this shot
    thrown: false,    // is the stone delivered on the current shot
    fade: 1,
    squash: 0,        // impact squash timer (rendering only)
  };
}

export function createMatch(options = {}) {
  const iceSeed = options.iceSeed ?? Math.floor(Math.random() * 6);
  const iceCondition = options.iceCondition || ICE_CONDITIONS[0];
  return {
    phase: 'aim',           // aim | charging | sliding | ai-aim | banner | over | shot
    end: 1,
    hammer: 'aurora',       // Aurora holds the hammer, so Amber throws first
    scores: { amber: [], aurora: [] },   // points per completed end
    thrown: { amber: 0, aurora: 0 },     // stones delivered this end
    stones: [],
    activeStone: null,
    aimAngle: 0,
    spin: 0.6,
    power: 0,
    chargeDirection: 1,
    sweeping: false,
    brush: { x: 0, y: 0, side: 0 },
    trails: [],             // glossy swept-ice trails { points, alpha, persistent }
    particles: [],
    feedback: 'Welcome to the sheet.',
    hint: 'Move the mouse to aim, hold to charge, release to throw.',
    shotCall: 'Draw to the button and take the hammer home.',
    banner: null,           // { title, sub } while an end/match banner shows
    bannerTimer: 0,
    aiTimer: 0,
    aiPlan: null,
    removedThisShot: [],
    shotKind: 'draw',
    time: 0,
    muted: false,
    shotMode: null,         // screenshot scene name, or null in a real game
    highlightScoring: false,
    coverTitle: false,
    // v2: difficulty + ice, impact FX, last-stone drama, stats/history
    difficulty: options.difficulty || 'club',
    // v3: campaign rival, match length options, changing ice per end
    mode: options.mode || 'quick',          // campaign | quick
    rival: options.rival || null,           // rival skip object (campaign.js)
    endsTotal: options.ends || MATCH.ends,
    stonesPerEnd: options.stones || MATCH.stonesPerEnd,
    iceSeed,
    iceCondition,
    campaignRecorded: false,
    ice: buildIceEnv(DIFFICULTIES[options.difficulty || 'club'],
      iceCondition, iceSeed, 1),
    fx: [],                 // impact flashes / shockwave rings / frost residue
    hitStop: 0,
    shake: 0,
    cameraZoom: 1,
    drama: 0,               // 0..1 last-stone presentation intensity
    lastStone: false,
    shotType: 'DRAW',       // automatic shot callout from the aim preview
    preShot: null,          // snapshot for free-guard-zone restoration
    deliveredBeforeShot: 0,
    touchAimLocked: false,
    stats: {
      amber: { shots: 0, inHouse: 0, guards: 0, takeouts: 0, hogged: 0 },
      aurora: { shots: 0, inHouse: 0, guards: 0, takeouts: 0, hogged: 0 },
    },
    history: [],            // short shot log, newest last
    // v4: broadcast house cam, replay ghost, arena crowd
    houseCam: true,         // picture-in-picture house close-up (C toggles)
    shotPath: [],           // active stone's path this delivery {x,y,t}
    ghost: null,            // replay of the last delivery {points,team,t,point}
    crowd: 0,               // 0..1 crowd excitement, decays; bounce + flags
    // v5: broadcast scorebug, shot tracer, celebration, button challenge
    celebrate: 0,           // 0..1 aurora-burst celebration over the house
    challengeBest: 0,       // saved Button Challenge best (challenge.js)
  };
}

export function totalScore(game, team) {
  return game.scores[team].reduce((sum, n) => sum + n, 0);
}

// Non-hammer throws first each end; teams then alternate, so the hammer
// team delivers the final stone.
export function currentThrower(game) {
  // Button Challenge is solo: Amber delivers every stone.
  if (game.mode === 'challenge') {
    return game.thrown.amber >= game.stonesPerEnd ? null : 'amber';
  }
  const delivered = game.thrown.amber + game.thrown.aurora;
  if (delivered >= game.stonesPerEnd * 2) return null;
  return delivered % 2 === 0 ? otherTeam(game.hammer) : game.hammer;
}

export function stonesRemaining(game, team) {
  return game.stonesPerEnd - game.thrown[team];
}

export function endIsComplete(game) {
  return currentThrower(game) === null;
}

export function resetEnd(game) {
  game.stones = [];
  game.thrown = { amber: 0, aurora: 0 };
  game.activeStone = null;
  game.trails = [];
  game.ghost = null;
  game.highlightScoring = false;
  game.removedThisShot = [];
}

// Stones in the house sorted by distance to the button, closest first.
export function houseStones(game) {
  return game.stones
    .filter((s) => s.inPlay && isInHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
}

// Only the closest team scores: one point for each of its stones that is
// closer than the opponent's best. No stones in the house = blank end.
export function scoreEnd(game) {
  const inHouse = houseStones(game);
  if (inHouse.length === 0) return { team: null, points: 0, scoring: [] };
  const scoringTeam = inHouse[0].team;
  const scoring = [];
  for (const stone of inHouse) {
    if (stone.team !== scoringTeam) break;
    scoring.push(stone);
  }
  return { team: scoringTeam, points: scoring.length, scoring };
}

// Apply end scoring and decide the next hammer: the team that did not
// score gets it; a blank end keeps the hammer where it is.
export function applyEndScore(game) {
  const result = scoreEnd(game);
  game.scores.amber.push(result.team === 'amber' ? result.points : 0);
  game.scores.aurora.push(result.team === 'aurora' ? result.points : 0);
  if (result.team) game.hammer = otherTeam(result.team);
  return result;
}

export function matchWinner(game) {
  const amber = totalScore(game, 'amber');
  const aurora = totalScore(game, 'aurora');
  if (amber === aurora) return null;
  return amber > aurora ? 'amber' : 'aurora';
}

// A stone is out when its centre crosses a side line or the back line.
export function isOutOfPlay(stone) {
  return Math.abs(stone.y) > SHEET.sideLine || stone.x > SHEET.backLineX;
}

// After everything stops: hogged stones (stopped short of the far hog
// line without contact) and out stones are removed. Returns a list of
// { stone, reason } for feedback text.
export function resolveStoppedStones(game) {
  const removed = [];
  for (const stone of game.stones) {
    if (!stone.inPlay) continue;
    if (isOutOfPlay(stone)) {
      stone.inPlay = false;
      removed.push({ stone, reason: 'out' });
    } else if (stone.thrown && !stone.contact && stone.x < SHEET.guardZoneX) {
      stone.inPlay = false;
      removed.push({ stone, reason: 'hogged' });
    }
  }
  return removed;
}

export function teamName(team, game = null) {
  if (team === 'aurora' && game && game.rival) return game.rival.name;
  return TEAMS[team].name;
}

// Free guard zone: the band in front of the house. During the first four
// deliveries of an end an opponent stone resting there may not be removed.
export function isInFreeGuardZone(stone) {
  return stone.inPlay &&
    stone.x >= SHEET.guardZoneX && stone.x <= SHEET.houseFrontX &&
    Math.abs(stone.y) <= 2.6 &&
    distanceToButton(stone) > SHEET.houseRadius;
}

export function freeGuardZoneActive(game) {
  return game.thrown.amber + game.thrown.aurora < 4;
}
