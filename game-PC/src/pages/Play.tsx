import { useParams, Link } from 'react-router-dom';
import GameContainer from '@/components/GameContainer';
import { getGameById } from '@/games/registry';

// 游戏运行页
export default function Play() {
  const { id } = useParams<{ id: string }>();
  const game = id ? getGameById(id) : undefined;

  if (!game || !id) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center space-y-4">
          <p className="text-4xl">😵</p>
          <p className="text-dark-400">游戏不存在</p>
          <Link to="/" className="inline-block text-primary-400 hover:text-primary-300 transition-colors">
            返回首页
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[calc(100dvh-4rem)] -mt-16 pt-16 p-0">
      <GameContainer gameId={id} />
    </div>
  );
}
