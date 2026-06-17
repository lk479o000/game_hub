import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Gamepad2, Sun, Moon, Menu, X } from 'lucide-react';
import { useThemeStore } from '@/store/themeStore';
import SearchBar from '@/components/SearchBar';

// 顶部导航栏组件
export default function NavBar() {
  const { isDark, toggleTheme } = useThemeStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-dark-900/80 backdrop-blur-lg border-b border-gradient">
      {/* 底部渐变边框 */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-primary-500/20 to-transparent" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* 左侧：Logo */}
          <Link to="/" className="flex items-center gap-2 group">
            <Gamepad2 className="w-6 h-6 text-primary-400 group-hover:text-primary-300 transition-colors" />
            <span className="font-display font-bold text-xl neon-text text-primary-300">
              Game Hub
            </span>
          </Link>

          {/* 中间：搜索栏（桌面端） */}
          <div className="hidden md:flex flex-1 max-w-md mx-8">
            <SearchBar value={searchValue} onChange={setSearchValue} />
          </div>

          {/* 右侧：主题切换 + 移动端菜单按钮 */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-800/50 transition-colors"
              aria-label="切换主题"
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-800/50 transition-colors"
              aria-label="菜单"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* 移动端菜单 */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-dark-700/50 bg-dark-900/95 backdrop-blur-lg">
          <div className="px-4 py-3">
            <SearchBar value={searchValue} onChange={setSearchValue} />
          </div>
        </div>
      )}
    </nav>
  );
}
