// DOM HUD: scoreboard table, hammer badge, stones-remaining pips,
// weight meter, curl notches, feedback line, and banners.

import { TEAMS, DIFFICULTIES } from './config.js';
import {
  totalScore, currentThrower, stonesRemaining, teamName,
} from './game-state.js';

export function collectHud() {
  const byId = (id) => document.getElementById(id);
  return {
    endLabel: byId('end-label'),
    hammerLabel: byId('hammer-label'),
    turnLabel: byId('turn-label'),
    banner: byId('banner'),
    powerFill: byId('power-fill'),
    powerNeedle: byId('power-needle'),
    powerReadout: byId('power-readout'),
    spinReadout: byId('spin-readout'),
    spinNotches: byId('spin-notches'),
    feedback: byId('feedback'),
    hint: byId('hint'),
    shotCall: byId('shot-call'),
    soundButton: byId('sound-button'),
    shotCallout: byId('shot-callout'),
    iceLabel: byId('ice-label'),
    rivalName: byId('rival-name'),
    rivalPipsName: byId('rival-pips-name'),
    rivalLine: byId('rival-line'),
    iceLine: byId('ice-line'),
    scoreTable: byId('score-table'),
    tableEnds: 0,
    difficultyButtons: [...document.querySelectorAll('#difficulty-row button')],
    difficultyBlurb: byId('difficulty-blurb'),
    statsLine: byId('stats-line'),
    shotHistory: byId('shot-history'),
    historyCache: '',
    rows: { amber: byId('row-amber'), aurora: byId('row-aurora') },
    pips: { amber: byId('pips-amber'), aurora: byId('pips-aurora') },
    notchEls: [],
  };
}

export function buildHud(hud) {
  for (let i = 0; i < 11; i++) {
    const notch = document.createElement('span');
    notch.className = 'spin-notch' + (i === 5 ? ' center' : '');
    hud.spinNotches.appendChild(notch);
    hud.notchEls.push(notch);
  }
  for (const team of ['amber', 'aurora']) {
    for (let i = 0; i < 8; i++) {
      const pip = document.createElement('span');
      pip.className = `pip ${team}-pip`;
      hud.pips[team].appendChild(pip);
    }
  }
}

function spinDescription(spin) {
  if (Math.abs(spin) < 0.1) return 'straight';
  const amount = Math.abs(spin) < 0.45 ? 'gentle' : Math.abs(spin) < 0.8 ? 'firm' : 'full';
  return `${amount} curl ${spin > 0 ? 'down' : 'up'}`;
}

function powerDescription(game) {
  if (game.banner) return 'end complete';
  if (game.phase === 'sliding') return game.sweeping ? 'sweeping!' : 'stone running';
  if (game.phase !== 'charging' && game.phase !== 'ai-aim' && game.phase !== 'shot') {
    return 'hold to charge';
  }
  const power = Math.round(game.power);
  const zone = power < 36 ? 'soft' : power < 46 ? 'guard weight'
    : power < 58 ? 'draw weight' : power < 62 ? 'firm'
      : power < 84 ? 'takeout weight' : 'heavy!';
  return `${power} · ${zone}`;
}

// The scoreboard grows with the match: 4 or 8 end columns, rebuilt
// only when the chosen match length changes.
function rebuildScoreTable(hud, endsTotal) {
  hud.tableEnds = endsTotal;
  const head = hud.scoreTable.querySelector('thead tr');
  head.innerHTML = '<th>Team</th>' +
    Array.from({ length: endsTotal }, (_, i) => `<th>${i + 1}</th>`).join('') +
    '<th>Total</th>';
  for (const team of ['amber', 'aurora']) {
    const row = hud.rows[team];
    row.querySelectorAll('.end-cell, .total-cell').forEach((c) => c.remove());
    for (let i = 0; i < endsTotal; i++) {
      const td = document.createElement('td');
      td.className = 'end-cell';
      td.textContent = '–';
      row.appendChild(td);
    }
    const total = document.createElement('td');
    total.className = 'total-cell';
    total.textContent = '0';
    row.appendChild(total);
  }
}

