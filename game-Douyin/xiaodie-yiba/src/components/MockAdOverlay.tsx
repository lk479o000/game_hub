import { useEffect, useState } from 'react';
import { View, Text } from '@tarojs/components';
import { AD_SCENE_LABEL, AD_SCENE_REWARD } from '../ads/types';
import { completeMockAd, subscribeMockAd, type MockAdRequest } from '../ads/mockAd';
import styles from './MockAdOverlay.module.scss';

export default function MockAdOverlay() {
  const [request, setRequest] = useState<MockAdRequest | null>(null);

  useEffect(() => subscribeMockAd(setRequest), []);

  if (!request) return null;

  return (
    <View className={styles.mask} id="mock-ad-mask">
      <View className={styles.panel}>
        <Text className={styles.badge}>开发环境</Text>
        <Text className={styles.title}>模拟激励视频</Text>
        <Text className={styles.scene}>场景：{AD_SCENE_LABEL[request.scene]}</Text>
        <View className={styles.rewardBox}>
          <Text className={styles.rewardLabel}>完整观看可得</Text>
          <Text className={styles.rewardText}>{AD_SCENE_REWARD[request.scene]}</Text>
        </View>
        <View className={styles.videoBox}>
          <View className={styles.playBtn}>
            <Text className={styles.playText}>▶</Text>
          </View>
          <Text className={styles.videoText}>Mock 广告 · 不产生真实收益</Text>
          <Text className={styles.videoSub}>真机环境将调用 tt.createRewardedVideoAd</Text>
        </View>
        <View className={styles.actions}>
          <View className={styles.skipBtn} id="mock-ad-skip" onClick={() => completeMockAd(false)}>
            <Text className={styles.skipText}>跳过</Text>
          </View>
          <View className={styles.completeBtn} id="mock-ad-complete" onClick={() => completeMockAd(true)}>
            <Text className={styles.completeText}>观看完成</Text>
          </View>
        </View>
      </View>
    </View>
  );
}
