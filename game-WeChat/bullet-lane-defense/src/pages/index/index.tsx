import React from 'react';
import { View, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { LEVELS } from '../../config/levels';
import { usePlayerStore } from '../../store/playerStore';
import styles from './index.module.scss';

const IndexPage: React.FC = () => {
  const gold = usePlayerStore((s) => s.gold);
  const cleared = usePlayerStore((s) => s.cleared);
  const maxUnlocked = usePlayerStore((s) => s.maxUnlocked);

  const handleLevelClick = (id: number) => {
    if (id > maxUnlocked) {
      Taro.showToast({ title: '先通关前面的关卡', icon: 'none' });
      return;
    }
    Taro.navigateTo({ url: `/pages/game/index?level=${id}` });
  };

  return (
    <View className={styles.container}>
      <View className={styles.header}>
        <Text className={styles.title}>弹道通道防御</Text>
        <View className={styles.currency}>
          <Text className={styles.currencyItem}>金币 {gold}</Text>
        </View>
      </View>

      <Text className={styles.subtitle}>选择关卡</Text>

      <View className={styles.grid}>
        {LEVELS.map((lv) => {
          const unlocked = lv.id <= maxUnlocked;
          const done = cleared.includes(lv.id);
          return (
            <View
              key={lv.id}
              className={`${styles.card} ${!unlocked ? styles.locked : ''} ${done ? styles.cleared : ''}`}
              onClick={() => handleLevelClick(lv.id)}
            >
              <Text className={styles.cardNum}>{lv.id}</Text>
              <Text className={styles.cardName}>{lv.name}</Text>
              <Text className={styles.cardWaves}>{lv.waves} 波</Text>
              {done && <Text className={styles.cardBadge}>已通关</Text>}
              {!unlocked && <Text className={styles.cardLock}>锁</Text>}
            </View>
          );
        })}
      </View>
    </View>
  );
};

export default IndexPage;
