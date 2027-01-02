// Stones with coloured handles, the sweeping brush, aim prediction
// dots, ice-spray particles, and drifting snow sparkle.

import { SHEET, TEAMS, mulberry32, clamp } from './config.js';
import { worldToScreen } from './render-sheet.js';
import { distanceToButton } from './physics.js';

function drawStone(ctx, view, stone, game) {
  const p = worldToScreen(view, stone.x, stone.y);
  const r = SHEET.stoneRadius * view.scale;
  const team = TEAMS[stone.team];

  // Planar reflection: a team-tinted sheen streak mirrored on the glossy
  // ice below the granite, fading with distance — the stone reads as
  // sitting on polished ice, not pasted over it.
  ctx.save();
  ctx.globalAlpha = 0.20 * stone.fade;
  const refl = ctx.createLinearGradient(0, p.y + r * 0.55, 0, p.y + r * 2.5);
  refl.addColorStop(0, team.handle);
  refl.addColorStop(0.45, 'rgba(165, 243, 252, 0.55)');
  refl.addColorStop(1, 'rgba(165, 243, 252, 0)');
  ctx.fillStyle = refl;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + r * 1.45, r * 0.82, r * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Contact shadow / AO: a tight dark core where granite meets ice plus a
  // softer directional cast, so the stone sits ON the sheet.
  ctx.save();
  ctx.globalAlpha = 0.30 * stone.fade;
  ctx.fillStyle = '#06222f';
  ctx.beginPath();
  ctx.ellipse(p.x + r * 0.30, p.y + r * 0.44, r * 1.12, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.42 * stone.fade;
  ctx.beginPath();
  ctx.ellipse(p.x + r * 0.10, p.y + r * 0.20, r * 0.96, r * 0.80, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Impact squash: brief anticipation/recoil deformation after a hit.
  const squash = stone.squash > 0 ? Math.sin(Math.min(1, stone.squash / 0.16) * Math.PI) * 0.10 : 0;
  if (squash > 0) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1 + squash, 1 - squash);
    ctx.translate(-p.x, -p.y);
  }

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
  // Aurora rim light on the upper-left edge lifts granite off the ice.
  ctx.strokeStyle = 'rgba(165, 243, 252, 0.55)';
  ctx.lineWidth = Math.max(1.2, r * 0.07);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.97, Math.PI * 0.95, Math.PI * 1.55);
  ctx.stroke();
  ctx.restore();
  if (squash > 0) ctx.restore();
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

