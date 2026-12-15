import React from 'react';
import Taro from '@tarojs/taro';
import { View } from '@tarojs/components';
import { COLOR_MAP, LIQUID_HEIGHT } from '../../utils/levelConfig';
import { Tube, isTubeComplete } from '../../utils/gameLogic';
import styles from './index.module.scss';

interface TubeViewProps {
  tube: Tube;
  tubeIndex: number;
  isSelected: boolean;
  capacity: number;
  onTap: (index: number) => void;
}

const TubeView: React.FC<TubeViewProps> = ({ tube, tubeIndex, isSelected, capacity, onTap }) => {
  const isComplete = isTubeComplete(tube, capacity);

  return (
    <View
      className={`${styles.tube} ${isSelected ? styles.selected : ''} ${isComplete ? styles.complete : ''}`}
      onClick={() => onTap(tubeIndex)}
    >
      {/* 液体层 - 从底部向上渲染 */}
      <View className={styles.liquidContainer}>
        {tube.map((colorId, idx) => {
          const colorInfo = COLOR_MAP[colorId];
          const bottom = idx * LIQUID_HEIGHT;
          return (
            <View
              key={`liquid-${idx}`}
              className={styles.liquid}
              style={{
                backgroundColor: colorInfo?.color || '#ccc',
                bottom: Taro.pxTransform(bottom),
                height: Taro.pxTransform(LIQUID_HEIGHT),
              }}
            />
          );
        })}
      </View>

      {/* 试管轮廓 */}
      <View className={styles.tubeOutline} />

      {/* 选中指示器 */}
      {isSelected && (
        <View className={styles.selectedIndicator} />
      )}

      {/* 完成标记 */}
      {isComplete && (
        <View className={styles.completeMark}>✓</View>
      )}
    </View>
  );
};

export default React.memo(TubeView);
