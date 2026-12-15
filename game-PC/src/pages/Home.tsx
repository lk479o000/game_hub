import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { gameConfigs } from '@/games/registry';
import SearchBar from '@/components/SearchBar';
import CategoryFilter from '@/components/CategoryFilter';
import GameCard from '@/components/GameCard';

// 首页
export default function Home() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeCategory, setActiveCategory] = useState('all');
  const searchQuery = searchParams.get('q') ?? '';

  const handleSearch = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set('q', value);
    } else {
      next.delete('q');
    }
    setSearchParams(next, { replace: true });
  };

  // 根据搜索和分类筛选游戏
  const filteredGames = useMemo(() => {
    return gameConfigs.filter((game) => {
      const matchesSearch = searchQuery === '' ||
        game.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        game.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = activeCategory === 'all' || game.category === activeCategory;
      return matchesSearch && matchesCategory;
    });
  }, [searchQuery, activeCategory]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* 英雄区域 */}
        <section className="text-center mb-12 animate-fade-in-up">
          <h1 className="font-display font-black text-5xl md:text-7xl bg-gradient-to-r from-primary-600 via-neon-blue to-primary-600 bg-clip-text text-transparent mb-4">
            Game Hub
          </h1>
          <p className="text-dark-400 text-lg">
            即开即玩的网页游戏中心
          </p>
        </section>

        {/* 搜索栏 */}
        <div className="max-w-md mx-auto mb-8">
          <SearchBar value={searchQuery} onChange={handleSearch} />
        </div>

        {/* 分类筛选 */}
        <div className="mb-8">
          <CategoryFilter active={activeCategory} onChange={setActiveCategory} />
        </div>

        {/* 游戏网格 */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {filteredGames.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>

        {/* 无结果提示 */}
        {filteredGames.length === 0 && (
          <div className="text-center py-16 text-dark-400">
            <p className="text-4xl mb-4">🎮</p>
            <p>没有找到匹配的游戏</p>
          </div>
        )}
      </div>
  );
}
