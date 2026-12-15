import React from 'react';
import { View } from '@tarojs/components';
import { Tube } from '../../utils/gameLogic';
import TubeView from '../TubeView';
import styles from './index.module.scss';

interface GameBoardProps {
  tubes: Tube[];
  selectedTube: number;
  capacity: number;
  onTubeTap: (index: number) => void;
}

const GameBoard: React.FC<GameBoardProps> = ({ tubes, selectedTube, capacity, onTubeTap }) => {
  // 计算每行试管数（最多6个一行，750rpx 设计下 7 个会超出内容宽度）
  const maxPerRow = 6;
  const rows: Tube[][] = [];
  for (let i = 0; i < tubes.length; i += maxPerRow) {
    rows.push(tubes.slice(i, i + maxPerRow));
  }

  return (
    <View className={styles.container}>
      {rows.map((row, rowIdx) => (
        <View key={`row-${rowIdx}`} className={styles.row}>
          {row.map((tube, colIdx) => {
            const tubeIndex = rowIdx * maxPerRow + colIdx;
            return (
              <TubeView
                key={`tube-${tubeIndex}`}
                tube={tube}
                tubeIndex={tubeIndex}
                isSelected={selectedTube === tubeIndex}
                capacity={capacity}
                onTap={onTubeTap}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
};

export default React.memo(GameBoard);
