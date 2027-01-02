// Button Challenge: a solo six-stone accuracy game on the same sheet.
// Two rival guard stones are pre-placed in front of the house — thread
// draws around them, freeze onto them, or peel them away — and every
// Amber stone still in play at the end scores by how close it sits to
// the button. Medal tiers and a saved best give the mode a chase that
// the campaign ladder does not: pure draw weight, no opponent turns.

import { SHEET } from './config.js';
import { distanceToButton } from './physics.js';
import { isInFreeGuardZone } from './game-state.js';

export const CHALLENGE_STONES = 6;

// Points by resting distance to the button (metres, stylised).
export const CHALLENGE_RINGS = [
  { maxDist: 0.45, points: 25, label: 'on the button' },
  { maxDist: 0.9, points: 15, label: 'four-foot' },
  { maxDist: 1.8, points: 8, label: 'eight-foot' },
  { maxDist: SHEET.houseRadius + SHEET.stoneRadius, points: 4, label: 'in the house' },
];

export const CHALLENGE_TIERS = [
  { min: 90, name: 'Aurora' },
  { min: 60, name: 'Gold' },
  { min: 40, name: 'Silver' },
  { min: 25, name: 'Bronze' },
];

export function stoneChallengePoints(stone) {
  if (!stone.inPlay || stone.team !== 'amber') return 0;
  const dist = distanceToButton(stone);
  for (const ring of CHALLENGE_RINGS) {
    if (dist <= ring.maxDist) return ring.points;
  }
  if (isInFreeGuardZone(stone)) return 1;
  return 0;
}

// Live tally: points the stones on the ice would score if it ended now.
export function challengePoints(game) {
  return game.stones.reduce((sum, s) => sum + stoneChallengePoints(s), 0);
}

export function challengeTier(points) {
  return CHALLENGE_TIERS.find((t) => points >= t.min) || null;
}

export function nextTier(points) {
  const above = [...CHALLENGE_TIERS].reverse()
    .find((t) => points < t.min);
  return above || null;
}

const BEST_KEY = 'aurora-curling-challenge-best';

export function loadChallengeBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const value = raw === null ? 0 : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function recordChallengeBest(points) {
  const previous = loadChallengeBest();
  if (points <= previous) return { best: previous, isRecord: false };
  try {
    window.localStorage.setItem(BEST_KEY, String(points));
  } catch {
    // Storage may be unavailable (private mode); the run still counts.
  }
  return { best: points, isRecord: true };
}
