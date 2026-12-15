import React from 'react';
import { View, Text } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { LEVELS } from '../../config/levels';
import { useGameStore } from '../../store/gameStore';
import styles from './index.module.scss';

const formatTime = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const ResultPage: React.FC = () => {
  const router = useRouter();
  const stored = useGameStore((s) => s.lastResult);
  const p = router.params;
  // 刚打完结算时以 store 为准：应用内 redirectTo 在 H5 会丢 query，只读 URL 会显示成一串 0
  const useUrl = !!p.level && (!stored || Number(p.level) !== stored.levelId);
  const src = useUrl ? null : stored;
  const levelId = src ? src.levelId : parseInt(p.level || '1', 10);
  const won = src ? src.won : p.won === '1';
  const kills = src ? src.kills : parseInt(p.kills || '0', 10);
  const gold = src ? src.gold : parseInt(p.gold || '0', 10);
  const timeSec = src ? src.timeSec : parseInt(p.time || '0', 10);
  const baseHp = src ? src.baseHp : parseInt(p.baseHp || '0', 10);
  const wave = src ? src.wave : parseInt(p.wave || '0', 10);
  const total = src ? src.totalWaves : parseInt(p.total || '0', 10);

  const level = LEVELS.find((l) => l.id === levelId);
  const nextLevel = LEVELS.find((l) => l.id === levelId + 1);

  const handleRetry = () => {
    Taro.redirectTo({ url: `/pages/game/index?level=${levelId}` });
  };

  const handleNext = () => {
    if (nextLevel) {
      Taro.redirectTo({ url: `/pages/game/index?level=${nextLevel.id}` });
    } else {
      Taro.reLaunch({ url: '/pages/index/index' });
    }
  };

  const handleHome = () => {
    Taro.reLaunch({ url: '/pages/index/index' });
  };

  return (
    <View className={styles.container}>
      <View className={styles.card}>
        <Text className={styles.emoji}>{won ? '🎉' : '💀'}</Text>
        <Text className={styles.title}>{won ? '防守成功！' : '防线失守'}</Text>
        <Text className={styles.subTitle}>{level ? `第${level.id}关 · ${level.name}` : ''}</Text>

        <View className={styles.stats}>
          <View className={styles.statRow}>
            <Text className={styles.statLabel}>波次</Text>
            <Text className={styles.statValue}>{wave}/{total}</Text>
          </View>
          <View className={styles.statRow}>
            <Text className={styles.statLabel}>剩余基地血量</Text>
            <Text className={styles.statValue}>{baseHp}</Text>
          </View>
          <View className={styles.statRow}>
            <Text className={styles.statLabel}>击杀数</Text>
            <Text className={styles.statValue}>{kills}</Text>
          </View>
          <View className={styles.statRow}>
            <Text className={styles.statLabel}>用时</Text>
            <Text className={styles.statValue}>{formatTime(timeSec)}</Text>
          </View>
        </View>

        <View className={styles.reward}>
          <Text className={styles.rewardText}>获得金币 +{gold}</Text>
          <Text className={styles.rewardHint}>{won ? '通关金币 + 击杀奖励' : '仅本局击杀奖励'}</Text>
        </View>

        <View className={styles.btns}>
          <View className={styles.btn} onClick={handleRetry}>
            <Text className={styles.btnText}>重试</Text>
          </View>
          {won && (
            <View className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleNext}>
              <Text className={styles.btnText}>下一关</Text>
            </View>
          )}
          <View className={`${styles.btn} ${styles.btnGhost}`} onClick={handleHome}>
            <Text className={styles.btnText}>返回选关</Text>
          </View>
        </View>
      </View>
    </View>
  );
};

export default ResultPage;
