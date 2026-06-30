import React, { useEffect, useState } from 'react';
import { View, Text } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { usePlayerStore } from '../../store/playerStore';
import styles from './index.module.scss';

const ResultPage: React.FC = () => {
  const router = useRouter();
  const result = router.params.result || 'won';
  const kills = parseInt(router.params.kills || '0', 10);
  const score = parseInt(router.params.score || '0', 10);
  const stageId = router.params.stage || '1-01';
  const gameTime = parseInt(router.params.time || '0', 10);

  const isWin = result === 'won';

  const { completeStage, isStageUnlocked } = usePlayerStore();
  const [stars, setStars] = useState(0);
  const [goldEarned, setGoldEarned] = useState(0);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saved) {
      // Calculate stars based on performance
      let earnedStars = 0;
      if (isWin) {
        earnedStars = 1; // Base star for winning
        if (kills >= 50) earnedStars = 2; // Kill threshold
        if (kills >= 100) earnedStars = 3; // Perfect
      }

      // Save progress
      completeStage(stageId, earnedStars, score, kills);
      setStars(earnedStars);

      // Calculate gold reward
      const parts = stageId.split('-');
      const chapter = parseInt(parts[0]);
      const baseReward = 20 + chapter * 10;
      setGoldEarned(baseReward + Math.floor(score / 10));

      setSaved(true);
    }
  }, [stageId]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleNextStage = () => {
    const parts = stageId.split('-');
    const nextStage = `${parts[0]}-${String(parseInt(parts[1]) + 1).padStart(2, '0')}`;
    if (isStageUnlocked(nextStage)) {
      Taro.redirectTo({ url: `/pages/game/index?stage=${nextStage}` });
    } else {
      Taro.navigateBack();
    }
  };

  return (
    <View className={styles.container}>
      <View className={styles.card}>
        <Text className={styles.emoji}>{isWin ? '🎉' : '💀'}</Text>
        <Text className={styles.title}>{isWin ? '胜利！' : '失败...'}</Text>

        {isWin && (
          <View className={styles.stars}>
            {[1, 2, 3].map((s) => (
              <Text key={s} className={`${styles.star} ${s <= stars ? styles.starEarned : ''}`}>
                {s <= stars ? '⭐' : '☆'}
              </Text>
            ))}
          </View>
        )}

        <View className={styles.stats}>
          <View className={styles.statRow}>
            <Text className={styles.statLabel}>击杀数</Text>
            <Text className={styles.statValue}>{kills}</Text>
          </View>
          <View className={styles.statRow}>
            <Text className={styles.statLabel}>分数</Text>
            <Text className={styles.statValue}>{score}</Text>
          </View>
          <View className={styles.statRow}>
            <Text className={styles.statLabel}>用时</Text>
            <Text className={styles.statValue}>{formatTime(gameTime)}</Text>
          </View>
        </View>

        <View className={styles.rewards}>
          <Text className={styles.rewardTitle}>获得奖励</Text>
          <View className={styles.rewardList}>
            <View className={styles.rewardItem}>
              <Text className={styles.rewardIcon}>💰</Text>
              <Text className={styles.rewardAmount}>+{goldEarned}</Text>
            </View>
            {stars > 0 && (
              <View className={styles.rewardItem}>
                <Text className={styles.rewardIcon}>⭐</Text>
                <Text className={styles.rewardAmount}>x{stars}</Text>
              </View>
            )}
          </View>
        </View>

        <View className={styles.btns}>
          <View className={styles.btn} onClick={() => Taro.navigateBack()}>
            <Text className={styles.btnText}>返回</Text>
          </View>
          <View className={`${styles.btn} ${styles.btnRetry}`} onClick={() => {
            Taro.redirectTo({ url: `/pages/game/index?stage=${stageId}` });
          }}>
            <Text className={styles.btnTextWhite}>重玩</Text>
          </View>
          {isWin && (
            <View className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleNextStage}>
              <Text className={styles.btnTextWhite}>下一关</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
};

export default ResultPage;
