import { View, Text } from '@tarojs/components';
import { PLAYER_COLORS } from '../config/gameConfig';
import type { MatchState } from '../types/game';
import styles from './PlayerBar.module.scss';

export interface PlayerBarProps {
  match: MatchState;
  visibleScores: number[];
}

export default function PlayerBar({ match, visibleScores }: PlayerBarProps) {
  const maxScore = Math.max(0, ...visibleScores);
  return (
    <View className={styles.bar}>
      {match.players.map((p) => {
        const color = PLAYER_COLORS[p.color];
        const active = match.turn === p.index && !match.ended;
        const score = visibleScores[p.index] ?? 0;
        const leading = maxScore > 0 && score === maxScore;
        return (
          <View
            key={p.index}
            className={`${styles.chip} ${active ? styles.chipActive : ''}`}
            style={{ borderColor: active ? color.hex : 'rgba(255,255,255,0.08)' }}
          >
            <View className={styles.accent} style={{ backgroundColor: color.hex }} />
            <View className={styles.topRow}>
              <View className={styles.dot} style={{ backgroundColor: color.hex }} />
              <Text className={styles.name} style={{ color: active ? color.light : '#dfe6f5' }}>
                {p.name}
              </Text>
              {p.isHuman && <Text className={styles.you}>你</Text>}
              {leading && <Text className={styles.crown}>♛</Text>}
            </View>
            <View className={styles.bottomRow}>
              <Text className={styles.meta}>牌 {p.deck.length}</Text>
              <Text className={styles.score} style={{ color: color.hex }}>
                {score}
                <Text className={styles.scoreUnit}> 露</Text>
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
