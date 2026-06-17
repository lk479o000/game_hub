import { useParams } from 'react-router-dom';
import GameContainer from '@/components/GameContainer';

// 游戏运行页
export default function Play() {
  const { id } = useParams<{ id: string }>();

  if (!id) return null;

  return (
    <div className="h-[calc(100vh-4rem)] -mt-16 pt-16 p-0">
      <GameContainer gameId={id} />
    </div>
  );
}
