import React from 'react';
import { View, Text } from '@tarojs/components';
import { ITEM_TYPES, MAX_SLOTS } from '../../utils/levelConfig';
import styles from './index.module.scss';

interface SlotItem {
  id: number;
  type: number;
}

interface SlotBarProps {
  slots: SlotItem[];
}

const SlotBar: React.FC<SlotBarProps> = ({ slots }) => {
  // 渲染7个槽位
  const renderSlots = () => {
    const elements: React.ReactElement[] = [];
    for (let i = 0; i < MAX_SLOTS; i++) {
      const slotItem = slots[i];
      if (slotItem !== undefined) {
        const itemType = ITEM_TYPES[slotItem.type];
        elements.push(
          <View
            key={slotItem.id}
            className={styles.slotFilled}
            style={{ backgroundColor: itemType.color }}
          >
            <Text className={styles.slotEmoji}>{itemType.emoji}</Text>
          </View>
        );
      } else {
        elements.push(
          <View key={`empty-${i}`} className={styles.slotEmpty} />
        );
      }
    }
    return elements;
  };

  return (
    <View className={styles.container}>
      <View className={styles.bar}>
        {renderSlots()}
      </View>
    </View>
  );
};

export default React.memo(SlotBar);
