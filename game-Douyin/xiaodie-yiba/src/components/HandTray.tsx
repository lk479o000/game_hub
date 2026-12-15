import { View, Text } from '@tarojs/components';
import { PLAYER_COLORS } from '../config/gameConfig';
import type { PlayerState, PileSide } from '../types/game';
import { CardFaceView } from './CardView';
import styles from './HandTray.module.scss';

export interface HandTrayProps {
  player: PlayerState;
  selectedPile: PileSide | null;
  disabled?: boolean;
  legalCounts?: { top: number; bottom: number };
  onSelectPile: (pile: PileSide) => void;
}

const CARD_W = 108;

export default function HandTray({ player, selectedPile, disabled, legalCounts, onSelectPile }: HandTrayProps) {
  const color = PLAYER_COLORS[player.color];
  const top = player.deck[0];
  const bottom = player.deck[player.deck.length - 1];
  const sameCard = player.deck.length <= 1;
  const remainRatio = Math.max(0, Math.min(1, player.deck.length / 18));

  const renderCard = (pile: PileSide, card: typeof top, label: string) => {
    if (!card) {
      return (
        <View className={styles.emptySlot}>
          <Text className={styles.emptyText}>已出完</Text>
        </View>
      );
    }
    const selected = selectedPile === pile;
    const count = legalCounts ? legalCounts[pile] : undefined;
    const noMove = count === 0;
    return (
      <View
        className={`${styles.handCardWrap} ${selected ? styles.handCardSelected : ''} ${
          disabled ? styles.handCardDisabled : ''
        }`}
        id={pile === 'top' ? 'hand-top' : 'hand-bottom'}
        onClick={() => {
          if (!disabled) onSelectPile(pile);
        }}
      >
        <View className={styles.handLabelRow}>
          <Text className={styles.handLabel}>{label}</Text>
          <Text className={styles.handHint}>{card.totalDots} 点</Text>
        </View>
        <View className={styles.cardBody}>
          <CardFaceView
            card={card}
            face={0}
            widthPx={CARD_W}
            heightPx={CARD_W * 1.4}
            ownerColor={color}
            highlight={selected}
          />
          {count !== undefined && (
            <View className={`${styles.legalBadge} ${noMove ? styles.legalBadgeNone : ''}`}>
              <Text className={styles.legalText}>{noMove ? '无解' : `可放 ${count}`}</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <View className={styles.tray}>
      <View className={styles.trayHead}>
        <View className={styles.playerTag}>
          <View className={styles.playerDot} style={{ backgroundColor: color.hex }} />
          <Text className={styles.playerName}>{player.name}</Text>
          <Text className={styles.turnTag}>你的手牌</Text>
        </View>
        <View className={styles.remainWrap}>
          <Text className={styles.remain}>剩余 {player.deck.length} 张</Text>
          <View className={styles.remainBar}>
            <View
              className={styles.remainFill}
              style={{ width: `${remainRatio * 100}%`, backgroundColor: color.hex }}
            />
          </View>
        </View>
      </View>
      <View className={styles.cardsRow}>
        {renderCard('top', top, '顶牌')}
        {!sameCard && renderCard('bottom', bottom, '底牌')}
        {sameCard && (
          <View className={styles.singleHint}>
            <Text className={styles.singleHintText}>最后一张</Text>
          </View>
        )}
        <View className={styles.ruleHint}>
          <Text className={styles.ruleHintTitle}>出牌规则</Text>
          <Text className={styles.ruleHintBody}>顶牌 / 底牌二选一</Text>
          <Text className={styles.ruleHintBody}>同形状才能覆盖</Text>
        </View>
      </View>
    </View>
  );
}
