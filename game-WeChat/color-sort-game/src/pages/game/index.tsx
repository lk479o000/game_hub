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
    tubes,
    selectedTube,
    gameStatus,
    moves,
    tubeCapacity,
    undoStack,
    extraTubeCount,
    startGame,
    tapTube,
    resetGame,
    undoMove,
    addExtraTube,
  } = useGameStore();

  useEffect(() => {
    startGame(level);
  }, [level, startGame]);

  // 游戏结束跳转
  // 必须 replace：这局已经结算，留在栈里等于留一个死局，
  // 结果页「再玩一次」再 redirectTo 回来时，用户点返回会掉到那局已结束的旧棋盘上
  useEffect(() => {
    if (gameStatus === 'won' || gameStatus === 'stuck') {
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
        <View className={styles.movesBox}>
          <Text className={styles.movesText}>{moves}步</Text>
        </View>
      </View>

      {/* 游戏棋盘 */}
      <View className={styles.boardArea}>
        <GameBoard
          tubes={tubes}
          selectedTube={selectedTube}
          capacity={tubeCapacity}
          onTubeTap={tapTube}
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
        <View
          className={`${styles.toolBtn} ${extraTubeCount <= 0 ? styles.toolDisabled : ''}`}
          onClick={addExtraTube}
        >
          <Text className={styles.toolEmoji}>🧪</Text>
          <Text className={styles.toolLabel}>加试管 {extraTubeCount}</Text>
        </View>
      </View>

      {/* 提示 */}
      {selectedTube >= 0 && (
        <View className={styles.hint}>
          <Text className={styles.hintText}>点击另一个试管倒入</Text>
        </View>
      )}

      {/* 游戏结束遮罩 */}
      {(gameStatus === 'won' || gameStatus === 'stuck') && (
        <View className={styles.overlay}>
          <Text className={styles.overlayEmoji}>
            {gameStatus === 'won' ? '🎉' : '🤔'}
          </Text>
          <Text className={styles.overlayText}>
            {gameStatus === 'won' ? '恭喜过关！' : '无法继续了'}
          </Text>
        </View>
      )}
    </View>
  );
};

export default Game;
