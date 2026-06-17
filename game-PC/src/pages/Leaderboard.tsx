import { useState } from 'react';
import { gameConfigs } from '@/games/registry';
import ScoreBoard from '@/components/ScoreBoard';

// 排行榜页面
export default function Leaderboard() {
  const [activeGameId, setActiveGameId] = useState(gameConfigs[0]?.id ?? '');

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="font-display font-bold text-3xl text-dark-100 mb-8">排行榜</h1>

      {/* 游戏标签栏 */}
      <div className="flex gap-2 overflow-x-auto pb-4 mb-6 scrollbar-none">
        {gameConfigs.map((game) => (
          <button
            key={game.id}
            onClick={() => setActiveGameId(game.id)}
            className={`shrink-0 flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeGameId === game.id
                ? 'bg-primary-500 text-white'
                : 'bg-dark-800/50 text-dark-400 hover:text-dark-200'
            }`}
          >
            <span>{game.icon}</span>
            <span>{game.name}</span>
          </button>
        ))}
      </div>

      {/* 排行榜内容 */}
      {activeGameId && (
        <div className="bg-dark-800/30 border border-dark-700/50 rounded-xl p-6">
          <ScoreBoard gameId={activeGameId} />
        </div>
      )}
    </div>
  );
}
