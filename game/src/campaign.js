// Campaign ladder: six named rival skips, each with a distinct calling
// style the AI actually plays, plus ladder progress kept in localStorage.
// Beat a skip to unlock the next; the last one is the Aurora Champion.

export const RIVAL_SKIPS = [
  {
    id: 'mina', name: 'Mina', title: 'The Draw Master',
    style: 'Draw master — paints the button, rarely hits',
    quote: 'Weight is a whisper. I never shout.',
    errorScale: 1.55, ends: 4, stones: 6, accent: '#5eead4',
    weights: { takeout: 0.25, guard: 0.45, draw: 1.0, freeze: 0.5, raise: 0.3 },
  },
  {
    id: 'bram', name: 'Bram', title: 'The Guardwall',
    style: 'Defensive guard — builds a wall, then hides behind it',
    quote: 'Come through my guards. I dare you.',
    errorScale: 1.25, ends: 4, stones: 6, accent: '#93c5fd',
    weights: { takeout: 0.4, guard: 1.0, draw: 0.65, freeze: 0.55, raise: 0.6 },
  },
  {
    id: 'kaito', name: 'Kaito', title: 'The Hammer',
    style: 'Aggressive takeout — if it counts, it gets hit',
    quote: 'Your shot stone? It was. Past tense.',
    errorScale: 1.05, ends: 4, stones: 8, accent: '#fca5a5',
    weights: { takeout: 1.0, guard: 0.3, draw: 0.55, freeze: 0.35, raise: 0.5 },
  },
  {
    id: 'solveig', name: 'Solveig', title: 'The Freezer',
    style: 'Freeze & raise — touches stones like a surgeon',
    quote: 'I do not remove stones. I relocate their dreams.',
    errorScale: 0.82, ends: 8, stones: 6, accent: '#c4b5fd',
    weights: { takeout: 0.55, guard: 0.7, draw: 0.8, freeze: 1.0, raise: 1.0 },
  },
  {
    id: 'viktor', name: 'Viktor', title: 'The Surgeon of Ends',
    style: 'All-round tactician — guards, peels, freezes, blanks',
    quote: 'Every end is a contract. I collect.',
    errorScale: 0.62, ends: 8, stones: 8, accent: '#fcd34d',
    weights: { takeout: 0.8, guard: 0.85, draw: 0.85, freeze: 0.8, raise: 0.8 },
  },
  {
    id: 'aurora-champion', name: 'Auralis', title: 'Aurora Champion',
    style: 'Championship skip — keen ice, colder nerve',
    quote: 'The lights chose me. The hammer agrees.',
    errorScale: 0.45, ends: 8, stones: 8, accent: '#f0abfc',
    weights: { takeout: 0.9, guard: 0.9, draw: 0.95, freeze: 0.9, raise: 0.9 },
  },
];

const STORAGE_KEY = 'aurora-sheet-curling-campaign-v3';

export function rivalById(id) {
  return RIVAL_SKIPS.find((rival) => rival.id === id) || RIVAL_SKIPS[0];
}

export function rivalIndex(id) {
  return Math.max(0, RIVAL_SKIPS.findIndex((rival) => rival.id === id));
}

export function defaultCampaignProgress() {
  return { unlocked: 1, beaten: [], wins: 0, losses: 0, champion: false };
}

export function loadCampaignProgress() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultCampaignProgress();
    const parsed = JSON.parse(raw);
    const progress = { ...defaultCampaignProgress(), ...parsed };
    progress.unlocked = Math.min(RIVAL_SKIPS.length,
      Math.max(1, Number(progress.unlocked) || 1));
    progress.beaten = Array.isArray(progress.beaten)
      ? progress.beaten.filter((id) => RIVAL_SKIPS.some((r) => r.id === id))
      : [];
    return progress;
  } catch {
    return defaultCampaignProgress(); // private mode / blocked storage
  }
}

export function saveCampaignProgress(progress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Progress simply does not persist where storage is unavailable.
  }
}

export function isRivalUnlocked(progress, id) {
  return rivalIndex(id) < progress.unlocked;
}

// The skip the ladder points at next: first unbeaten unlocked rival,
// or the champion again once the ladder is climbed.
export function nextRivalId(progress) {
  const next = RIVAL_SKIPS.find((rival, i) =>
    i < progress.unlocked && !progress.beaten.includes(rival.id));
  return next ? next.id : RIVAL_SKIPS[RIVAL_SKIPS.length - 1].id;
}

// Record a finished campaign match. Returns what changed so the banner
// can announce an unlock or the championship.
export function recordCampaignResult(progress, rivalId, won) {
  const change = { unlockedRival: null, champion: false };
  if (won) {
    progress.wins += 1;
    if (!progress.beaten.includes(rivalId)) progress.beaten.push(rivalId);
    const idx = rivalIndex(rivalId);
    if (idx + 1 < RIVAL_SKIPS.length && progress.unlocked < idx + 2) {
      progress.unlocked = idx + 2;
      change.unlockedRival = RIVAL_SKIPS[idx + 1];
    }
    if (idx === RIVAL_SKIPS.length - 1 && !progress.champion) {
      progress.champion = true;
      change.champion = true;
    }
  } else {
    progress.losses += 1;
  }
  saveCampaignProgress(progress);
  return change;
}

export function campaignSummary(progress) {
  if (progress.champion) {
    return `Aurora Champion — ladder complete · ${progress.wins}W / ${progress.losses}L`;
  }
  return `Ladder: ${progress.beaten.length} of ${RIVAL_SKIPS.length} skips beaten` +
    ` · ${progress.wins}W / ${progress.losses}L`;
}
