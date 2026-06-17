import { create } from 'zustand';

// 主题状态接口
interface ThemeStore {
  theme: 'dark' | 'light';
  isDark: boolean;
  toggleTheme: () => void;
}

function getInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem('gamehub_theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* ignore */ }
  return 'dark';
}

const initialTheme = getInitialTheme();

// 初始化时同步 DOM class
if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialTheme === 'dark');
}

export const useThemeStore = create<ThemeStore>((set) => ({
  theme: initialTheme,
  isDark: initialTheme === 'dark',
  toggleTheme: () => set((state) => {
    const next = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    localStorage.setItem('gamehub_theme', next);
    return { theme: next, isDark: next === 'dark' };
  }),
}));
