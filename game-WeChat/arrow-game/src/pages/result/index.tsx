import React from 'react';
import { View, Text } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { LEVELS } from '../../utils/levelConfig';
import styles from './index.module.scss';

const Result: React.FC = () => {
  const router = useRouter();
  const status = router.params.status || 'won';
  const moves = parseInt(router.params.moves || '0', 10);
  const level = parseInt(router.params.level || '1', 10);

  const isWin = status === 'won';
  const levelConfig = LEVELS.find(l => l.id === level) || LEVELS[0];
  const hasNextLevel = level < LEVELS.length;

  const handleRetry = () => {
    Taro.redirectTo({ url: `/pages/game/index?level=${level}` });
  };

  const handleNextLevel = () => {
    if (hasNextLevel) {
      Taro.redirectTo({ url: `/pages/game/index?level=${level + 1}` });
    }
  };

  const handleHome = () => {
    Taro.reLaunch({ url: '/pages/index/index' });
  };

  return (
    <View className={styles.container}>
      <View className={styles.resultCard}>
        {/* 结果图标 */}
        <Text className={styles.resultEmoji}>
          {isWin ? '🎉' : '🤔'}
        </Text>

        {/* 结果标题 */}
        <Text className={styles.resultTitle}>
          {isWin ? '恭喜过关！' : '挑战未完成'}
        </Text>

        {/* 关卡信息 */}
        <Text className={styles.resultLevel}>{levelConfig.name}</Text>

        {/* 星级展示（胜利时） */}
        {isWin && (
          <View className={styles.starsRow}>
            <Text className={styles.star}>⭐</Text>
            <Text className={styles.star}>⭐</Text>
            <Text className={styles.star}>⭐</Text>
          </View>
        )}

        {/* 步数统计 */}
        <View className={styles.statsRow}>
          <View className={styles.statItem}>
            <Text className={styles.statValue}>{moves}</Text>
            <Text className={styles.statLabel}>步数</Text>
          </View>
          <View className={styles.statDivider} />
          <View className={styles.statItem}>
            <Text className={styles.statValue}>{levelConfig.arrows}</Text>
            <Text className={styles.statLabel}>箭头数</Text>
          </View>
        </View>

        {/* 操作按钮 */}
        <View className={styles.actions}>
          <View className={styles.primaryBtn} onClick={handleRetry}>
            <Text className={styles.primaryBtnText}>再玩一次</Text>
          </View>

          {isWin && hasNextLevel && (
            <View className={styles.secondaryBtn} onClick={handleNextLevel}>
              <Text className={styles.secondaryBtnText}>下一关</Text>
            </View>
          )}

          <View className={styles.textBtn} onClick={handleHome}>
            <Text className={styles.textBtnText}>返回首页</Text>
          </View>
        </View>
      </View>
    </View>
  );
};

export default Result;
