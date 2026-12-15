import React, { useEffect } from 'react';
import { View, Text } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useGameStore } from '../../store/gameStore';
import { LEVELS } from '../../utils/levelConfig';
import GameBoard from '../../components/GameBoard';
import styles from './index.module.scss';

const Game: React.FC = () => {
  const router = useRouter();
  const level = parseInt(router.params.level || '1', 10);

  const {
    grid,
    arrowsRemaining,
    gameStatus,
    moves,
    undoStack,
    lastFired,
    startGame,
    fireArrow,
    resetGame,
    undoMove,
    clearLastFired,
  } = useGameStore();

  useEffect(() => {
    startGame(level);
  }, [level, startGame]);

  // 胜利跳转结果页
  // 必须 replace：这局已经结算，留在栈里等于留一块死棋盘，
  // 结果页「再玩一次」再 redirectTo 回来时，用户点返回会掉到那局已结束的旧棋盘上
  useEffect(() => {
    if (gameStatus === 'won') {
      const timer = setTimeout(() => {
        Taro.redirectTo({
          url: `/pages/result/index?status=${gameStatus}&moves=${moves}&level=${level}`,
        });
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [gameStatus, moves, level]);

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
          <Text className={styles.scoreText}>剩余 {arrowsRemaining}</Text>
        </View>
      </View>

      {/* 步数提示 */}
      <View className={styles.movesRow}>
        <Text className={styles.movesText}>{moves} 步</Text>
      </View>

      {/* 游戏棋盘 */}
      <View className={styles.boardArea}>
        <GameBoard
          grid={grid}
          size={levelConfig.size}
          moves={moves}
          lastFired={lastFired}
          onCellTap={fireArrow}
          onFiredAnimEnd={clearLastFired}
        />
      </View>

      {/* 工具栏 */}
      <View className={styles.toolBar}>
        <View
          className={`${styles.toolBtn} ${undoStack.length === 0 ? styles.toolDisabled : ''}`}
          onClick={undoMove}
        >
          <Text className={styles.toolEmoji}>↩️</Text>
          <Text className={styles.toolLabel}>撤回</Text>
        </View>
        <View className={styles.toolBtn} onClick={resetGame}>
          <Text className={styles.toolEmoji}>🔄</Text>
          <Text className={styles.toolLabel}>重来</Text>
        </View>
      </View>

      {/* 胜利遮罩 */}
      {gameStatus === 'won' && (
        <View className={styles.overlay}>
          <Text className={styles.overlayEmoji}>🎉</Text>
          <Text className={styles.overlayText}>恭喜过关！</Text>
        </View>
      )}

      {/* 卡住遮罩（含重置按钮） */}
      {gameStatus === 'stuck' && (
        <View className={styles.overlay}>
          <View className={styles.stuckCard}>
            <Text className={styles.overlayEmoji}>🤔</Text>
            <Text className={styles.overlayText}>无法继续了</Text>
            <Text className={styles.stuckHint}>没有箭头可以滑出，试试撤回或重来</Text>
            <View className={styles.stuckActions}>
              <View
                className={`${styles.stuckBtn} ${undoStack.length === 0 ? styles.toolDisabled : ''}`}
                onClick={undoMove}
              >
                <Text className={styles.stuckBtnText}>撤回一步</Text>
              </View>
              <View className={styles.stuckBtnPrimary} onClick={resetGame}>
                <Text className={styles.stuckBtnTextWhite}>重新开始</Text>
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

export default Game;
