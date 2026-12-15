import { View, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { useState } from 'react';
import { AD_CONFIG } from '../../ads/adConfig';
import { CardFaceView } from '../../components/CardView';
import MockAdOverlay from '../../components/MockAdOverlay';
import RulesModal from '../../components/RulesModal';
import { PLAYER_COLORS } from '../../config/gameConfig';
import { makeSocket } from '../../engine/geometry';
import { useGameStore } from '../../store/gameStore';
import type { CardDef } from '../../types/game';
import styles from './index.module.scss';

function demoCard(owner: number, dots: number[]): CardDef {
  const kinds = ['triangle', 'square', 'rect', 'square'] as const;
  const sockets = kinds.map((kind, i) =>
    makeSocket(i, kind, dots[i] ?? 0, i % 2 === 0 ? 'solid' : 'hollow'),
  );
  return {
    id: `demo-${owner}`,
    owner,
    sockets,
    backSockets: sockets.map((s) => ({ ...s, x: -s.x })),
    totalDots: dots.reduce((a, b) => a + b, 0),
  };
}

const DEMOS = [
  { card: demoCard(0, [2, 1, 3, 1]), color: PLAYER_COLORS.blue, x: 26, y: 34, rot: -12, z: 1 },
  { card: demoCard(1, [1, 3, 1, 2]), color: PLAYER_COLORS.red, x: 92, y: 8, rot: 9, z: 2 },
  { card: demoCard(2, [3, 1, 2, 1]), color: PLAYER_COLORS.green, x: 158, y: 40, rot: -5, z: 3 },
];

export default function Index() {
  const playerCount = useGameStore((s) => s.playerCount);
  const setPlayerCount = useGameStore((s) => s.setPlayerCount);
  const startMatch = useGameStore((s) => s.startMatch);
  const restartGuide = useGameStore((s) => s.restartGuide);
  const profile = useGameStore((s) => s.profile);
  const rulesOpen = useGameStore((s) => s.rulesOpen);
  const toggleRules = useGameStore((s) => s.toggleRules);
  const [starting, setStarting] = useState(false);

  const handleStart = () => {
    if (starting) return;
    setStarting(true);
    startMatch(playerCount);
    Taro.navigateTo({ url: '/pages/game/index' }).finally(() => setStarting(false));
  };

  const handleTutorial = () => {
    if (starting) return;
    setStarting(true);
    restartGuide();
    startMatch(playerCount);
    Taro.navigateTo({ url: '/pages/game/index' }).finally(() => setStarting(false));
  };

  return (
    <View className={styles.page}>
      <View className={styles.hero}>
        <View className={styles.heroGlow} />
        {DEMOS.map((d) => (
          <View
            key={d.card.id}
            className={styles.heroCard}
            style={{ left: `${d.x}px`, top: `${d.y}px`, transform: `rotate(${d.rot}deg)`, zIndex: d.z }}
          >
            <CardFaceView
              card={d.card}
              face={0}
              widthPx={92}
              heightPx={129}
              ownerColor={d.color}
            />
          </View>
        ))}
        <View className={styles.heroBadge}>
          <Text className={styles.heroBadgeText}>叠放覆盖 · 2–4 人</Text>
        </View>
      </View>

      <View className={styles.titleBlock}>
        <Text className={styles.title}>小叠一把</Text>
        <Text className={styles.subtitle}>叠住对手，露出自己</Text>
        <Text className={styles.desc}>旋转 · 翻面 · 同形覆盖，18 张牌打完见分晓</Text>
      </View>

      <View className={styles.panel}>
        <View className={styles.panelHead}>
          <Text className={styles.panelTitle}>对局人数</Text>
          <Text className={styles.panelTip}>推荐 3 人局</Text>
        </View>
        <View className={styles.playerRow}>
          {[2, 3, 4].map((n) => (
            <View
              key={n}
              id={`players-${n}`}
              className={`${styles.playerBtn} ${playerCount === n ? styles.playerBtnActive : ''}`}
              onClick={() => setPlayerCount(n)}
            >
              <Text className={styles.playerBtnText}>{n} 人局</Text>
              <Text className={styles.playerBtnSub}>{n === 2 ? '快节奏' : n === 3 ? '推荐' : '更拥挤'}</Text>
            </View>
          ))}
        </View>

        <View className={styles.startBtn} id="btn-start" onClick={handleStart}>
          <Text className={styles.startText}>{starting ? '准备中…' : '开始对局'}</Text>
        </View>
        <View className={styles.startHint}>
          <Text className={styles.startHintText}>第一次玩？进入后会有分步引导</Text>
        </View>

        <View className={styles.secondaryRow}>
          <View className={styles.secondaryBtn} id="btn-rules" onClick={() => toggleRules(true)}>
            <Text className={styles.secondaryText}>玩法说明</Text>
          </View>
          <View
            className={styles.secondaryBtn}
            onClick={() => Taro.showToast({ title: '免费游戏 · 含激励视频', icon: 'none' })}
          >
            <Text className={styles.secondaryText}>关于广告</Text>
          </View>
        </View>

        <View className={styles.stats}>
          <View className={styles.statItem}>
            <Text className={styles.statValue}>{profile.starCoins}</Text>
            <Text className={styles.statLabel}>星币</Text>
          </View>
          <View className={styles.statDivider} />
          <View className={styles.statItem}>
            <Text className={styles.statValue}>{profile.bestScore}</Text>
            <Text className={styles.statLabel}>最佳露点</Text>
          </View>
          <View className={styles.statDivider} />
          <View className={styles.statItem}>
            <Text className={styles.statValue}>{profile.bestCombo}</Text>
            <Text className={styles.statLabel}>最高叠击</Text>
          </View>
          <View className={styles.statDivider} />
          <View className={styles.statItem}>
            <Text className={styles.statValue}>{profile.matches}</Text>
            <Text className={styles.statLabel}>已玩局数</Text>
          </View>
        </View>
      </View>

      <Text className={styles.footer}>
        玩法灵感来自叠放覆盖类桌游 · 卡面与规则为独立实现
        {AD_CONFIG.useMock ? ' · 开发环境广告为 Mock' : ''}
      </Text>

      <RulesModal open={rulesOpen} onClose={() => toggleRules(false)} onStartTutorial={handleTutorial} />
      <MockAdOverlay />
    </View>
  );
}
