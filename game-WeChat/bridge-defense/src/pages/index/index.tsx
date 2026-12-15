import React, { useState } from 'react';
import { View, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { LEVELS } from '../../config/levels';
import { usePlayerStore } from '../../store/playerStore';
import styles from './index.module.scss';

const UPGRADES = [
  { id: 'damage', name: '破邪术', icon: '💥', maxLevel: 10, baseCost: 80 },
  { id: 'speed', name: '疾风术', icon: '⚡', maxLevel: 10, baseCost: 80 },
  { id: 'hp', name: '固桥术', icon: '🛡️', maxLevel: 10, baseCost: 60 },
];

const IndexPage: React.FC = () => {
  const [tab, setTab] = useState<'level' | 'upgrade'>('level');
  const { gold, upgradeLevels, isLevelUnlocked, getLevelStars, upgrade, getStatBonus } = usePlayerStore();
  const bonus = getStatBonus();

  const handleLevel = (id: number) => {
    if (!isLevelUnlocked(id)) return;
    Taro.navigateTo({ url: `/pages/game/index?level=${id}` });
  };

  const handleUpgrade = (id: string, baseCost: number, maxLevel: number) => {
    const lv = upgradeLevels[id] || 0;
    const cost = Math.round(baseCost * Math.pow(1.5, lv));
    if (!upgrade(id, cost, maxLevel)) {
      Taro.showToast({ title: '金币不足或已满级', icon: 'none' });
    }
  };

  return (
    <View className={styles.container}>
      <View className={styles.header}>
        <Text className={styles.title}>🌉 守桥射击</Text>
        <Text className={styles.subtitle}>道士小队守桥，打宝箱得道具，闯过倍增门！</Text>
        <Text className={styles.gold}>💰 {gold}</Text>
      </View>

      <View className={styles.tabs}>
        <View className={`${styles.tab} ${tab === 'level' ? styles.tabActive : ''}`} onClick={() => setTab('level')}>
          <Text>关卡</Text>
        </View>
        <View className={`${styles.tab} ${tab === 'upgrade' ? styles.tabActive : ''}`} onClick={() => setTab('upgrade')}>
          <Text>升级</Text>
        </View>
      </View>

      {tab === 'level' && (
        <View className={styles.levelGrid}>
          {LEVELS.map((lv) => {
            const unlocked = isLevelUnlocked(lv.levelId);
            const stars = getLevelStars(lv.levelId);
            return (
              <View
                key={lv.levelId}
                className={`${styles.levelCard} ${!unlocked ? styles.locked : ''}`}
                onClick={() => handleLevel(lv.levelId)}
              >
                {unlocked ? (
                  <>
                    <Text className={styles.levelNum}>{lv.levelId}</Text>
                    <Text className={styles.levelName}>{lv.name}</Text>
                    {stars > 0 && <Text className={styles.stars}>{'⭐'.repeat(stars)}</Text>}
                  </>
                ) : (
                  <Text className={styles.lockIcon}>🔒</Text>
                )}
              </View>
            );
          })}
        </View>
      )}

      {tab === 'upgrade' && (
        <View className={styles.upgradeList}>
          <View className={styles.bonusBar}>
            <Text>当前加成：伤害 +{(bonus.damage * 100).toFixed(0)}% | 攻速 +{(bonus.speed * 100).toFixed(0)}% | 桥梁 +{(bonus.hp * 100).toFixed(0)}%</Text>
          </View>
          {UPGRADES.map((u) => {
            const lv = upgradeLevels[u.id] || 0;
            const cost = Math.round(u.baseCost * Math.pow(1.5, lv));
            const maxed = lv >= u.maxLevel;
            return (
              <View key={u.id} className={styles.upgradeRow}>
                <Text className={styles.upgradeIcon}>{u.icon}</Text>
                <View className={styles.upgradeInfo}>
                  <Text className={styles.upgradeName}>{u.name}</Text>
                  <Text className={styles.upgradeLv}>Lv.{lv}/{u.maxLevel}</Text>
                </View>
                {maxed ? (
                  <Text className={styles.maxed}>MAX</Text>
                ) : (
                  <View className={styles.upgradeBtn} onClick={() => handleUpgrade(u.id, u.baseCost, u.maxLevel)}>
                    <Text>💰{cost}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      <View className={styles.tips}>
        <Text className={styles.tipsTitle}>玩法提示</Text>
        <Text>• 左右滑动控制道士小队位置</Text>
        <Text>• 左侧宝箱打爆得随机道具三选一</Text>
        <Text>• 中间倍增门（x10）和陷阱门（÷3）改变属性，打不打由你选</Text>
        <Text>• 别让僵尸越过防线！</Text>
      </View>
    </View>
  );
};

export default IndexPage;
