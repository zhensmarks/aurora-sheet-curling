// The rink itself: aurora-night backdrop, wooden boards, procedural
// pebbled ice, painted lines and house, and glossy swept-ice trails.

import { SHEET, mulberry32, clamp } from './config.js';

// World rectangle that must fit on canvas, including boards and a
// margin of night sky above and below the sheet.
const WORLD = { minX: -1.1, maxX: 31.1, minY: -7.4, maxY: 7.4 };

export function computeView(width, height) {
  const scale = Math.min(
    width / (WORLD.maxX - WORLD.minX),
    height / (WORLD.maxY - WORLD.minY));
  return {
    width, height, scale,
    originX: (width - (WORLD.maxX - WORLD.minX) * scale) / 2 - WORLD.minX * scale,
    originY: (height - (WORLD.maxY - WORLD.minY) * scale) / 2 - WORLD.minY * scale,
  };
}

export function worldToScreen(view, x, y) {
  return { x: view.originX + x * view.scale, y: view.originY + y * view.scale };
}

export function screenToWorld(view, px, py) {
  return { x: (px - view.originX) / view.scale, y: (py - view.originY) / view.scale };
}

// ---- procedural ice texture, generated once and reused -------------
let iceTexture = null;

function buildIceTexture() {
  const w = 1560;
  const h = 560;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(20261229);

  const base = ctx.createLinearGradient(0, 0, w, 0);
  base.addColorStop(0, '#b9dcea');
  base.addColorStop(0.45, '#e2f1f5');
  base.addColorStop(0.8, '#cfe7f0');
  base.addColorStop(1, '#b4d6e6');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Broad tonal patches, like flooded layers frozen at different hours.
  for (let i = 0; i < 46; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 60 + rng() * 230;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tint = rng() < 0.5 ? 'rgba(148, 205, 225, 0.13)' : 'rgba(255,255,255,0.14)';
    grad.addColorStop(0, tint);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pebble: thousands of tiny frozen droplets that give curling ice grip.
  for (let i = 0; i < 9000; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 0.6 + rng() * 1.5;
    ctx.fillStyle = rng() < 0.55
      ? 'rgba(255,255,255,0.35)' : 'rgba(120, 170, 195, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Polished lanes: two long glossy bands where generations of stones
  // have run, brighter and smoother than the pebbled ice around them
  // (roughness variation baked into the texture).
  for (const laneY of [0.36, 0.64]) {
    const lane = ctx.createLinearGradient(0, h * (laneY - 0.13), 0, h * (laneY + 0.13));
    lane.addColorStop(0, 'rgba(255,255,255,0)');
    lane.addColorStop(0.5, 'rgba(255,255,255,0.20)');
    lane.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lane;
    ctx.fillRect(0, h * (laneY - 0.13), w, h * 0.26);
  }
  // Long sheen streaks along the sheet, like light raking the surface.
  for (let i = 0; i < 60; i++) {
    const y = rng() * h;
    const x = rng() * w * 0.7;
    const len = 140 + rng() * 420;
    const grad = ctx.createLinearGradient(x, 0, x + len, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${0.05 + rng() * 0.09})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, len, 1 + rng() * 2.4);
  }

  // Skate scratches and old stone tracks, mostly along the sheet.
  for (let i = 0; i < 210; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 24 + rng() * 180;
    const drift = (rng() - 0.5) * 26;
    ctx.strokeStyle = rng() < 0.6
      ? 'rgba(255,255,255,0.20)' : 'rgba(105, 155, 180, 0.16)';
    ctx.lineWidth = 0.8 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y + drift / 2, x + len, y + drift);
    ctx.stroke();
  }
  return canvas;
}

