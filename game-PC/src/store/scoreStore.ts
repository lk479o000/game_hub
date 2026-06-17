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

const STORAGE_KEY = 'gamehub_scores';
const MAX_SCORES_PER_GAME = 50;

// 从 localStorage 加载分数
function loadScores(): Record<string, ScoreEntry[]> {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : {};
  } catch {
    return {};
  }
}

// 保存分数到 localStorage
function saveScores(scores: Record<string, ScoreEntry[]>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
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
