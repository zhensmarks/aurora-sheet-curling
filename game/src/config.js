// Shared sheet geometry, team identity, and tuning constants.
// World units are stylised metres: x runs hack -> house (left to right on
// screen), y runs across the sheet with positive y toward the bottom edge.

export const SHEET = {
  length: 30,          // playable length, x: 0..30
  halfWidth: 5.5,      // y: -5.5..5.5
  sideLine: 5.2,       // stones whose centre crosses this are out
  hackX: 1.2,
  releaseX: 3.2,       // where a thrown stone starts sliding
  nearHogX: 7.5,
  farHogX: 22.5,
  guardZoneX: 20.3,    // front of the free-guard zone; stopping short = hogged
  houseFrontX: 23.1,   // front edge of the house rings
  houseX: 25.8,        // button (centre of the house)
  houseY: 0,
  houseRadius: 2.7,
  ringRadii: [2.7, 1.8, 0.9, 0.3],
  backLineX: 28.7,     // centre past this = through the house, removed
  boardX: 29.9,
  stoneRadius: 0.37,
};

export const TEAMS = {
  amber: {
    id: 'amber', name: 'Amber', human: true,
    handle: '#f59e0b', handleDark: '#b45309', handleLight: '#fde68a',
    glow: 'rgba(245, 158, 11, 0.55)',
  },
  aurora: {
    id: 'aurora', name: 'Aurora', human: false,
    handle: '#14b8a6', handleDark: '#0f766e', handleLight: '#99f6e4',
    glow: 'rgba(20, 184, 166, 0.55)',
  },
};

export const MATCH = {
  ends: 4,
  stonesPerEnd: 6,
};

export const PHYSICS = {
  friction: 1.05,          // deceleration, units / s^2
  sweptFrictionScale: 0.78,
  sweptCurlScale: 0.45,
  curlStrength: 0.16,     // lateral acceleration at full spin, slow stone
  restitution: 0.92,       // stone-on-stone bounciness
  stopSpeed: 0.035,
  minThrowSpeed: 2.5,      // power 0
  maxThrowSpeed: 11.0,     // power 100
  fixedStep: 1 / 120,
};

// Difficulty changes both the Aurora skip's execution error and the ice
// itself: casual ice is slower and straighter, championship ice is keen
// (low friction) with a curl that really bites.
export const DIFFICULTIES = {
  casual: {
    id: 'casual', name: 'Casual',
    friction: 1.18, curlScale: 0.72, aiErrorScale: 2.3,
    blurb: 'Slow, straight ice · forgiving Aurora skip',
  },
  club: {
    id: 'club', name: 'Club',
    friction: 1.05, curlScale: 1.0, aiErrorScale: 1.0,
    blurb: 'Club ice · a fair fight',
  },
  championship: {
    id: 'championship', name: 'Championship',
    friction: 0.92, curlScale: 1.38, aiErrorScale: 0.42,
    blurb: 'Keen ice, big curl · ruthless Aurora skip',
  },
};

export function otherTeam(teamId) {
  return teamId === 'amber' ? 'aurora' : 'amber';
}

// Deterministic RNG so ice texture, speckles and stars are stable per seed.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
