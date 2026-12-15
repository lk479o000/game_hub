import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { loadGame } from '@/games/index';
import { getGameById } from '@/games/registry';
import { useGameStore } from '@/store/gameStore';
import { useScoreStore } from '@/store/scoreStore';
import type { GameBase } from '@/games/types';

// 游戏容器组件
interface GameContainerProps {
  gameId: string;
}

export default function GameContainer({ gameId }: GameContainerProps) {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<GameBase | null>(null);
  const mountedRef = useRef(true);
  const generationRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const [won, setWon] = useState(false);
  const [finalScore, setFinalScore] = useState(0);

  const { startGame, stopGame } = useGameStore();
  const { addScore, getHighScore } = useScoreStore();
  const gameConfig = getGameById(gameId);

  // 初始化游戏
  const initGame = useCallback(async () => {
    const container = containerRef.current;
    if (!container) return;

    const generation = ++generationRef.current;
    setLoading(true);
    setError(null);
    setGameOver(false);
    setWon(false);

    try {
      const game = await loadGame(gameId);
      if (!mountedRef.current || generationRef.current !== generation) {
        game?.destroy();
        return;
      }
      if (!game) {
        setError('游戏不存在');
        setLoading(false);
        return;
      }

      gameRef.current = game;
      game.init(container);
      game.start();
      startGame(gameId);

      // 监听游戏结束事件
      game.onGameOver((score, result) => {
        if (!mountedRef.current || generationRef.current !== generation) return;
        setFinalScore(score);
        setWon(Boolean(result?.win));
        setGameOver(true);
        if (score > 0) addScore(gameId, score);
      });

      setLoading(false);
    } catch {
      if (mountedRef.current && generationRef.current === generation) {
        setError('游戏加载失败');
        setLoading(false);
      }
    }
  }, [gameId, addScore, startGame]);

  useEffect(() => {
    mountedRef.current = true;
    initGame();

    return () => {
      // 卸载时销毁游戏实例并使代次过期
      mountedRef.current = false;
      generationRef.current += 1;
      if (gameRef.current) {
        gameRef.current.destroy();
        gameRef.current = null;
      }
      stopGame();
    };
  }, [initGame, stopGame]);

  // 重新开始游戏
  const handleRestart = () => {
    if (loading) return;
    if (gameRef.current) {
      gameRef.current.destroy();
      gameRef.current = null;
    }
    initGame();
  };

  // 返回大厅
  const handleBackToLobby = useCallback(() => {
    navigate('/');
  }, [navigate]);

  useEffect(() => {
    if (!gameOver) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleBackToLobby();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameOver, handleBackToLobby]);

  const highScore = getHighScore(gameId);

  return (
    <div className="relative flex flex-col h-full">
      {/* 顶部控制栏 */}
      <div className="flex items-center justify-between px-4 py-2 bg-dark-900/80 backdrop-blur-sm border-b border-dark-700/50">
        <button
          onClick={() => navigate(`/game/${gameId}`)}
          className="flex items-center gap-2 text-dark-400 hover:text-dark-200 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="text-sm">返回</span>
        </button>

        <span className="font-display font-semibold text-dark-200">
          {gameConfig?.name ?? '游戏'}
        </span>

        {/* 右侧占位，保持标题居中 */}
        <div className="w-16" />
      </div>

      {/* 游戏容器 */}
      <div className="flex-1 relative bg-dark-950">
        {/* 加载状态 */}
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-dark-950/80 z-10">
            <div className="flex flex-col items-center gap-3">
              <div className="w-10 h-10 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
              <span className="text-dark-400 text-sm">加载中...</span>
            </div>
          </div>
        )}

        {/* 错误状态 */}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-dark-950/80 z-10">
            <div className="flex flex-col items-center gap-3">
              <span className="text-4xl">😵</span>
              <span className="text-dark-400 text-sm">{error}</span>
            </div>
          </div>
        )}

        {/* 游戏挂载点 */}
        <div ref={containerRef} className="w-full h-full" />
      </div>

      {/* 游戏结束遮罩 */}
      {gameOver && (
        <div className="absolute inset-0 flex items-center justify-center bg-dark-950 z-20 pointer-events-auto">
          <div className="bg-dark-800 border border-dark-700/50 rounded-xl p-8 max-w-sm w-full mx-4 text-center space-y-6 animate-fade-in-up">
            <h2 className="font-display font-bold text-2xl text-dark-100">{won ? '恭喜通关！' : '游戏结束'}</h2>

            <div className="space-y-2">
              <div className="text-dark-400 text-sm">得分</div>
              <div className="font-display font-bold text-4xl text-primary-400">{finalScore}</div>
              <div className="text-dark-400 text-xs">最高分: {highScore}</div>
            </div>

            <div className="flex flex-col gap-3">
              <button
                onClick={handleRestart}
                disabled={loading}
                className="w-full py-2.5 min-h-11 rounded-lg bg-primary-500 hover:bg-primary-600 text-white font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                再来一局
              </button>
              <button
                onClick={handleBackToLobby}
                disabled={loading}
                className="w-full py-2.5 min-h-11 rounded-lg bg-dark-700 hover:bg-dark-600 text-dark-300 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                返回大厅
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
