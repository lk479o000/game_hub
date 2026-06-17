import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Play } from 'lucide-react';
import { getGameById } from '@/games/registry';
import ScoreBoard from '@/components/ScoreBoard';

// 游戏详情页
export default function GameDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const game = id ? getGameById(id) : undefined;

  if (!game) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <p className="text-4xl mb-4">😵</p>
          <p className="text-dark-400">游戏不存在</p>
          <button
            onClick={() => navigate('/')}
            className="mt-4 text-primary-400 hover:text-primary-300 transition-colors"
          >
            返回首页
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* 返回按钮 */}
      <button
        onClick={() => navigate('/')}
        className="flex items-center gap-2 text-dark-400 hover:text-dark-200 transition-colors mb-8"
      >
        <ArrowLeft className="w-5 h-5" />
        <span>返回</span>
      </button>

      {/* 游戏信息 */}
      <div className="flex flex-col md:flex-row gap-8 mb-12">
        {/* 游戏图标 */}
        <div className={`shrink-0 w-32 h-32 rounded-2xl bg-gradient-to-br ${game.color} flex items-center justify-center`}>
          <span className="text-6xl drop-shadow-lg">{game.icon}</span>
        </div>

        {/* 游戏详情 */}
        <div className="flex-1 space-y-4">
          <h1 className="font-display font-bold text-3xl text-dark-100">{game.name}</h1>
          <span className="inline-block rounded-full bg-primary-500/20 text-primary-300 text-xs px-3 py-1">
            {game.category === 'puzzle' ? '益智' :
             game.category === 'casual' ? '休闲' :
             game.category === 'action' ? '动作' : '策略'}
          </span>
          <p className="text-dark-400 leading-relaxed">{game.description}</p>
          <div className="text-dark-500 text-sm">
            <span className="text-dark-300">操作方式：</span>
            {game.controls}
          </div>

          {/* 开始游戏按钮 */}
          <button
            onClick={() => navigate(`/play/${game.id}`)}
            className="inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-primary-500 hover:bg-primary-600 text-white font-semibold text-lg transition-colors neon-glow"
          >
            <Play className="w-5 h-5" />
            开始游戏
          </button>
        </div>
      </div>

      {/* 排行榜 */}
      <section>
        <h2 className="font-display font-semibold text-xl text-dark-200 mb-4">排行榜</h2>
        <div className="bg-dark-800/30 border border-dark-700/50 rounded-xl p-4">
          <ScoreBoard gameId={game.id} />
        </div>
      </section>
    </div>
  );
}
