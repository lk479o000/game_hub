import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Gamepad2, Menu, X, Trophy } from 'lucide-react';
import SearchBar from '@/components/SearchBar';

// 顶部导航栏组件
export default function NavBar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const searchValue = searchParams.get('q') ?? '';

  const handleSearch = (value: string) => {
    if (location.pathname !== '/') {
      if (value) {
        navigate(`/?${new URLSearchParams({ q: value }).toString()}`);
      } else {
        navigate('/');
      }
      return;
    }
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set('q', value);
    } else {
      next.delete('q');
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-dark-900/80 backdrop-blur-lg border-b border-dark-700/50">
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
            <SearchBar value={searchValue} onChange={handleSearch} />
          </div>

          {/* 右侧：排行榜 + 移动端菜单按钮 */}
          <div className="flex items-center gap-2">
            <Link
              to="/leaderboard"
              className="hidden md:inline-flex items-center gap-1.5 min-h-11 px-3 rounded-lg text-dark-300 hover:text-dark-100 hover:bg-dark-800/50 transition-colors"
            >
              <Trophy className="w-5 h-5" />
              <span className="text-sm font-medium">排行榜</span>
            </Link>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden flex items-center justify-center p-2 min-h-11 min-w-11 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-800/50 transition-colors"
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
            <SearchBar value={searchValue} onChange={handleSearch} />
          </div>
          <div className="px-4 pb-3">
            <Link
              to="/leaderboard"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 min-h-11 text-dark-300 hover:text-dark-100 transition-colors"
            >
              <Trophy className="w-5 h-5" />
              <span className="text-sm font-medium">排行榜</span>
            </Link>
          </div>
        </div>
      )}
    </nav>
  );
}
