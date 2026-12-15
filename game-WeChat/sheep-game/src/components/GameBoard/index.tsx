import React, { useMemo } from 'react';
import Taro from '@tarojs/taro';
import { View } from '@tarojs/components';
import { BoardItem, getBoardDimensions } from '../../utils/gameLogic';
import { CELL_SIZE } from '../../utils/levelConfig';
import GameItem from '../GameItem';
import styles from './index.module.scss';

interface GameBoardProps {
  items: BoardItem[];
  onItemTap: (id: number) => void;
}

const GameBoard: React.FC<GameBoardProps> = ({ items, onItemTap }) => {
  const dimensions = useMemo(() => getBoardDimensions(items), [items]);

  // 按层级排序渲染（底层先渲染，高层后渲染覆盖）
  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      if (a.layer !== b.layer) return a.layer - b.layer;
      return a.row - b.row;
    });
  }, [items]);

  return (
    <View className={styles.container}>
      <View
        className={styles.board}
        style={{
          width: Taro.pxTransform(dimensions.width),
          height: Taro.pxTransform(dimensions.height),
        }}
      >
        {sortedItems.map(item => (
          !item.removed && (
            <GameItem
              key={item.id}
              item={item}
              allItems={items}
              cellSize={CELL_SIZE}
              onTap={onItemTap}
            />
          )
        ))}
      </View>
    </View>
  );
};

export default React.memo(GameBoard);