export function updateHud(hud, game) {
  if (hud.tableEnds !== game.endsTotal) rebuildScoreTable(hud, game.endsTotal);
  const extra = game.end > game.endsTotal;
  hud.endLabel.textContent = extra
    ? `Extra end ${game.end}` : `End ${game.end} / ${game.endsTotal}`;
  hud.hammerLabel.textContent = `Hammer: ${teamName(game.hammer, game)}`;
  hud.iceLabel.textContent =
    `${game.iceCondition.icon} Ice: ${game.iceCondition.name}`;
  const rivalLabel = game.rival ? game.rival.name : 'Aurora';
  if (hud.rivalName.textContent !== rivalLabel) {
    hud.rivalName.textContent = rivalLabel;
    hud.rivalPipsName.textContent = rivalLabel;
  }
  hud.rivalLine.textContent = game.mode === 'challenge'
    ? `Button Challenge — six stones, score by distance to the button.` +
      (game.challengeBest ? ` Best ${game.challengeBest} pts.` : '')
    : game.rival
      ? `${game.rival.name} · ${game.rival.title} — ${game.rival.style}`
      : 'Quick match vs Aurora — press L for the campaign ladder.';
  hud.iceLine.textContent =
    `${game.iceCondition.icon} ${game.iceCondition.name}: ${game.iceCondition.blurb}`;

  const thrower = currentThrower(game);
  hud.turnLabel.textContent = game.phase === 'over'
    ? 'Match complete'
    : thrower ? `${teamName(thrower, game)} to throw` : 'End complete';

  for (const team of ['amber', 'aurora']) {
    const row = hud.rows[team];
    const cells = row.querySelectorAll('.end-cell');
    cells.forEach((cell, i) => {
      cell.textContent = i < game.scores[team].length
        ? String(game.scores[team][i]) : '–';
    });
    row.querySelector('.total-cell').textContent = String(totalScore(game, team));
    row.querySelector('.hammer-badge')
      .classList.toggle('hidden', game.hammer !== team);
    row.classList.toggle('active-turn', thrower === team);
    const remaining = stonesRemaining(game, team);
    [...hud.pips[team].children].forEach((pip, i) => {
      pip.classList.toggle('spent', i >= remaining);
      pip.classList.toggle('hidden', i >= game.stonesPerEnd);
    });
  }

  hud.powerFill.style.width = `${game.power}%`;
  hud.powerNeedle.style.left = `calc(${game.power}% - 1px)`;
  hud.powerReadout.textContent = powerDescription(game);

  hud.spinReadout.textContent = spinDescription(game.spin);
  const lit = Math.round(game.spin * 5);
  hud.notchEls.forEach((notch, i) => {
    const offset = i - 5;
    notch.classList.toggle('lit-up', offset < 0 && offset >= lit);
    notch.classList.toggle('lit-down', offset > 0 && offset <= lit);
  });

  // Automatic shot callout chip over the sheet.
  const callout = game.lastStone && (game.phase === 'sliding' || game.phase === 'shot')
    ? 'LAST STONE OF THE END'
    : `SHOT CALL · ${game.shotType}`;
  if (hud.shotCallout.textContent !== callout) hud.shotCallout.textContent = callout;
  hud.shotCallout.classList.toggle('warn', game.shotType.includes('PROTECTED'));
  hud.shotCallout.classList.toggle('drama',
    game.lastStone && (game.phase === 'sliding' || game.phase === 'shot'));

  for (const button of hud.difficultyButtons) {
    button.classList.toggle('selected', button.dataset.difficulty === game.difficulty);
  }
  const blurb = DIFFICULTIES[game.difficulty].blurb +
    (game.ice.id !== game.difficulty ? ' · applies next throw' : '');
  if (hud.difficultyBlurb.textContent !== blurb) hud.difficultyBlurb.textContent = blurb;

  const a = game.stats.amber;
  const u = game.stats.aurora;
  hud.statsLine.textContent = a.shots + u.shots === 0
    ? 'No stones thrown yet.'
    : `Amber: ${a.inHouse} in house · ${a.takeouts} takeouts · ${a.guards} guards` +
      ` — ${rivalLabel}: ${u.inHouse} in house · ${u.takeouts} takeouts · ${u.guards} guards`;
  const historyKey = game.history.join('|');
  if (historyKey !== hud.historyCache) {
    hud.historyCache = historyKey;
    hud.shotHistory.innerHTML = '';
    for (const entry of game.history.slice(-5)) {
      const li = document.createElement('li');
      const bold = document.createElement('b');
      bold.textContent = entry.split(' — ')[0];
      li.appendChild(bold);
      li.appendChild(document.createTextNode(
        entry.includes(' — ') ? ` — ${entry.split(' — ').slice(1).join(' — ')}` : ''));
      hud.shotHistory.appendChild(li);
    }
  }

  hud.feedback.textContent = game.feedback;
  hud.hint.textContent = game.hint;
  hud.shotCall.textContent = game.shotCall;
  hud.soundButton.textContent = game.muted ? 'Sound: Off' : 'Sound: On';

  if (game.banner) {
    hud.banner.innerHTML = '';
    hud.banner.appendChild(document.createTextNode(game.banner.title));
    if (game.banner.sub) {
      const small = document.createElement('small');
      small.textContent = game.banner.sub;
      hud.banner.appendChild(small);
    }
    hud.banner.classList.remove('hidden');
  } else {
    hud.banner.classList.add('hidden');
  }
}

export { TEAMS };
