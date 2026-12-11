export interface LeaderboardEntry {
  id: string;
  rank: number;
  player_name: string;
  score: number;
  created_at: string;
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  source: 'server' | 'offline';
}

const STORAGE_BEST_KEY = 'flappy_dash_best_score';
const STORAGE_OFFLINE_KEY = 'flappy_dash_offline_leaderboard';
const STORAGE_NAME_KEY = 'flappy_dash_player_name';

export function getSavedBestScore(): number {
  const val = Number(localStorage.getItem(STORAGE_BEST_KEY) || '0');
  return Number.isFinite(val) ? val : 0;
}

export function setSavedBestScore(score: number): void {
  localStorage.setItem(STORAGE_BEST_KEY, String(score));
}

export function getSavedPlayerName(): string {
  return localStorage.getItem(STORAGE_NAME_KEY) || '';
}

export function setSavedPlayerName(name: string): void {
  localStorage.setItem(STORAGE_NAME_KEY, name);
}

function readOfflineEntries(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_OFFLINE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineEntry(playerName: string, score: number): LeaderboardEntry {
  const existing = readOfflineEntries();
  const newItem: LeaderboardEntry = {
    id: `local-${Date.now()}`,
    rank: 1,
    player_name: playerName,
    score,
    created_at: new Date().toISOString(),
  };
  const merged = [...existing, newItem]
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map((entry, idx) => ({...entry, rank: idx + 1}));

  localStorage.setItem(STORAGE_OFFLINE_KEY, JSON.stringify(merged));
  return merged.find((e) => e.id === newItem.id) ?? newItem;
}

export async function fetchLeaderboard(): Promise<LeaderboardResult> {
  try {
    const res = await fetch('/api/scores');
    if (!res.ok) throw new Error('API error');
    const data = (await res.json()) as LeaderboardEntry[];
    return {entries: data.slice(0, 20), source: 'server'};
  } catch {
    return {entries: readOfflineEntries(), source: 'offline'};
  }
}

export async function fetchBestScore(): Promise<number> {
  try {
    const res = await fetch('/api/scores/best');
    if (!res.ok) throw new Error('API error');
    const data = (await res.json()) as {best_score?: number};
    return typeof data.best_score === 'number' ? data.best_score : getSavedBestScore();
  } catch {
    return getSavedBestScore();
  }
}

export async function submitPlayerScore(
  playerName: string,
  score: number
): Promise<{entry: LeaderboardEntry; source: 'server' | 'offline'}> {
  const cleanName = playerName.trim().replace(/\s+/g, ' ').slice(0, 24);
  setSavedPlayerName(cleanName);
  const offlineSaved = saveOfflineEntry(cleanName, score);

  try {
    const res = await fetch('/api/scores', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({player_name: cleanName, score}),
    });
    if (!res.ok) throw new Error('API error');
    const serverEntry = (await res.json()) as LeaderboardEntry;
    return {entry: serverEntry, source: 'server'};
  } catch {
    return {entry: offlineSaved, source: 'offline'};
  }
}
