import React from 'react';
import Taro from '@tarojs/taro';
import { View, Text } from '@tarojs/components';
import { ITEM_TYPES, ITEM_SIZE } from '../../utils/levelConfig';
import { BoardItem, isBlocked } from '../../utils/gameLogic';
import styles from './index.module.scss';

interface GameItemProps {
  item: BoardItem;
  allItems: BoardItem[];
  cellSize: number;
  onTap: (id: number) => void;
}

const GameItem: React.FC<GameItemProps> = ({ item, allItems, cellSize, onTap }) => {
  const blocked = isBlocked(item, allItems);
  const itemType = ITEM_TYPES[item.type];

  const left = item.col * cellSize;
  const top = item.row * cellSize;
  const zIndex = item.layer * 10 + item.row;

  return (
    <View
      className={`${styles.item} ${blocked ? styles.blocked : styles.active}`}
      style={{
        left: Taro.pxTransform(left),
        top: Taro.pxTransform(top),
        width: Taro.pxTransform(ITEM_SIZE),
        height: Taro.pxTransform(ITEM_SIZE),
        zIndex,
        backgroundColor: itemType.color,
      }}
      onClick={() => {
        if (!blocked) onTap(item.id);
      }}
    >
      <Text className={styles.emoji}>{itemType.emoji}</Text>
      {blocked && <View className={styles.mask} />}
    </View>
  );
};

export default React.memo(GameItem);