// Shot tracer: the predicted curling path as a broadcast tracer ribbon —
// a wide soft glow, a bright core with energy flowing toward the house,
// chevrons marking the curl, and a translucent ghost stone where the
// delivery would rest, tagged with its distance to the button. Contact
// predictions end in a burst marker on the target stone instead.
export function drawAimPrediction(ctx, view, prediction, team, game) {
  if (!prediction || prediction.points.length < 2) return;
  const time = game ? game.time : 0;
  const teamInfo = TEAMS[team];
  const pts = prediction.points.map((pt) => worldToScreen(view, pt.x, pt.y));
  const tracePath = () => {
    ctx.beginPath();
    pts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Outer glow, then team-colour body, then a white-hot core.
  ctx.globalCompositeOperation = 'lighter';
  tracePath();
  ctx.strokeStyle = teamInfo.glow;
  ctx.lineWidth = 11;
  ctx.globalAlpha = 0.35;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  tracePath();
  ctx.strokeStyle = teamInfo.handle;
  ctx.lineWidth = 4.6;
  ctx.globalAlpha = 0.88;
  ctx.stroke();
  tracePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 1;
  ctx.stroke();
  // Energy flow: bright dashes streaming toward the resting point.
  tracePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3.4;
  ctx.setLineDash([2, 15]);
  ctx.lineDashOffset = -(time * 64) % 17;
  ctx.stroke();
  ctx.setLineDash([]);
  // Curl chevrons along the line, angled with the local direction.
  ctx.strokeStyle = 'rgba(4, 47, 66, 0.75)';
  ctx.lineWidth = 2;
  for (let i = 6; i < pts.length - 2; i += 7) {
    const a = Math.atan2(pts[i + 1].y - pts[i - 1].y, pts[i + 1].x - pts[i - 1].x);
    const p = pts[i];
    for (const side of [-0.62, 0.62]) {
      ctx.beginPath();
      ctx.moveTo(p.x - Math.cos(a + side) * 6.5, p.y - Math.sin(a + side) * 6.5);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }
  ctx.restore();

  const rest = worldToScreen(view, prediction.restX, prediction.restY);
  const r = SHEET.stoneRadius * view.scale;
  ctx.save();
  if (prediction.hitStone) {
    // Contact burst on the target, pulsing so the call reads at a glance.
    const pulse = 1 + Math.sin(time * 6) * 0.14;
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + time * 0.8;
      ctx.beginPath();
      ctx.moveTo(rest.x + Math.cos(a) * r * 0.75 * pulse,
        rest.y + Math.sin(a) * r * 0.75 * pulse);
      ctx.lineTo(rest.x + Math.cos(a) * r * 1.3 * pulse,
        rest.y + Math.sin(a) * r * 1.3 * pulse);
      ctx.stroke();
    }
    drawTracerChip(ctx, rest.x, rest.y - r - 16, 'CONTACT');
  } else {
    // Ghost stone at the predicted rest: granite disc, team band, handle
    // bar, and a breathing ring — where this weight and line would stop.
    const pulse = 1 + Math.sin(time * 4.2) * 0.07;
    ctx.strokeStyle = teamInfo.handle;
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(rest.x, rest.y, r * 1.32 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#e8f4f8';
    ctx.beginPath();
    ctx.arc(rest.x, rest.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = teamInfo.handle;
    ctx.lineWidth = r * 0.3;
    ctx.beginPath();
    ctx.arc(rest.x, rest.y, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = teamInfo.handle;
    roundRectPath(ctx, rest.x - r * 0.55, rest.y - r * 0.16, r * 1.1, r * 0.32, r * 0.16);
    ctx.fill();
    ctx.globalAlpha = 1;
    const dist = Math.hypot(prediction.restX - SHEET.houseX,
      prediction.restY - SHEET.houseY);
    const label = dist <= SHEET.houseRadius + SHEET.stoneRadius
      ? `${dist.toFixed(2)} m to button`
      : prediction.restX < SHEET.guardZoneX ? 'short — hogged'
        : prediction.restX > SHEET.backLineX ? 'through the house'
          : 'guard weight';
    drawTracerChip(ctx, rest.x, rest.y - r - 16, label);
  }
  ctx.restore();
}

function drawTracerChip(ctx, cx, cy, label) {
  ctx.save();
  ctx.font = '800 11.5px "Segoe UI", Arial, sans-serif';
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = 'rgba(4, 24, 38, 0.9)';
  roundRectPath(ctx, cx - w / 2, cy - 10, w, 20, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(252, 211, 77, 0.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#fef3c7';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + 4);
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

export function spawnIceSpray(game, x, y, strength, direction = null, spin = 0) {
  const count = Math.min(34, 8 + Math.round(strength * 7));
  for (let i = 0; i < count; i++) {
    if (game.particles.length > 340) return;
    // Spray fans along the impact normal, then curls with the stone's spin
    // (curl-noise style) instead of flying in straight lines.
    const base = direction === null ? Math.random() * Math.PI * 2
      : direction + (Math.random() - 0.5) * 2.4;
    const speed = 0.6 + Math.random() * (0.9 + strength * 0.55);
    game.particles.push({
      x, y,
      vx: Math.cos(base) * speed,
      vy: Math.sin(base) * speed,
      swirl: (spin || (Math.random() < 0.5 ? -0.6 : 0.6)) * (2.2 + Math.random() * 2.4),
      life: 0.45 + Math.random() * 0.55,
      maxLife: 1.0,
      size: 1 + Math.random() * 2.4,
      kind: 'spray',
    });
  }
}

// Pull-in anticipation: a few ice crystals get sucked toward the contact
// point in the frames just before a hard collision.
export function spawnPullIn(game, x, y) {
  for (let i = 0; i < 3; i++) {
    if (game.particles.length > 340) return;
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.55 + Math.random() * 0.5;
    game.particles.push({
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist,
      vx: -Math.cos(angle) * 2.6,
      vy: -Math.sin(angle) * 2.6,
      swirl: 3.2,
      life: 0.22,
      maxLife: 0.22,
      size: 1 + Math.random() * 1.6,
      kind: 'pull',
    });
  }
}

// Impact choreography: white flash -> shockwave rings -> frost residue
// that spreads, then fades. Capped so big ends stay cheap.
export function spawnImpactFx(game, impact) {
  const strength = clamp(impact.strength, 0, 5);
  game.fx.push({ kind: 'flash', x: impact.x, y: impact.y, age: 0, life: 0.16, strength });
  game.fx.push({ kind: 'ring', x: impact.x, y: impact.y, age: 0, life: 0.55, strength });
  game.fx.push({ kind: 'ring', x: impact.x, y: impact.y, age: -0.09, life: 0.7, strength: strength * 0.7 });
  game.fx.push({
    kind: 'residue', x: impact.x, y: impact.y, age: 0, life: 3.2,
    strength, seed: Math.floor(Math.random() * 1e9),
    angle: impact.angle || 0,
  });
  // Directional spikes: long low streaks skimming the ice away from the
  // contact, delayed a beat behind the flash (impact choreography).
  game.fx.push({
    kind: 'spikes', x: impact.x, y: impact.y, age: -0.05, life: 0.42,
    strength, seed: Math.floor(Math.random() * 1e9),
    angle: impact.angle || 0,
  });
  if (game.fx.length > 24) game.fx.splice(0, game.fx.length - 24);
}

export function updateFx(game, dt) {
  for (const fx of game.fx) fx.age += dt;
  game.fx = game.fx.filter((fx) => fx.age < fx.life);
  for (const stone of game.stones) {
    if (stone.squash > 0) stone.squash = Math.max(0, stone.squash - dt);
  }
}

function drawFxUnder(ctx, view, game) {
  for (const fx of game.fx) {
    if (fx.age < 0) continue;
    const p = worldToScreen(view, fx.x, fx.y);
    const t = fx.age / fx.life;
    if (fx.kind === 'residue') {
      // Frost/scratch residue: branching crystal cracks that spread from
      // the contact point, hold, then melt away.
      const spread = Math.min(1, fx.age / 0.5);
      const fade = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
      const rng = mulberry32(fx.seed);
      ctx.save();
      ctx.globalAlpha = 0.55 * fade;
      const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, view.scale * (0.5 + fx.strength * 0.16));
      halo.addColorStop(0, 'rgba(255,255,255,0.38)');
      halo.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(p.x, p.y, view.scale * (0.5 + fx.strength * 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(240, 253, 255, 0.85)';
      for (let i = 0; i < 9; i++) {
        const a = fx.angle + (i / 9) * Math.PI * 2 + (rng() - 0.5) * 0.5;
        const len = view.scale * (0.35 + rng() * 0.55) * spread * (0.7 + fx.strength * 0.12);
        ctx.lineWidth = 1.4 + rng() * 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        const midX = p.x + Math.cos(a) * len * 0.55;
        const midY = p.y + Math.sin(a) * len * 0.55;
        ctx.lineTo(midX, midY);
        ctx.lineTo(p.x + Math.cos(a + 0.35) * len, p.y + Math.sin(a + 0.35) * len);
        ctx.moveTo(midX, midY);
        ctx.lineTo(midX + Math.cos(a - 0.7) * len * 0.4, midY + Math.sin(a - 0.7) * len * 0.4);
        ctx.stroke();
      }
      ctx.restore();
    } else if (fx.kind === 'ring') {
      // Shockwave: an expanding elliptical ground wave, thinning as it goes.
      const ease = 1 - Math.pow(1 - t, 3);
      const radius = view.scale * (0.25 + ease * (0.9 + fx.strength * 0.38));
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.75;
      ctx.strokeStyle = '#e0fbff';
      ctx.lineWidth = Math.max(1, (1 - t) * 5);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, radius, radius * 0.82, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = (1 - t) * 0.35;
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = Math.max(1, (1 - t) * 9);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, radius * 0.92, radius * 0.76, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawFxOver(ctx, view, game) {
  for (const fx of game.fx) {
    if (fx.age < 0) continue;
    if (fx.kind === 'spikes') {
      const p = worldToScreen(view, fx.x, fx.y);
      const t = fx.age / fx.life;
      const rng = mulberry32(fx.seed);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < 11; i++) {
        // Fan around the impact direction, hugging the ice plane.
        const a = fx.angle + (rng() - 0.5) * 2.1;
        const len = view.scale * (0.5 + rng() * 1.15) *
          (0.45 + fx.strength * 0.16) * (0.35 + t * 0.85);
        const start = view.scale * 0.16;
        ctx.strokeStyle = `rgba(207, 250, 254, ${(1 - t) * 0.8})`;
        ctx.lineWidth = Math.max(1, (1 - t) * 3.2);
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(a) * start, p.y + Math.sin(a) * start * 0.8);
        ctx.lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len * 0.8);
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }
    if (fx.kind !== 'flash') continue;
    const p = worldToScreen(view, fx.x, fx.y);
    const t = fx.age / fx.life;
    // Short white star flash + dynamic light pool on the ice.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lightR = view.scale * (0.62 + fx.strength * 0.17);
    const light = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, lightR);
    light.addColorStop(0, `rgba(255, 250, 220, ${0.34 * (1 - t)})`);
    light.addColorStop(0.5, `rgba(165, 243, 252, ${0.16 * (1 - t)})`);
    light.addColorStop(1, 'rgba(165,243,252,0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(p.x, p.y, lightR, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = (1 - t) * 0.95;
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      const len = view.scale * (0.28 + fx.strength * 0.10) * (1 - t * 0.4);
      ctx.lineWidth = 2.6 - t * 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * len * 0.25, p.y + Math.sin(a) * len * 0.25);
      ctx.lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function updateParticles(game, dt) {
  for (const particle of game.particles) {
    particle.life -= dt;
    // Curl: rotate the velocity vector so spray spirals with the spin.
    if (particle.swirl) {
      const rot = particle.swirl * dt;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const vx = particle.vx * cos - particle.vy * sin;
      particle.vy = particle.vx * sin + particle.vy * cos;
      particle.vx = vx;
    }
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

// Replay ghost: the last delivery re-runs as a translucent stone on a
// dashed path while the next skip aims — read the line you just threw.
function drawGhost(ctx, view, game) {
  const ghost = game.ghost;
  if (!ghost || !ghost.points || ghost.points.length < 2) return;
  const team = TEAMS[ghost.team];
  ctx.save();
  ctx.strokeStyle = team.glow;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 6]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ghost.points.forEach((point, i) => {
    const p = worldToScreen(view, point.x, point.y);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  if (ghost.point) {
    const p = worldToScreen(view, ghost.point.x, ghost.point.y);
    const r = SHEET.stoneRadius * view.scale;
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#dbeafe';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = team.handle;
    ctx.lineWidth = r * 0.3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f0fdfa';
    ctx.font = `800 ${Math.max(9, view.scale * 0.34)}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(4, 24, 38, 0.9)';
    ctx.shadowBlur = 4;
    ctx.fillText('REPLAY', p.x, p.y - r - 7);
  }
  ctx.restore();
}

// End-of-end measurement: dashed lines from the button to each counting
// stone with its distance, so the score on the banner is provable.
function drawMeasurement(ctx, view, game) {
  if (!game.highlightScoring) return;
  const ranked = game.stones
    .filter((s) => s.inPlay)
    .map((s) => ({ stone: s, dist: distanceToButton(s) }))
    .sort((a, b) => a.dist - b.dist);
  if (!ranked.length || ranked[0].dist > SHEET.houseRadius + SHEET.stoneRadius) return;
  const scoringTeam = ranked[0].stone.team;
  const centre = worldToScreen(view, SHEET.houseX, SHEET.houseY);
  ctx.save();
  ctx.font = `800 ${Math.max(10, view.scale * 0.38)}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'center';
  let labelled = 0;
  for (const entry of ranked) {
    if (entry.stone.team !== scoringTeam) break;
    if (entry.dist > SHEET.houseRadius + SHEET.stoneRadius) break;
    labelled += 1;
    const p = worldToScreen(view, entry.stone.x, entry.stone.y);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(centre.x, centre.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (labelled > 4) continue; // line only beyond four labels
    const label = `${entry.dist.toFixed(2)} m`;
    const lx = (centre.x + p.x) / 2;
    const ly = (centre.y + p.y) / 2 - 8 - (labelled % 2) * 14;
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = 'rgba(4, 24, 38, 0.88)';
    roundRectPath(ctx, lx - w / 2, ly - 13, w, 19, 6);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(label, lx, ly + 1.5);
  }
  ctx.restore();
}

// Motion ribbon behind a fast sliding stone: fading ghost discs sampled
// from the delivery path (per-object motion blur), plus a spray fan off
// the running band. Sells weight — a takeout streaks, a draw glides.
function drawSpeedRibbon(ctx, view, game) {
  const stone = game.activeStone;
  if (!stone || !stone.inPlay || game.phase !== 'sliding') return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 2.4 || !game.shotPath || game.shotPath.length < 3) return;
  const team = TEAMS[stone.team];
  const r = SHEET.stoneRadius * view.scale;
  const recent = game.shotPath.slice(-14);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  recent.forEach((point, i) => {
    const t = (i + 1) / recent.length;
    const p = worldToScreen(view, point.x, point.y);
    ctx.globalAlpha = 0.16 * t * Math.min(1, speed / 6);
    ctx.fillStyle = team.handle;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * (0.55 + t * 0.4), r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

// End-of-end celebration: aurora rays burst from the house and ice
// crystals drift down over the counting stones while the banner shows.
// Deterministic in game.time so screenshot scenes can freeze it.
function drawCelebration(ctx, view, game) {
  const level = game.celebrate || 0;
  if (level <= 0.02) return;
  const centre = worldToScreen(view, SHEET.houseX, SHEET.houseY);
  const baseR = SHEET.houseRadius * view.scale;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Rotating aurora rays.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + game.time * 0.35;
    const len = baseR * (1.25 + 0.35 * Math.sin(game.time * 2.4 + i * 1.7));
    const grad = ctx.createLinearGradient(
      centre.x, centre.y,
      centre.x + Math.cos(a) * len, centre.y + Math.sin(a) * len);
    const color = i % 2 ? '94, 234, 212' : '252, 211, 77';
    grad.addColorStop(0, `rgba(${color}, ${0.5 * level})`);
    grad.addColorStop(1, `rgba(${color}, 0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(centre.x + Math.cos(a) * baseR * 0.35,
      centre.y + Math.sin(a) * baseR * 0.35);
    ctx.lineTo(centre.x + Math.cos(a) * len, centre.y + Math.sin(a) * len);
    ctx.stroke();
  }
  // Falling ice-crystal confetti over the house end.
  const rng = mulberry32(20270102);
  for (let i = 0; i < 130; i++) {
    const seedX = rng();
    const seedY = rng();
    const speed = 0.05 + rng() * 0.07;
    const fall = (seedY + game.time * speed) % 1;
    const x = centre.x + (seedX - 0.5) * baseR * 3.4 +
      Math.sin(game.time * 1.6 + i * 2.3) * 7;
    const y = centre.y - baseR * 1.9 + fall * baseR * 3.8;
    const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(game.time * 3 + i * 1.9));
    ctx.globalAlpha = level * twinkle;
    ctx.fillStyle = i % 3 === 0 ? '#fcd34d' : i % 3 === 1 ? '#5eead4' : '#e0fbff';
    const size = 2.2 + (i % 4) * 1.1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(game.time * (1 + (i % 5) * 0.4) + i);
    ctx.fillRect(-size, -size * 0.32, size * 2, size * 0.64);
    ctx.restore();
  }
  ctx.restore();
}

export function renderStones(ctx, view, game, prediction) {
  drawFxUnder(ctx, view, game);
  drawGhost(ctx, view, game);
  if (prediction && game.activeStone) {
    drawAimPrediction(ctx, view, prediction, game.activeStone.team, game);
  }
  drawSpeedRibbon(ctx, view, game);
  const sorted = [...game.stones]
    .filter((s) => s.inPlay || s.fade > 0)
    .sort((a, b) => a.y - b.y);
  for (const stone of sorted) drawStone(ctx, view, stone, game);
  drawMeasurement(ctx, view, game);
  drawCelebration(ctx, view, game);
  drawBrush(ctx, view, game);
  drawFxOver(ctx, view, game);
  drawParticles(ctx, view, game);
  drawSnow(ctx, view, game.time);
}
