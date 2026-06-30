import React from 'react';
import { View, Text } from '@tarojs/components';
import { Direction, DIR_EMOJI } from '../../utils/levelConfig';
import styles from './index.module.scss';

interface ArrowCellProps {
  dir: Direction;
  movable: boolean; // 是否可滑出（用于视觉提示）
  onTap: () => void;
}

const ArrowCell: React.FC<ArrowCellProps> = ({ dir, movable, onTap }) => {
  return (
    <View
      className={`${styles.cell} ${movable ? styles.movable : ''}`}
      onClick={onTap}
    >
      <View className={styles.arrow}>
        <Text className={styles.arrowIcon}>{DIR_EMOJI[dir]}</Text>
      </View>
    </View>
  );
};

export default React.memo(ArrowCell);
