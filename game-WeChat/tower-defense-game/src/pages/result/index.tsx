import React from 'react';
import { View, Text, Button } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useGameStore } from '../../store/gameStore';
import { getLevelConfig } from '../../utils/config/levels';
import styles from './index.module.scss';

const ResultPage: React.FC = () => {
  const router = useRouter();
  const levelId = parseInt(router.params.level || '1', 10);

  const { status, currentLevel, score, gold, kills, replayLevel, nextLevel } =
    useGameStore();

  const result = useGameStore.getState().getResult();
  const isVictory = status === 'won';
  const stars = result?.stars || 0;
  const timeSec = result?.time ?? 0;
  const levelConfig = getLevelConfig(levelId);

  const handleReplay = () => {
    replayLevel();
    Taro.redirectTo({ url: `/pages/game/index?level=${levelId}` });
  };

  const handleNextLevel = () => {
    const next = nextLevel();
    Taro.redirectTo({ url: `/pages/game/index?level=${next}` });
  };

  const handleBackToMenu = () => {
    Taro.reLaunch({ url: '/pages/index/index' });
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <View className={styles.container}>
      <View className={styles.resultHeader}>
        <Text className={styles.resultEmoji}>{isVictory ? '🎊' : '💀'}</Text>
        <Text className={styles.resultTitle}>
          {isVictory ? '阵眼守住！' : '阵眼被破...'}
        </Text>
        <Text className={styles.levelInfo}>
          {levelConfig?.chapter} · {levelConfig?.name || `关卡 ${currentLevel}`}
        </Text>
      </View>

      {isVictory && (
        <View className={styles.starsContainer}>
          {[1, 2, 3].map((star) => (
            <Text
              key={star}
              className={`${styles.star} ${star <= stars ? styles.earned : ''}`}
            >
              {star <= stars ? '⭐' : '☆'}
            </Text>
          ))}
        </View>
      )}

      <View className={styles.statsContainer}>
        <View className={styles.statItem}>
          <Text className={styles.statLabel}>得分</Text>
          <Text className={styles.statValue}>{score}</Text>
        </View>
        <View className={styles.statItem}>
          <Text className={styles.statLabel}>超度恶鬼</Text>
          <Text className={styles.statValue}>{kills}</Text>
        </View>
        <View className={styles.statItem}>
          <Text className={styles.statLabel}>剩余阴钞</Text>
          <Text className={styles.statValue}>{gold}</Text>
        </View>
        <View className={styles.statItem}>
          <Text className={styles.statLabel}>用时</Text>
          <Text className={styles.statValue}>{formatTime(timeSec)}</Text>
        </View>
      </View>

      <View className={styles.buttonsContainer}>
        <Button className={styles.replayBtn} onClick={handleReplay}>
          再战
        </Button>
        {isVictory && levelId < 5 && (
          <Button className={styles.nextBtn} onClick={handleNextLevel}>
            下一关
          </Button>
        )}
        <Button className={styles.backBtn} onClick={handleBackToMenu}>
          返回选关
        </Button>
      </View>
    </View>
  );
};

export default ResultPage;
