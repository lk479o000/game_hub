import React, { useEffect } from 'react';
import { View, Text } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useGameStore } from '../../store/gameStore';
import { LEVELS } from '../../utils/levelConfig';
import GameBoard from '../../components/GameBoard';
import SlotBar from '../../components/SlotBar';
import styles from './index.module.scss';

const Game: React.FC = () => {
  const router = useRouter();
  const level = parseInt(router.params.level || '1', 10);

  const {
    items,
    slots,
    gameStatus,
    score,
    moves,
    shuffleCount,
    undoCount,
    startGame,
    tapItem,
    resetGame,
    shuffleBoard,
    undoMove,
  } = useGameStore();

  useEffect(() => {
    startGame(level);
  }, [level, startGame]);

  // 游戏结束跳转结果页
  // 必须 replace：这局已经打完结算了，留在栈里就等于留一块死棋盘，
  // 结果页「再玩一次」再 redirectTo 回来时，用户点返回会掉到那局已结束的旧棋局上
  useEffect(() => {
    if (gameStatus === 'won' || gameStatus === 'lost') {
      const timer = setTimeout(() => {
        Taro.redirectTo({
          url: `/pages/result/index?status=${gameStatus}&score=${score}&level=${level}&moves=${moves}`,
        });
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [gameStatus, score, level, moves]);

  const levelConfig = LEVELS.find(l => l.id === level) || LEVELS[0];

  return (
    <View className={styles.container}>
      {/* 顶部栏 */}
      <View className={styles.topBar}>
        <View className={styles.backBtn} onClick={() => Taro.navigateBack()}>
          <Text className={styles.backText}>‹</Text>
        </View>
        <View className={styles.levelInfo}>
          <Text className={styles.levelName}>{levelConfig.name}</Text>
        </View>
        <View className={styles.scoreBox}>
          <Text className={styles.scoreText}>{score}分</Text>
        </View>
      </View>

      {/* 游戏棋盘 */}
      <View className={styles.boardArea}>
        <GameBoard items={items} onItemTap={tapItem} />
      </View>

      {/* 工具栏 */}
      <View className={styles.toolBar}>
        <View
          className={`${styles.toolBtn} ${undoCount <= 0 ? styles.toolDisabled : ''}`}
          onClick={undoMove}
        >
          <Text className={styles.toolEmoji}>↩️</Text>
          <Text className={styles.toolLabel}>撤回({undoCount})</Text>
        </View>
        <View className={styles.toolBtn} onClick={resetGame}>
          <Text className={styles.toolEmoji}>🔄</Text>
          <Text className={styles.toolLabel}>重来</Text>
        </View>
        <View
          className={`${styles.toolBtn} ${shuffleCount <= 0 ? styles.toolDisabled : ''}`}
          onClick={shuffleBoard}
        >
          <Text className={styles.toolEmoji}>🔀</Text>
          <Text className={styles.toolLabel}>洗牌({shuffleCount})</Text>
        </View>
      </View>

      {/* 槽位栏 */}
      <SlotBar slots={slots} />

      {/* 游戏结束遮罩 */}
      {(gameStatus === 'won' || gameStatus === 'lost') && (
        <View className={styles.overlay}>
          <Text className={styles.overlayEmoji}>
            {gameStatus === 'won' ? '🎉' : '😢'}
          </Text>
          <Text className={styles.overlayText}>
            {gameStatus === 'won' ? '恭喜过关！' : '挑战失败'}
          </Text>
        </View>
      )}
    </View>
  );
};

export default Game;
