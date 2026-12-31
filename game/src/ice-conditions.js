// Changing ice: every end is played on a named ice condition that is
// announced before the first stone and really changes the physics —
// friction, how hard the curl bites, and frost patches a stone can
// catch on its way down the sheet. Difficulty still scales on top.

import { mulberry32 } from './config.js';

export const ICE_CONDITIONS = [
  {
    id: 'keen', name: 'Keen & Glassy', icon: '◆',
    blurb: 'Fast ice — stones run long, draw weight is a whisper',
    frictionScale: 0.86, curlScale: 1.12, patches: 0,
  },
  {
    id: 'heavy-frost', name: 'Heavy Frost', icon: '❄',
    blurb: 'Slow, grippy ice — hit it firmer, curl dies early',
    frictionScale: 1.2, curlScale: 0.78, patches: 2,
  },
  {
    id: 'big-curl', name: 'Big Curl Night', icon: '↩',
    blurb: 'The curl bites hard as stones slow — aim wide',
    frictionScale: 1.0, curlScale: 1.48, patches: 0,
  },
  {
    id: 'patchy', name: 'Patchy Frost', icon: '▦',
    blurb: 'Frost patches grab stones — sweep through the pale ovals',
    frictionScale: 1.02, curlScale: 1.0, patches: 3,
  },
  {
    id: 'straight-slow', name: 'Straight & Slow', icon: '→',
    blurb: 'Honest, heavy ice — takeout weight travels, draws need muscle',
    frictionScale: 1.14, curlScale: 0.62, patches: 0,
  },
  {
    id: 'aurora-run', name: 'Aurora Run', icon: '✦',
    blurb: 'Slick and lively — everything curls, everything carries',
    frictionScale: 0.92, curlScale: 1.3, patches: 1,
  },
];

// Conditions rotate end by end from a per-match seed, so no two ends in
// a row play the same and the announcement always means a real change.
export function iceConditionForEnd(end, seed = 0) {
  const index = ((seed + end - 1) % ICE_CONDITIONS.length +
    ICE_CONDITIONS.length) % ICE_CONDITIONS.length;
  return ICE_CONDITIONS[index];
}

export function iceConditionById(id) {
  return ICE_CONDITIONS.find((c) => c.id === id) || ICE_CONDITIONS[0];
}

// Frost patches sit in the running lanes where a draw must cross them.
// Deterministic per (seed, end) so the preview, physics and AI all see
// the same sheet the player does.
export function frostPatchesFor(condition, seed = 0, end = 1) {
  if (!condition.patches) return [];
  const rng = mulberry32(918273 + seed * 131 + end * 7919);
  const patches = [];
  for (let i = 0; i < condition.patches; i++) {
    patches.push({
      x: 10.5 + rng() * 11,
      y: -3.1 + rng() * 6.2,
      rx: 1.15 + rng() * 0.85,
      ry: 0.75 + rng() * 0.55,
      frictionScale: 1.42,
      curlScale: 0.45,
      seed: Math.floor(rng() * 1e9),
    });
  }
  return patches;
}

// The physics environment for a throw: difficulty ice, bent by this
// end's condition, with its frost patches attached.
export function buildIceEnv(difficulty, condition, seed = 0, end = 1) {
  return {
    id: difficulty.id,
    conditionId: condition.id,
    conditionName: condition.name,
    friction: difficulty.friction * condition.frictionScale,
    curlScale: difficulty.curlScale * condition.curlScale,
    aiErrorScale: difficulty.aiErrorScale,
    patches: frostPatchesFor(condition, seed, end),
  };
}

export function describeIce(condition) {
  return `${condition.icon} Ice: ${condition.name} — ${condition.blurb}.`;
}
