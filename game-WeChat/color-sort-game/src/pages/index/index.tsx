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
        <Text className={styles.titleEmoji}>🧪</Text>
        <Text className={styles.title}>颜色分类</Text>
        <Text className={styles.subtitle}>将相同颜色倒入同一试管</Text>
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
                {level.colors}色 · {level.tubeCount}管
              </Text>
            </View>
            <View className={styles.levelArrow}>
              <Text className={styles.arrowText}>›</Text>
            </View>
          </View>
        ))}
      </View>

      {/* 玩法说明 */}
      <View className={styles.rules}>
        <Text className={styles.rulesTitle}>玩法说明</Text>
        <Text className={styles.rulesText}>1. 点击选中一个试管</Text>
        <Text className={styles.rulesText}>2. 再点击另一个试管倒入</Text>
        <Text className={styles.rulesText}>3. 只能将同色液体倒入同色顶部</Text>
        <Text className={styles.rulesText}>4. 所有试管分类完成即过关</Text>
      </View>
    </View>
  );
};

export default Index;