// ---- arena: crowd stands, banners, floodlight cones ----------------
// Instanced spectator silhouettes in the sky bands above and below the
// sheet (seeded, so the crowd is the same people every frame). They
// bounce and wave team flags when game.crowd spikes on a takeout or a
// score, then settle. Kept dim so the sheet and title stay readable.
function drawCrowdStand(ctx, view, game, bandTop, bandBottom, seed) {
  const height = bandBottom - bandTop;
  if (height < 26) return;
  const rng = mulberry32(seed);
  const rows = height > 74 ? 3 : 2;
  const rowH = height / rows;
  const bounceAmp = 1 + game.crowd * 5;
  for (let row = 0; row < rows; row++) {
    const baseY = bandTop + rowH * (row + 0.92);
    const headR = Math.min(7.5, rowH * 0.30) * (1 - row * 0.10);
    const spacing = headR * 2.55;
    const offset = (row % 2) * spacing * 0.5;
    for (let x = -spacing + offset; x < view.width + spacing; x += spacing) {
      const r = rng();
      const phase = rng() * Math.PI * 2;
      const bounce = Math.abs(Math.sin(game.time * (2.2 + game.crowd * 5) + phase)) *
        bounceAmp * (0.35 + game.crowd);
      const headY = baseY - headR * 1.55 - bounce;
      // Shoulders.
      ctx.fillStyle = r < 0.5 ? 'rgba(10, 34, 52, 0.78)' : 'rgba(14, 44, 64, 0.78)';
      ctx.beginPath();
      ctx.ellipse(x, baseY - bounce * 0.6, headR * 1.28, headR * 0.95, 0, Math.PI, 0);
      ctx.fill();
      // Head with a team-coloured hat or scarf dot.
      ctx.fillStyle = 'rgba(176, 148, 126, 0.72)';
      ctx.beginPath();
      ctx.arc(x, headY, headR * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = r < 0.42 ? 'rgba(217, 139, 11, 0.82)'
        : r < 0.84 ? 'rgba(18, 158, 144, 0.82)' : 'rgba(203, 213, 225, 0.75)';
      ctx.beginPath();
      ctx.arc(x, headY - headR * 0.30, headR * 0.74, Math.PI, 0);
      ctx.fill();
      // Raised arms on the loudest moments — a few, not the whole stand.
      if (game.crowd > 0.55 && r > 0.90) {
        ctx.strokeStyle = 'rgba(196, 164, 138, 0.9)';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        const wave = Math.sin(game.time * 9 + phase) * 3;
        ctx.beginPath();
        ctx.moveTo(x - headR, baseY - headR - bounce);
        ctx.lineTo(x - headR * 1.7, headY - headR * 1.1 + wave);
        ctx.moveTo(x + headR, baseY - headR - bounce);
        ctx.lineTo(x + headR * 1.7, headY - headR * 1.1 - wave);
        ctx.stroke();
      }
    }
  }
}

function drawArena(ctx, view, game) {
  const sheetTop = worldToScreen(view, 0, -SHEET.halfWidth - 0.55).y;
  const sheetBottom = worldToScreen(view, 0, SHEET.halfWidth + 0.55).y;
  // Stand fascia strips the crowd sits behind.
  ctx.fillStyle = 'rgba(6, 26, 42, 0.85)';
  ctx.fillRect(0, Math.max(0, sheetTop - 8), view.width, 8);
  ctx.fillRect(0, sheetBottom, view.width, 8);
  drawCrowdStand(ctx, view, game, 0, sheetTop - 6, 20270101);
  drawCrowdStand(ctx, view, game, sheetBottom + 8, view.height, 20270102);

  // Floodlight cones (god rays) from the top corners onto the sheet.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [fx, tx] of [[0.03, 0.30], [0.97, 0.70]]) {
    const grad = ctx.createLinearGradient(
      view.width * fx, 0, view.width * tx, sheetBottom);
    grad.addColorStop(0, 'rgba(255, 226, 170, 0.16)');
    grad.addColorStop(1, 'rgba(255, 226, 170, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(view.width * fx, -4);
    ctx.lineTo(view.width * (tx - 0.16), sheetBottom);
    ctx.lineTo(view.width * (tx + 0.16), sheetBottom);
    ctx.closePath();
    ctx.fill();
    // Lamp head.
    ctx.fillStyle = 'rgba(255, 240, 200, 0.95)';
    ctx.beginPath();
    ctx.arc(view.width * fx, 7, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // String lights along both fascias, alternating team colours.
  for (const y of [sheetTop - 4, sheetBottom + 4]) {
    for (let x = 14, i = 0; x < view.width - 8; x += 34, i++) {
      const twinkle = 0.55 + 0.45 * Math.sin(game.time * 2.4 + i * 1.3);
      ctx.fillStyle = i % 2
        ? `rgba(94, 234, 212, ${0.75 * twinkle})`
        : `rgba(252, 211, 77, ${0.75 * twinkle})`;
      ctx.beginPath();
      ctx.arc(x, y, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---- backdrop: night sky, aurora ribbons, stars, snow sparkle ------
function drawBackdrop(ctx, view, game) {
  const time = game.time;
  const { width, height } = view;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#04101e');
  sky.addColorStop(0.32, '#07263a');
  sky.addColorStop(0.62, '#0a3049');
  sky.addColorStop(1, '#04121f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Stars, twinkling gently, kept clear of the sheet band.
  const rng = mulberry32(777);
  for (let i = 0; i < 150; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i * 1.7));
    ctx.fillStyle = `rgba(220, 245, 255, ${0.5 * twinkle})`;
    ctx.fillRect(x, y, rng() < 0.12 ? 2 : 1.2, 1.2);
  }

  // Occasional shooting star over the top stand (deterministic cycle).
  const starCycle = (time % 9) / 9;
  if (starCycle < 0.09) {
    const t = starCycle / 0.09;
    const sx = width * (0.18 + t * 0.42);
    const sy = height * (0.045 + t * 0.075);
    const tail = ctx.createLinearGradient(sx - 74, sy - 26, sx, sy);
    tail.addColorStop(0, 'rgba(224, 251, 255, 0)');
    tail.addColorStop(1, `rgba(224, 251, 255, ${0.85 * Math.sin(t * Math.PI)})`);
    ctx.strokeStyle = tail;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - 74, sy - 26);
    ctx.lineTo(sx, sy);
    ctx.stroke();
  }

  drawAuroraRibbon(ctx, view, time, 0.10, '#2dd4bf', 0.30, 1.0);
  drawAuroraRibbon(ctx, view, time * 0.8 + 40, 0.16, '#818cf8', 0.20, 0.7);
  drawAuroraRibbon(ctx, view, time * 0.6 + 90, 0.92, '#2dd4bf', 0.13, -0.8);
  drawArena(ctx, view, game);

  // Warm floodlight pools at both ends of the rink.
  for (const fx of [0.06, 0.94]) {
    const glow = ctx.createRadialGradient(
      width * fx, height * 0.5, 0, width * fx, height * 0.5, width * 0.34);
    glow.addColorStop(0, 'rgba(255, 196, 110, 0.14)');
    glow.addColorStop(1, 'rgba(255, 196, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawAuroraRibbon(ctx, view, time, baseFrac, color, alpha, direction) {
  const { width, height } = view;
  const baseY = height * baseFrac;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let layer = 0; layer < 3; layer++) {
    const thickness = (26 - layer * 7) * (height / 540);
    ctx.beginPath();
    for (let x = -20; x <= width + 20; x += 18) {
      const wave =
        Math.sin(x * 0.006 + time * 0.35 * direction + layer) * 20 +
        Math.sin(x * 0.017 - time * 0.22 * direction) * 8;
      const y = baseY + wave + layer * 9;
      if (x === -20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = width + 20; x >= -20; x -= 18) {
      const wave =
        Math.sin(x * 0.006 + time * 0.35 * direction + layer) * 20 +
        Math.sin(x * 0.017 - time * 0.22 * direction) * 8;
      ctx.lineTo(x, baseY + wave + layer * 9 + thickness);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, baseY - 30, 0, baseY + thickness + 30);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.45, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha * (1 - layer * 0.28);
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// ---- boards, ice, painted lines, house ------------------------------
function sheetRect(view) {
  const topLeft = worldToScreen(view, -0.55, -SHEET.halfWidth - 0.55);
  const bottomRight = worldToScreen(view, SHEET.boardX + 0.35, SHEET.halfWidth + 0.55);
  return {
    x: topLeft.x, y: topLeft.y,
    w: bottomRight.x - topLeft.x, h: bottomRight.y - topLeft.y,
  };
}

function drawBoards(ctx, view) {
  const rect = sheetRect(view);
  const rng = mulberry32(4242);
  ctx.save();
  // Drop shadow onto the snow-dark surround.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, rect.x + 6, rect.y + 10, rect.w, rect.h, 16);
  ctx.fill();
  // Wooden boards with plank seams and grain.
  const wood = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
  wood.addColorStop(0, '#7c4a26');
  wood.addColorStop(0.5, '#96602f');
  wood.addColorStop(1, '#6e3f20');
  ctx.fillStyle = wood;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = 'rgba(46, 24, 10, 0.35)';
  ctx.lineWidth = 1.4;
  const plank = rect.w / 26;
  for (let i = 1; i < 26; i++) {
    ctx.beginPath();
    ctx.moveTo(rect.x + i * plank, rect.y);
    ctx.lineTo(rect.x + i * plank, rect.y + rect.h);
    ctx.stroke();
  }
  for (let i = 0; i < 160; i++) {
    ctx.strokeStyle = `rgba(60, 34, 14, ${0.08 + rng() * 0.12})`;
    ctx.lineWidth = 1;
    const y = rect.y + rng() * rect.h;
    const x = rect.x + rng() * rect.w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 20 + rng() * 70, y + (rng() - 0.5) * 3);
    ctx.stroke();
  }
  // Snow dusting along the top board.
  ctx.fillStyle = 'rgba(240, 250, 255, 0.5)';
  for (let i = 0; i < 90; i++) {
    const x = rect.x + rng() * rect.w;
    ctx.beginPath();
    ctx.arc(x, rect.y + 2 + rng() * 3, 1 + rng() * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawIceAndLines(ctx, view, game) {
  if (!iceTexture) iceTexture = buildIceTexture();
  const tl = worldToScreen(view, 0, -SHEET.halfWidth);
  const br = worldToScreen(view, SHEET.boardX, SHEET.halfWidth);
  ctx.save();
  roundRect(ctx, tl.x, tl.y, br.x - tl.x, br.y - tl.y, 8);
  ctx.clip();
  ctx.drawImage(iceTexture, tl.x, tl.y, br.x - tl.x, br.y - tl.y);

  const line = (x0, y0, x1, y1, color, widthWorld) => {
    const a = worldToScreen(view, x0, y0);
    const b = worldToScreen(view, x1, y1);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, widthWorld * view.scale);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };

  // Frost patches on changing-ice ends: pale rough ovals with a
  // crystalline rim. Stones crossing one visibly check up (physics),
  // so the sheet must show exactly where the grab is.
  for (const patch of (game.ice && game.ice.patches) || []) {
    const c = worldToScreen(view, patch.x, patch.y);
    const rx = patch.rx * view.scale;
    const ry = patch.ry * view.scale;
    const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, rx);
    grad.addColorStop(0, 'rgba(255,255,255,0.78)');
    grad.addColorStop(0.72, 'rgba(226,246,255,0.55)');
    grad.addColorStop(1, 'rgba(226,246,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 190, 220, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx * 0.94, ry * 0.94, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const rng = mulberry32(patch.seed || 12345);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 46; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * 0.88;
      ctx.fillRect(c.x + Math.cos(a) * d * rx, c.y + Math.sin(a) * d * ry,
        1.6, 1.6);
    }
    ctx.fillStyle = 'rgba(8, 74, 110, 0.78)';
    ctx.font = `800 ${Math.max(9, view.scale * 0.3)}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('FROST', c.x, c.y + 3);
  }

  // Free guard zone: amber band in front of the house, brighter while the
  // rule is live (first four deliveries), with its name etched on the ice.
  const fgzActive = game.thrown.amber + game.thrown.aurora < 4;
  const fgzTl = worldToScreen(view, SHEET.guardZoneX, -2.6);
  const fgzBr = worldToScreen(view, SHEET.houseFrontX, 2.6);
  ctx.fillStyle = fgzActive ? 'rgba(245, 158, 11, 0.20)' : 'rgba(245, 158, 11, 0.07)';
  ctx.fillRect(fgzTl.x, fgzTl.y, fgzBr.x - fgzTl.x, fgzBr.y - fgzTl.y);
  ctx.strokeStyle = fgzActive ? 'rgba(217, 119, 6, 0.75)' : 'rgba(217, 119, 6, 0.30)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 5]);
  ctx.strokeRect(fgzTl.x, fgzTl.y, fgzBr.x - fgzTl.x, fgzBr.y - fgzTl.y);
  ctx.setLineDash([]);
  ctx.save();
  const fgzLabel = worldToScreen(view, (SHEET.guardZoneX + SHEET.houseFrontX) / 2, 1.95);
  ctx.translate(fgzLabel.x, fgzLabel.y);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = fgzActive ? 'rgba(146, 64, 14, 0.85)' : 'rgba(146, 64, 14, 0.45)';
  ctx.font = `800 ${Math.max(9, view.scale * 0.34)}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(fgzActive ? 'FREE GUARD ZONE' : 'GUARD ZONE', 0, 0);
  ctx.restore();

  // House rings: aurora teal, white, ember red, white button.
  const centre = worldToScreen(view, SHEET.houseX, SHEET.houseY);
  const ringColors = ['#0e7490', '#f4fafc', '#d92b4a', '#f4fafc'];
  SHEET.ringRadii.forEach((radius, i) => {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius * view.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 47, 73, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });
  ctx.fillStyle = '#0e7490';
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 0.09 * view.scale, 0, Math.PI * 2);
  ctx.fill();
  // Ring shading: a soft top-left sheen and lower-right falloff so the
  // painted house sits in the ice with depth, plus a button bloom.
  ctx.save();
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, SHEET.houseRadius * view.scale, 0, Math.PI * 2);
  ctx.clip();
  const ringSheen = ctx.createRadialGradient(
    centre.x - SHEET.houseRadius * view.scale * 0.45,
    centre.y - SHEET.houseRadius * view.scale * 0.5, 0,
    centre.x, centre.y, SHEET.houseRadius * view.scale * 1.25);
  ringSheen.addColorStop(0, 'rgba(255,255,255,0.20)');
  ringSheen.addColorStop(0.55, 'rgba(255,255,255,0)');
  ringSheen.addColorStop(1, 'rgba(4, 40, 60, 0.20)');
  ctx.fillStyle = ringSheen;
  ctx.fillRect(centre.x - SHEET.houseRadius * view.scale,
    centre.y - SHEET.houseRadius * view.scale,
    SHEET.houseRadius * view.scale * 2, SHEET.houseRadius * view.scale * 2);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const bloom = ctx.createRadialGradient(centre.x, centre.y, 0,
    centre.x, centre.y, 0.55 * view.scale);
  bloom.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  bloom.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bloom;
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 0.55 * view.scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Dynamic light over the house: a breathing aurora pool that swells
  // during last-stone drama, so the target always reads first.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.5 + 0.5 * Math.sin(game.time * 1.6);
  const glowR = SHEET.houseRadius * view.scale * (1.25 + game.drama * 0.35);
  const houseGlow = ctx.createRadialGradient(centre.x, centre.y, 0, centre.x, centre.y, glowR);
  houseGlow.addColorStop(0, `rgba(94, 234, 212, ${0.10 + pulse * 0.05 + game.drama * 0.16})`);
  houseGlow.addColorStop(0.7, `rgba(129, 140, 248, ${0.05 + game.drama * 0.08})`);
  houseGlow.addColorStop(1, 'rgba(94,234,212,0)');
  ctx.fillStyle = houseGlow;
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Painted lines under the ice surface.
  line(0, 0, SHEET.boardX, 0, 'rgba(14, 116, 144, 0.55)', 0.045);            // centre
  line(SHEET.nearHogX, -SHEET.halfWidth, SHEET.nearHogX, SHEET.halfWidth,
    'rgba(217, 43, 74, 0.75)', 0.11);                                        // near hog
  line(SHEET.farHogX, -SHEET.halfWidth, SHEET.farHogX, SHEET.halfWidth,
    'rgba(217, 43, 74, 0.9)', 0.13);                                         // far hog
  line(SHEET.houseX, -SHEET.halfWidth, SHEET.houseX, SHEET.halfWidth,
    'rgba(14, 116, 144, 0.5)', 0.045);                                       // tee
  line(SHEET.backLineX, -SHEET.halfWidth, SHEET.backLineX, SHEET.halfWidth,
    'rgba(14, 116, 144, 0.65)', 0.07);                                       // back
  line(0, -SHEET.sideLine, SHEET.boardX, -SHEET.sideLine,
    'rgba(14, 116, 144, 0.5)', 0.05);
  line(0, SHEET.sideLine, SHEET.boardX, SHEET.sideLine,
    'rgba(14, 116, 144, 0.5)', 0.05);

  // Hacks: the footholds the thrower pushes from.
  for (const hy of [-0.55, 0.55]) {
    const hack = worldToScreen(view, SHEET.hackX, hy);
    ctx.fillStyle = '#334155';
    roundRect(ctx, hack.x - 0.42 * view.scale, hack.y - 0.11 * view.scale,
      0.84 * view.scale, 0.22 * view.scale, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(hack.x - 0.42 * view.scale, hack.y - 0.11 * view.scale,
      0.84 * view.scale, 2);
  }

  // Labels etched small along the boards side of the ice.
  ctx.fillStyle = 'rgba(10, 60, 85, 0.72)';
  ctx.font = `700 ${Math.max(10, view.scale * 0.42)}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'center';
  const hogLabel = worldToScreen(view, SHEET.farHogX, -SHEET.halfWidth + 0.55);
  ctx.fillText('HOG LINE', hogLabel.x, hogLabel.y);
  const houseLabel = worldToScreen(view, SHEET.houseX, SHEET.halfWidth - 0.35);
  ctx.fillText('THE HOUSE', houseLabel.x, houseLabel.y);

  // Aurora reflections sheening across the ice surface.
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  for (const [offset, color] of [[0, 'rgba(45, 212, 191, 0.20)'],
                                 [0.16, 'rgba(129, 140, 248, 0.16)'],
                                 [0.34, 'rgba(45, 212, 191, 0.12)']]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    const yBase = tl.y + (br.y - tl.y) * (0.14 + offset) +
      Math.sin(game.time * 0.5 + offset * 18) * 7;
    ctx.moveTo(tl.x, yBase + 26);
    for (let x = tl.x; x <= br.x; x += 36) {
      ctx.lineTo(x, yBase + Math.sin(x * 0.008 + offset * 22 + game.time * 0.7) * 15);
    }
    for (let x = br.x; x >= tl.x; x -= 36) {
      ctx.lineTo(x, yBase + 30 + Math.sin(x * 0.008 + offset * 22 + game.time * 0.7) * 15);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Aurora curtain reflections: vertical shimmering streaks mirrored on
  // the ice, strongest toward the house end where the surface is most
  // polished. Additive and faint — the painted lines stay readable.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const streakRng = mulberry32(555);
  for (let i = 0; i < 46; i++) {
    const fx = streakRng();
    const x = tl.x + fx * (br.x - tl.x);
    const sway = Math.sin(game.time * 0.9 + i * 1.37) * 9;
    const alpha = (0.045 + streakRng() * 0.10) * (0.35 + fx * 0.85);
    const grad = ctx.createLinearGradient(0, tl.y, 0, br.y);
    const color = i % 3 === 0 ? '129, 140, 248' : '45, 212, 191';
    grad.addColorStop(0, `rgba(${color}, 0)`);
    grad.addColorStop(0.3, `rgba(${color}, ${alpha})`);
    grad.addColorStop(0.72, `rgba(${color}, ${alpha * 0.55})`);
    grad.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x + sway, tl.y + 4);
    ctx.lineTo(x + 7 + sway * 0.4, tl.y + 4);
    ctx.lineTo(x + 16 - sway * 0.3, br.y - 4);
    ctx.lineTo(x + 2 - sway * 0.3, br.y - 4);
    ctx.closePath();
    ctx.fill();
  }
  // Warm floodlight pools raking across the ice from both ends.
  for (const fx of [0.10, 0.90]) {
    const cx = tl.x + (br.x - tl.x) * fx;
    const cy = (tl.y + br.y) / 2;
    const pool = ctx.createRadialGradient(cx, cy, 0, cx, cy, (br.x - tl.x) * 0.30);
    pool.addColorStop(0, 'rgba(255, 214, 150, 0.13)');
    pool.addColorStop(1, 'rgba(255, 214, 150, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  }
  ctx.restore();

  // Club lettering painted under the ice at the delivery end.
  ctx.save();
  ctx.fillStyle = 'rgba(10, 80, 105, 0.34)';
  ctx.font = `800 ${Math.max(13, view.scale * 0.62)}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'left';
  const clubText = worldToScreen(view, 1.1, SHEET.halfWidth - 0.75);
  ctx.fillText('AURORA SHEET CURLING CLUB', clubText.x, clubText.y);
  ctx.restore();

  // Distance haze toward the far end, then a soft vignette.
  const haze = ctx.createLinearGradient(tl.x, 0, br.x, 0);
  haze.addColorStop(0, 'rgba(180, 225, 240, 0)');
  haze.addColorStop(0.72, 'rgba(170, 220, 238, 0.06)');
  haze.addColorStop(1, 'rgba(150, 210, 235, 0.20)');
  ctx.fillStyle = haze;
  ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  ctx.restore();
}

// Glossy swept trails: a wide sheen plus two bright brush lines.
function drawTrails(ctx, view, game) {
  for (const trail of game.trails) {
    if (trail.points.length < 2) continue;
    const alpha = clamp(trail.alpha, 0, 1);
    for (const [offset, widthWorld, style] of [
      [0, 0.85, `rgba(190, 242, 255, ${0.32 * alpha})`],
      [-0.26, 0.15, `rgba(255, 255, 255, ${0.72 * alpha})`],
      [0.26, 0.15, `rgba(255, 255, 255, ${0.72 * alpha})`],
      [0, 0.1, `rgba(125, 211, 252, ${0.4 * alpha})`],
    ]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = Math.max(1, widthWorld * view.scale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      trail.points.forEach((point, i) => {
        const p = worldToScreen(view, point.x, point.y + offset);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }
  }
}

function drawVignette(ctx, view, game) {
  const drama = game ? game.drama : 0;
  const grad = ctx.createRadialGradient(
    view.width / 2, view.height / 2, view.height * (0.42 - drama * 0.10),
    view.width / 2, view.height / 2, view.width * 0.72);
  grad.addColorStop(0, 'rgba(2, 10, 18, 0)');
  grad.addColorStop(1, `rgba(2, 10, 18, ${0.42 + drama * 0.30})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.width, view.height);
}

function drawCoverTitle(ctx, view) {
  ctx.save();
  // Dark backing so the title stays readable over the crowd stand.
  // Shifted left so the house-cam inset (top right) never covers it.
  const centreX = view.width * 0.395;
  const backW = Math.min(view.width * 0.63, 620);
  const backH = view.height * 0.155;
  ctx.fillStyle = 'rgba(4, 20, 33, 0.62)';
  roundRect(ctx, centreX - backW / 2, view.height * 0.038, backW, backH, 18);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(45, 212, 191, 0.65)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#f0fdfa';
  ctx.font = `800 ${Math.round(view.height * 0.064)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('AURORA SHEET CURLING', centreX, view.height * 0.115);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#a5e8e2';
  ctx.font = `600 ${Math.round(view.height * 0.028)}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('campaign ladder · shot tracer · house cam · button challenge',
    centreX, view.height * 0.165);
  ctx.restore();
}

export function renderSheet(ctx, view, game) {
  drawBackdrop(ctx, view, game);
  drawBoards(ctx, view);
  drawIceAndLines(ctx, view, game);
  drawTrails(ctx, view, game);
  if (game.coverTitle) drawCoverTitle(ctx, view);
  drawVignette(ctx, view, game);
}
