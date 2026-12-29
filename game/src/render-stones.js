// Stones with coloured handles, the sweeping brush, aim prediction
// dots, ice-spray particles, and drifting snow sparkle.

import { SHEET, TEAMS, mulberry32, clamp } from './config.js';
import { worldToScreen } from './render-sheet.js';
import { distanceToButton } from './physics.js';

function drawStone(ctx, view, stone, game) {
  const p = worldToScreen(view, stone.x, stone.y);
  const r = SHEET.stoneRadius * view.scale;
  const team = TEAMS[stone.team];

  // Contact shadow, offset away from the floodlights.
  ctx.save();
  ctx.globalAlpha = 0.34 * stone.fade;
  ctx.fillStyle = '#06222f';
  ctx.beginPath();
  ctx.ellipse(p.x + r * 0.22, p.y + r * 0.34, r * 1.02, r * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = stone.fade;

  // Granite body with a polished top face.
  const body = ctx.createRadialGradient(
    p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r * 1.05);
  body.addColorStop(0, '#aebfc7');
  body.addColorStop(0.55, '#728894');
  body.addColorStop(0.85, '#465a66');
  body.addColorStop(1, '#2e404c');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 30, 42, 0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Granite speckles, fixed per stone so they rotate with it.
  const rng = mulberry32(stone.id * 131 + 17);
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.97, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(p.x, p.y);
  ctx.rotate(stone.rotation);
  for (let i = 0; i < 26; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * r * 0.92;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(230,242,246,0.5)' : 'rgba(24,42,54,0.45)';
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * dist, Math.sin(angle) * dist, 0.8 + rng() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Coloured band and gooseneck handle, seen from above.
  ctx.strokeStyle = team.handle;
  ctx.lineWidth = r * 0.30;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.86, -2.4, -1.2);
  ctx.stroke();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(stone.rotation);
  const handleGrad = ctx.createLinearGradient(-r * 0.55, 0, r * 0.55, 0);
  handleGrad.addColorStop(0, team.handleDark);
  handleGrad.addColorStop(0.5, team.handleLight);
  handleGrad.addColorStop(1, team.handle);
  ctx.fillStyle = handleGrad;
  ctx.strokeStyle = 'rgba(20, 30, 38, 0.55)';
  ctx.lineWidth = 1;
  // Grip bar across the centre with two posts.
  roundRectPath(ctx, -r * 0.58, -r * 0.17, r * 1.16, r * 0.34, r * 0.17);
  ctx.fill();
  ctx.stroke();
  for (const px of [-r * 0.42, r * 0.42]) {
    ctx.fillStyle = team.handleDark;
    ctx.beginPath();
    ctx.arc(px, 0, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Active stone gets a soft team glow; scoring stones pulse at end.
  const isActive = game.activeStone === stone &&
    (game.phase === 'aim' || game.phase === 'charging' ||
     game.phase === 'ai-aim' || game.phase === 'shot');
  const isScoring = game.highlightScoring &&
    distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius;
  if (isActive || isScoring) {
    const pulse = 1 + Math.sin(game.time * 4) * 0.06;
    ctx.strokeStyle = team.glow;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.38 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Predicted curling path: fading dots plus a resting-point marker, or a
// burst marker where the stone would first make contact.
export function drawAimPrediction(ctx, view, prediction, team) {
  if (!prediction) return;
  const points = prediction.points;
  points.forEach((point, i) => {
    if (i === 0) return;
    const p = worldToScreen(view, point.x, point.y);
    const t = i / points.length;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.85 - t * 0.45})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.4 - t * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = TEAMS[team].handle;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.7 - t * 0.6, 0, Math.PI * 2);
    ctx.fill();
  });

  const rest = worldToScreen(view, prediction.restX, prediction.restY);
  ctx.save();
  if (prediction.hitStone) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(rest.x + Math.cos(a) * 7, rest.y + Math.sin(a) * 7);
      ctx.lineTo(rest.x + Math.cos(a) * 13, rest.y + Math.sin(a) * 13);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rest.x, rest.y, SHEET.stoneRadius * view.scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rest.x - 6, rest.y); ctx.lineTo(rest.x + 6, rest.y);
    ctx.moveTo(rest.x, rest.y - 6); ctx.lineTo(rest.x, rest.y + 6);
    ctx.stroke();
  }
  ctx.restore();
}

