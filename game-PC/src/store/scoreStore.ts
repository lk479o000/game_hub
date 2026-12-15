import { create } from 'zustand';

// 分数记录接口
interface ScoreEntry {
  score: number;
  date: number;
}

// 分数状态接口
interface ScoreStore {
  scores: Record<string, ScoreEntry[]>;
  addScore: (gameId: string, score: number) => void;
  getTopScores: (gameId: string, limit?: number) => ScoreEntry[];
  getHighScore: (gameId: string) => number;
}

const SCHEMA_VERSION = 1;
const STORAGE_KEY = 'gamehub_scores';
const MAX_SCORES_PER_GAME = 50;

function isValidEntry(value: unknown): value is ScoreEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Partial<ScoreEntry>;
  return typeof entry.score === 'number' && Number.isFinite(entry.score) &&
    typeof entry.date === 'number' && Number.isFinite(entry.date);
}

// 从 localStorage 加载分数
function loadScores(): Record<string, ScoreEntry[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return {};
    const record = parsed as { version?: unknown; data?: unknown };
    if (record.version !== SCHEMA_VERSION || typeof record.data !== 'object' || record.data === null) {
      return {};
    }
    const data = record.data as Record<string, unknown>;
    const result: Record<string, ScoreEntry[]> = {};
    for (const [gameId, list] of Object.entries(data)) {
      if (Array.isArray(list)) {
        const valid = list.filter(isValidEntry)
          .sort((a, b) => b.score - a.score)
          .slice(0, MAX_SCORES_PER_GAME);
        if (valid.length > 0) result[gameId] = valid;
      }
    }
    return result;
  } catch {
    return {};
  }
}

// 保存分数到 localStorage（失败时仅保留内存 state）
function saveScores(scores: Record<string, ScoreEntry[]>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SCHEMA_VERSION, data: scores }));
  } catch { /* 无痕模式/配额满时降级为内存存储 */ }
}

// 分数状态管理
export const useScoreStore = create<ScoreStore>((set, get) => ({
  scores: loadScores(),

  addScore: (gameId: string, score: number) => {
    const scores = { ...get().scores };
    if (!scores[gameId]) scores[gameId] = [];
    scores[gameId] = [...scores[gameId], { score, date: Date.now() }]
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SCORES_PER_GAME);
    saveScores(scores);
    set({ scores });
  },

  getTopScores: (gameId: string, limit = 10) => {
    const scores = get().scores[gameId] || [];
    return scores.slice(0, limit);
  },

  getHighScore: (gameId: string) => {
    const scores = get().scores[gameId] || [];
    return scores.length > 0 ? scores[0].score : 0;
  },
}));
