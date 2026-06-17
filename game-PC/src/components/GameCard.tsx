import { useNavigate } from 'react-router-dom';
import type { GameConfig } from '@/games/types';

// 游戏卡片组件
interface GameCardProps {
  game: GameConfig;
}

export default function GameCard({ game }: GameCardProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    navigate(`/game/${game.id}`);
  };

  return (
    <div
      onClick={handleClick}
      className="game-card-hover rounded-xl overflow-hidden bg-dark-800/50 border border-dark-700/50 hover:border-primary-500/50 cursor-pointer group"
    >
      {/* 顶部：渐变背景 + 游戏图标 */}
      <div className={`relative bg-gradient-to-br ${game.color} p-6 flex items-center justify-center min-h-[140px]`}>
        {/* 图案叠加层 */}
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.3),transparent_70%)]" />
        <span className="text-5xl relative z-10 drop-shadow-lg group-hover:scale-110 transition-transform duration-300">
          {game.icon}
        </span>
      </div>

      {/* 底部：游戏信息 */}
      <div className="p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-semibold text-lg text-dark-100 group-hover:text-primary-300 transition-colors">
            {game.name}
          </h3>
          <span className="rounded-full bg-primary-500/20 text-primary-300 text-xs px-2 py-0.5">
            {game.category === 'puzzle' ? '益智' :
             game.category === 'casual' ? '休闲' :
             game.category === 'action' ? '动作' : '策略'}
          </span>
        </div>
        <p className="text-dark-400 text-sm line-clamp-2">
          {game.description}
        </p>
      </div>
    </div>
  );
}
