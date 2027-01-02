// Broadcast scorebug: the TV lower-third that sits over the bottom
// crowd band — LIVE tag, both teams with the running score, the end,
// who holds the hammer, and the ice condition. Drawn in screen space
// after the house cam, so drama zoom and impact shake never move it,
// exactly like a real broadcast graphic. In Button Challenge it swaps
// to the challenge tally and medal target.

import { TEAMS } from './config.js';
import { totalScore, teamName } from './game-state.js';
import { challengePoints, challengeTier } from './challenge.js';

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// One team cell inside [x, x+cellW]: colour bar at the outer edge,
// name + hammer pip beside it, big score at the inner edge.
function teamCell(ctx, x, y, h, cellW, teamId, name, score, hasHammer, alignRight) {
  const barW = 5;
  ctx.fillStyle = TEAMS[teamId].handle;
  ctx.fillRect(alignRight ? x + cellW - barW : x, y, barW, h);
  const textX = alignRight ? x + cellW - barW - 8 : x + barW + 8;
  ctx.textAlign = alignRight ? 'right' : 'left';
  ctx.fillStyle = '#e2f4f6';
  ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText(name.toUpperCase(), textX, y + 15);
  ctx.font = '600 9.5px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = hasHammer ? '#fcd34d' : 'rgba(159, 216, 220, 0.75)';
  ctx.fillText(hasHammer ? '● HAMMER' : '○', textX, y + 28);
  ctx.textAlign = alignRight ? 'left' : 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText(String(score), alignRight ? x + 8 : x + cellW - 8, y + 27);
}

export function drawScorebug(ctx, view, game) {
  if (view.width < 560 || view.height < 380) return;
  const h = 40;
  const y = view.height - h - 10;
  const challenge = game.mode === 'challenge';

  ctx.save();
  ctx.textBaseline = 'alphabetic';

  if (challenge) {
    const pts = challengePoints(game);
    const tier = challengeTier(pts);
    const label = `BUTTON CHALLENGE`;
    const detail = `${pts} pts · ${tier ? `${tier.name} pace` : 'no medal yet'} · ` +
      `stone ${Math.min(game.thrown.amber + (['aim', 'charging', 'shot'].includes(game.phase) ? 1 : 0), game.stonesPerEnd)}/${game.stonesPerEnd}`;
    ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
    const w = Math.max(ctx.measureText(label).width,
      ctx.measureText(detail).width) + 92;
    const x = 12;
    ctx.fillStyle = 'rgba(3, 18, 30, 0.88)';
    roundRectPath(ctx, x, y, w, h, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(252, 211, 77, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x, y, 5, h);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(label, x + 14, y + 17);
    ctx.font = '600 11.5px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#d9f2f2';
    ctx.fillText(detail, x + 14, y + 33);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 26px "Segoe UI", Arial, sans-serif';
    ctx.fillText(String(pts), x + w - 12, y + 29);
    ctx.restore();
    return;
  }

  const rivalName = teamName('aurora', game);
  const amberScore = totalScore(game, 'amber');
  const rivalScore = totalScore(game, 'aurora');
  const endText = game.end > game.endsTotal
    ? 'EXTRA END' : `END ${game.end}/${game.endsTotal}`;
  const iceText = game.iceCondition ? game.iceCondition.name : '';

  // Measure the pieces so the bug hugs its content at any name length.
  ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
  const nameW = Math.max(ctx.measureText('AMBER').width,
    ctx.measureText(rivalName.toUpperCase()).width);
  const cellW = 5 + 8 + nameW + 34;      // bar + gap + name + score
  const midW = 118;
  const w = 62 + cellW * 2 + midW + 14;  // LIVE tag + cells + middle
  const x = 12;

  // Panel with a soft broadcast sheen.
  ctx.fillStyle = 'rgba(3, 18, 30, 0.88)';
  roundRectPath(ctx, x, y, w, h, 9);
  ctx.fill();
  const sheen = ctx.createLinearGradient(0, y, 0, y + h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  roundRectPath(ctx, x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // LIVE tag, pulsing dot.
  const pulse = 0.55 + 0.45 * Math.sin(game.time * 3.2);
  ctx.fillStyle = `rgba(217, 43, 74, ${0.75 + pulse * 0.25})`;
  roundRectPath(ctx, x + 7, y + 8, 48, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + 15, y + 20, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '800 11px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LIVE', x + 21, y + 24);

  const cellY = y + 4;
  const cellH = h - 8;
  const amberX = x + 62;
  teamCell(ctx, amberX, cellY, cellH, cellW, 'amber', 'Amber', amberScore,
    game.hammer === 'amber', false);

  // Middle: end + ice, the two facts a viewer checks first.
  const midX = amberX + cellW;
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(midX, y + 6); ctx.lineTo(midX, y + h - 6);
  ctx.moveTo(midX + midW, y + 6); ctx.lineTo(midX + midW, y + h - 6);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5eead4';
  ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText(endText, midX + midW / 2, y + 17);
  ctx.fillStyle = 'rgba(217, 242, 242, 0.85)';
  ctx.font = '600 10.5px "Segoe UI", Arial, sans-serif';
  const iceLabel = iceText.length > 18 ? `${iceText.slice(0, 17)}…` : iceText;
  ctx.fillText(iceLabel, midX + midW / 2, y + 32);

  const rivalX = midX + midW;
  teamCell(ctx, rivalX, cellY, cellH, cellW, 'aurora', rivalName, rivalScore,
    game.hammer === 'aurora', true);

  ctx.restore();
}