// The broom: head scrubbing ahead of the stone, handle angled back to
// the sweeper. Scrub oscillation sells the effort.
export function drawBrush(ctx, view, game) {
  if (!game.sweeping || !game.activeStone) return;
  const stone = game.activeStone;
  const scrub = Math.sin(game.time * 34) * 0.13;
  const brushX = stone.x + 0.92;
  const brushY = clamp(game.brush.y, stone.y - 1.3, stone.y + 1.3) + scrub;
  const head = worldToScreen(view, brushX, brushY);
  const headW = 0.34 * view.scale;
  const headH = 1.05 * view.scale;

  ctx.save();
  // Handle reaching back and up toward the sweeper.
  const grip = worldToScreen(view, brushX - 2.5, brushY - 1.9);
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = Math.max(3, 0.09 * view.scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(head.x, head.y);
  ctx.lineTo(grip.x, grip.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 220, 170, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(head.x, head.y - 2);
  ctx.lineTo(grip.x, grip.y - 2);
  ctx.stroke();

  // Shadow, then the brush head with bristle stripes.
  ctx.fillStyle = 'rgba(6, 34, 47, 0.35)';
  roundRectPath(ctx, head.x - headW / 2 + 3, head.y - headH / 2 + 5, headW, headH, 5);
  ctx.fill();
  const headGrad = ctx.createLinearGradient(head.x - headW / 2, 0, head.x + headW / 2, 0);
  headGrad.addColorStop(0, '#0f766e');
  headGrad.addColorStop(0.5, '#2dd4bf');
  headGrad.addColorStop(1, '#0d9488');
  ctx.fillStyle = headGrad;
  roundRectPath(ctx, head.x - headW / 2, head.y - headH / 2, headW, headH, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4, 47, 46, 0.6)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240, 253, 250, 0.65)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const y = head.y - headH / 2 + (i + 0.5) * (headH / 7);
    ctx.beginPath();
    ctx.moveTo(head.x - headW / 2 + 2, y);
    ctx.lineTo(head.x + headW / 2 - 2, y);
    ctx.stroke();
  }
  ctx.restore();
}

export function spawnIceSpray(game, x, y, strength) {
  const count = Math.min(26, 6 + Math.round(strength * 6));
  for (let i = 0; i < count; i++) {
    if (game.particles.length > 320) return;
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * (0.8 + strength * 0.5);
    game.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.5,
      maxLife: 0.95,
      size: 1 + Math.random() * 2.2,
      kind: 'spray',
    });
  }
}

export function updateParticles(game, dt) {
  for (const particle of game.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= Math.pow(0.12, dt);
    particle.vy *= Math.pow(0.12, dt);
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

function drawParticles(ctx, view, game) {
  for (const particle of game.particles) {
    const p = worldToScreen(view, particle.x, particle.y);
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.fillStyle = `rgba(240, 253, 255, ${0.85 * alpha})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Drifting snow sparkle over the whole rink, seeded so it is stable.
function drawSnow(ctx, view, time) {
  const rng = mulberry32(31337);
  for (let i = 0; i < 70; i++) {
    const seedX = rng();
    const seedY = rng();
    const fall = (seedY + time * (0.008 + rng() * 0.012)) % 1;
    const x = (seedX + Math.sin(time * 0.4 + i) * 0.006) * view.width;
    const y = fall * view.height;
    ctx.fillStyle = `rgba(240, 253, 255, ${0.16 + 0.3 * Math.abs(Math.sin(time + i * 2.1))})`;
    ctx.beginPath();
    ctx.arc(x, y, 1 + (i % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function renderStones(ctx, view, game, prediction) {
  if (prediction && game.activeStone) {
    drawAimPrediction(ctx, view, prediction, game.activeStone.team);
  }
  const sorted = [...game.stones]
    .filter((s) => s.inPlay || s.fade > 0)
    .sort((a, b) => a.y - b.y);
  for (const stone of sorted) drawStone(ctx, view, stone, game);
  drawBrush(ctx, view, game);
  drawParticles(ctx, view, game);
  drawSnow(ctx, view, game.time);
}
