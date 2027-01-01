// Broadcast house cam: a picture-in-picture close-up of the house in
// the sky band above the sheet, with a live measurement of the shot
// stone — how far it sits from the button and by how much it leads
// the opponent's best. Toggle with C. Drawn in screen space after the
// main camera transform, so drama zoom and shake never move it.

import { SHEET, TEAMS, clamp } from './config.js';
import { worldToScreen } from './render-sheet.js';
import { distanceToButton } from './physics.js';
import { teamName } from './game-state.js';

// World window the house cam shows: guards through the back line.
const CAM = { minX: 17.0, maxX: 31.3, minY: -3.5, maxY: 3.5 };

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Closest in-play stone per team, for the measurement readout.
export function measureShot(game) {
  const ranked = game.stones
    .filter((s) => s.inPlay)
    .map((s) => ({ stone: s, dist: distanceToButton(s) }))
    .sort((a, b) => a.dist - b.dist);
  if (!ranked.length || ranked[0].dist > SHEET.houseRadius + SHEET.stoneRadius) {
    return null;
  }
  const shot = ranked[0];
  // Lead is measured against the opponent's best counter in the house
  // only — never against a guard, or the unthrown stone in the hack.
  const rivalBest = ranked.find((r) => r.stone.team !== shot.stone.team &&
    r.dist <= SHEET.houseRadius + SHEET.stoneRadius);
  return {
    stone: shot.stone,
    dist: shot.dist,
    lead: rivalBest ? rivalBest.dist - shot.dist : null,
    rival: rivalBest || null,
  };
}

export function drawHouseCam(ctx, view, game) {
  if (!game.houseCam) return;
  // Fit the sky band above the boards; hide when the stage is too short
  // for a readable inset rather than covering the sheet.
  const sheetTop = worldToScreen(view, 0, -SHEET.halfWidth - 0.55).y;
  const panelH = Math.min(118, sheetTop - 18);
  if (panelH < 92 || view.width < 640) return;
  const panelW = panelH * ((CAM.maxX - CAM.minX) / (CAM.maxY - CAM.minY));
  const px = view.width - panelW - 12;
  const py = 10;
  const scale = panelW / (CAM.maxX - CAM.minX);
  const toCam = (x, y) => ({
    x: px + (x - CAM.minX) * scale,
    y: py + (y - CAM.minY) * scale,
  });

  ctx.save();
  // Panel + drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRectPath(ctx, px + 3, py + 5, panelW, panelH, 12);
  ctx.fill();
  roundRectPath(ctx, px, py, panelW, panelH, 12);
  ctx.clip();

  // Ice.
  const ice = ctx.createLinearGradient(px, py, px + panelW, py + panelH);
  ice.addColorStop(0, '#dceef4');
  ice.addColorStop(0.55, '#eef7fa');
  ice.addColorStop(1, '#d2e7f0');
  ctx.fillStyle = ice;
  ctx.fillRect(px, py, panelW, panelH);

  // Free guard zone band + far hog line, same colours as the sheet.
  const fgzA = toCam(SHEET.guardZoneX, CAM.minY);
  const fgzB = toCam(SHEET.houseFrontX, CAM.maxY);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
  ctx.fillRect(fgzA.x, py, fgzB.x - fgzA.x, panelH);
  const hog = toCam(SHEET.farHogX, 0);
  ctx.strokeStyle = 'rgba(217, 43, 74, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hog.x, py);
  ctx.lineTo(hog.x, py + panelH);
  ctx.stroke();

  // House rings.
  const centre = toCam(SHEET.houseX, SHEET.houseY);
  const ringColors = ['#0e7490', '#f4fafc', '#d92b4a', '#f4fafc'];
  SHEET.ringRadii.forEach((radius, i) => {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 47, 73, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
  // Tee + centre lines.
  ctx.strokeStyle = 'rgba(14, 116, 144, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px, centre.y);
  ctx.lineTo(px + panelW, centre.y);
  ctx.moveTo(centre.x, py);
  ctx.lineTo(centre.x, py + panelH);
  ctx.stroke();

  // Measurement: dashed line button -> shot stone, ring on the leader.
  const measure = measureShot(game);
  if (measure) {
    const s = toCam(measure.stone.x, measure.stone.y);
    ctx.save();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(centre.x, centre.y);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = TEAMS[measure.stone.team].handle;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(s.x, s.y, SHEET.stoneRadius * scale + 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Stones in the window: granite disc + team band + handle bar.
  for (const stone of game.stones) {
    if (!stone.inPlay && stone.fade <= 0) continue;
    if (stone.x < CAM.minX - 0.6 || stone.x > CAM.maxX + 0.6 ||
        Math.abs(stone.y) > CAM.maxY + 0.6) continue;
    const p = toCam(stone.x, stone.y);
    const r = SHEET.stoneRadius * scale;
    ctx.save();
    ctx.globalAlpha = clamp(stone.fade, 0, 1);
    ctx.fillStyle = 'rgba(6, 34, 47, 0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x + r * 0.18, p.y + r * 0.3, r * 1.02, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(
      p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r * 1.05);
    body.addColorStop(0, '#aebfc7');
    body.addColorStop(0.6, '#728894');
    body.addColorStop(1, '#2e404c');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = TEAMS[stone.team].handle;
    ctx.lineWidth = r * 0.3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.translate(p.x, p.y);
    ctx.rotate(stone.rotation);
    ctx.fillStyle = TEAMS[stone.team].handle;
    roundRectPath(ctx, -r * 0.58, -r * 0.17, r * 1.16, r * 0.34, r * 0.17);
    ctx.fill();
    ctx.restore();
  }

  // Replay ghost dot, so the cam follows the replay too.
  if (game.ghost && game.ghost.point) {
    const g = toCam(game.ghost.point.x, game.ghost.point.y);
    if (g.x > px && g.x < px + panelW) {
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = TEAMS[game.ghost.team].handle;
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(g.x, g.y, SHEET.stoneRadius * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Header strip with the label; measurement readout on its own strip
  // along the bottom so the two never collide at inset width.
  ctx.fillStyle = 'rgba(4, 24, 38, 0.88)';
  ctx.fillRect(px, py, panelW, 20);
  ctx.fillStyle = '#5eead4';
  ctx.font = '800 11px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('● HOUSE CAM', px + 9, py + 14);
  if (panelW >= 215) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9fd8dc';
    ctx.fillText('C to hide', px + panelW - 9, py + 14);
  }
  ctx.fillStyle = 'rgba(4, 24, 38, 0.88)';
  ctx.fillRect(px, py + panelH - 20, panelW, 20);
  ctx.textAlign = 'center';
  // Readout font scales with the panel so it never clips at inset width.
  ctx.font = `800 ${Math.min(11.5, panelW / 21.5).toFixed(1)}px "Segoe UI", Arial, sans-serif`;
  if (measure) {
    const lead = measure.lead === null
      ? 'counting alone'
      : `leads +${measure.lead.toFixed(2)} m`;
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(
      `SHOT ${teamName(measure.stone.team, game)} ${measure.dist.toFixed(2)} m · ${lead}`,
      px + panelW / 2, py + panelH - 6);
  } else {
    ctx.fillStyle = '#9fd8dc';
    ctx.fillText('house empty — first counter wins',
      px + panelW / 2, py + panelH - 6);
  }
  ctx.restore();

  // Border on top of the clip.
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.65)';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, px, py, panelW, panelH, 12);
  ctx.stroke();
}
