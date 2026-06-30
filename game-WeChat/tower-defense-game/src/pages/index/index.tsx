import React, { useEffect } from 'react';
import { View, Text, ScrollView } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { LEVELS, CHAPTERS } from '../../utils/config/levels';
import { usePlayerStore } from '../../store/playerStore';
import styles from './index.module.scss';

const Index: React.FC = () => {
  const load = usePlayerStore((s) => s.load);
  const getLevelStars = usePlayerStore((s) => s.getLevelStars);
  const isLevelUnlocked = usePlayerStore((s) => s.isLevelUnlocked);
  const totalKills = usePlayerStore((s) => s.totalKills);

  useEffect(() => {
    load();
  }, [load]);

  const handleLevelTap = (levelId: number) => {
    if (!isLevelUnlocked(levelId)) {
      Taro.showToast({ title: '请先通关上一关', icon: 'none' });
      return;
    }
    Taro.navigateTo({ url: `/pages/game/index?level=${levelId}` });
  };

  return (
    <View className={styles.container}>
      <View className={styles.header}>
        <Text className={styles.titleEmoji}>☯️</Text>
        <Text className={styles.title}>阴镇守塔</Text>
        <Text className={styles.subtitle}>符咒结阵，超度百鬼夜行</Text>
        {totalKills > 0 && (
          <Text className={styles.stats}>累计超度 {totalKills} 只恶鬼</Text>
        )}
      </View>

      <ScrollView className={styles.levelList} scrollY>
        {CHAPTERS.map((chapter) => (
          <View key={chapter} className={styles.chapterBlock}>
            <Text className={styles.chapterTitle}>{chapter}</Text>
            {LEVELS.filter((l) => l.chapter === chapter).map((level) => {
              const stars = getLevelStars(level.id);
              const unlocked = isLevelUnlocked(level.id);
              return (
                <View
                  key={level.id}
                  className={`${styles.levelCard} ${!unlocked ? styles.locked : ''}`}
                  onClick={() => handleLevelTap(level.id)}
                >
                  <View className={styles.levelIcon}>
                    <Text>{unlocked ? '⛩️' : '🔒'}</Text>
                  </View>
                  <View className={styles.levelInfo}>
                    <Text className={styles.levelName}>{level.name}</Text>
                    <Text className={styles.levelDesc}>{level.description}</Text>
                    <Text className={styles.levelMeta}>
                      {level.waves.length} 波 · {level.gridSize.rows}×{level.gridSize.cols}
                      {level.gateTiles ? ' · 有法阵' : ''}
                    </Text>
                  </View>
                  <View className={styles.levelStars}>
                    {[1, 2, 3].map((s) => (
                      <Text key={s} className={s <= stars ? styles.starOn : styles.starOff}>
                        {s <= stars ? '⭐' : '☆'}
                      </Text>
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>

      <View className={styles.footer}>
        <Text className={styles.footerText}>建造防御塔 · 释放道法 · 守护阵眼</Text>
      </View>
    </View>
  );
};

export default Index;
