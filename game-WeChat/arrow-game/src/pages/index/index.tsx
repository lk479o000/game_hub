import React from 'react';
import { View, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { LEVELS } from '../../utils/levelConfig';
import styles from './index.module.scss';

const Index: React.FC = () => {
  const handleLevelTap = (levelId: number) => {
    Taro.navigateTo({ url: `/pages/game/index?level=${levelId}` });
  };

  return (
    <View className={styles.container}>
      {/* 标题区域 */}
      <View className={styles.header}>
        <Text className={styles.titleEmoji}>🎯</Text>
        <Text className={styles.title}>箭头解谜</Text>
        <Text className={styles.subtitle}>按正确顺序点击箭头，使其滑出网格</Text>
      </View>

      {/* 关卡列表 */}
      <View className={styles.levelList}>
        {LEVELS.map((level) => (
          <View
            key={level.id}
            className={styles.levelCard}
            onClick={() => handleLevelTap(level.id)}
          >
            <View className={styles.levelInfo}>
              <Text className={styles.levelName}>{level.name}</Text>
              <Text className={styles.levelDesc}>{level.description}</Text>
            </View>
            <View className={styles.levelMeta}>
              <Text className={styles.levelMetaText}>
                {level.size}×{level.size} · {level.arrows}箭头
              </Text>
            </View>
            <View className={styles.levelArrow}>
              <Text className={styles.arrowText}>›</Text>
            </View>
          </View>
        ))}
      </View>

      {/* 底部提示 */}
      <View className={styles.footer}>
        <Text className={styles.footerText}>更多关卡持续更新中...</Text>
      </View>
    </View>
  );
};

export default Index;
