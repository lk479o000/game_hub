import { View, Text } from '@tarojs/components';
import { AD_CONFIG } from '../ads/adConfig';
import { PLAYER_COLORS } from '../config/gameConfig';
import type { MatchResult } from '../types/game';
import styles from './ResultOverlay.module.scss';

export interface ResultOverlayProps {
  result: MatchResult;
  reward: number;
  rewardDoubled: boolean;
  adBusy: boolean;
  starCoins: number;
  bestScore: number;
  bestCombo: number;
  canRevive: boolean;
  reviveUsed: boolean;
  onDouble: () => void;
  onRevive: () => void;
  onNext: () => void;
  onHome: () => void;
}

const MEDALS = ['冠', '亚', '季'];

export default function ResultOverlay({
  result,
  reward,
  rewardDoubled,
  adBusy,
  starCoins,
  bestScore,
  bestCombo,
  canRevive,
  reviveUsed,
  onDouble,
  onRevive,
  onNext,
  onHome,
}: ResultOverlayProps) {
  const humanWon = result.winnerIndexes.includes(0);
  const title = result.isDraw ? '平局' : humanWon ? '胜利！' : '惜败';
  const maxScore = Math.max(1, ...result.scores.map((s) => s.dots));
  const showRevive = !humanWon && (canRevive || reviveUsed);
  const totalReward = reward * (rewardDoubled ? 2 : 1);

  return (
    <View className={styles.mask}>
      <View className={styles.panel} id="result-panel">
        <View className={`${styles.emblem} ${humanWon ? styles.emblemWin : ''}`}>
          <Text className={styles.emblemText}>{humanWon ? '♛' : '叠'}</Text>
        </View>
        <Text className={styles.title}>{title}</Text>
        <Text className={styles.subtitle}>
          你露出 {result.humanScore} 个圆点 · 第 {result.humanRank} 名
        </Text>

        <View className={styles.highlights}>
          <View className={styles.highlightItem}>
            <Text className={styles.highlightValue}>{result.humanScore}</Text>
            <Text className={styles.highlightLabel}>本局露点</Text>
          </View>
          <View className={styles.highlightDivider} />
          <View className={styles.highlightItem}>
            <Text className={styles.highlightValue}>{bestCombo}</Text>
            <Text className={styles.highlightLabel}>最高叠击</Text>
          </View>
          <View className={styles.highlightDivider} />
          <View className={styles.highlightItem}>
            <Text className={styles.highlightValue}>{bestScore}</Text>
            <Text className={styles.highlightLabel}>历史最佳</Text>
          </View>
        </View>

        <View className={styles.list}>
          {result.ranking.map((s, index) => {
            const color = PLAYER_COLORS[s.color];
            const widthPercent = Math.max(6, (s.dots / maxScore) * 100);
            return (
              <View key={s.playerIndex} className={styles.row}>
                <View className={`${styles.medal} ${styles[`medal${index + 1}`] || ''}`}>
                  <Text className={styles.medalText}>{MEDALS[index] || index + 1}</Text>
                </View>
                <View className={styles.dot} style={{ backgroundColor: color.hex }} />
                <Text className={styles.name} style={{ color: s.isHuman ? color.light : '#dfe6f5' }}>
                  {s.name}
                  {s.isHuman && s.name !== '你' ? '（你）' : ''}
                </Text>
                <View className={styles.barWrap}>
                  <View className={styles.bar} style={{ width: `${widthPercent}%`, backgroundColor: color.hex }} />
                </View>
                <Text className={styles.dots} style={{ color: color.hex }}>
                  {s.dots}
                </Text>
              </View>
            );
          })}
        </View>

        <View className={styles.rewardBox}>
          <View className={styles.rewardRow}>
            <Text className={styles.rewardLabel}>本局星币</Text>
            <Text className={styles.rewardValue}>+{totalReward}</Text>
          </View>
          <View className={styles.rewardRow}>
            <Text className={styles.rewardLabel}>叠击加成</Text>
            <Text className={styles.rewardMeta}>最高连击 ×{bestCombo}</Text>
          </View>
          <View className={styles.rewardRow}>
            <Text className={styles.rewardLabel}>星币余额</Text>
            <Text className={styles.rewardMeta}>{starCoins}</Text>
          </View>
          {rewardDoubled && (
            <View className={styles.doubledTag}>
              <Text className={styles.doubledText}>已翻倍</Text>
            </View>
          )}
        </View>

        {showRevive && (
          <View
            className={`${styles.reviveBtn} ${reviveUsed || adBusy ? styles.adBtnDisabled : ''}`}
            id="btn-revive"
            onClick={() => {
              if (!reviveUsed && !adBusy && canRevive) onRevive();
            }}
          >
            <View className={styles.adTag}>
              <Text className={styles.adTagText}>广告</Text>
            </View>
            <View className={styles.reviveTextWrap}>
              <Text className={styles.reviveTitle}>
                {reviveUsed ? '本局已使用回溯' : adBusy ? '广告加载中…' : '看广告 · 回溯一手'}
              </Text>
              <Text className={styles.reviveSub}>回到你上一手之前，重新出牌</Text>
            </View>
          </View>
        )}

        <View
          className={`${styles.adBtn} ${rewardDoubled || adBusy ? styles.adBtnDisabled : ''}`}
          id="btn-double"
          onClick={() => {
            if (!rewardDoubled && !adBusy) onDouble();
          }}
        >
          <View className={styles.adTag}>
            <Text className={styles.adTagText}>广告</Text>
          </View>
          <Text className={styles.adBtnText}>
            {rewardDoubled ? '已翻倍' : adBusy ? '广告加载中…' : `看广告 · 星币翻倍 +${reward}`}
          </Text>
        </View>
        {AD_CONFIG.useMock && <Text className={styles.mockNote}>开发环境：以上为模拟激励视频流程，不产生真实收益</Text>}

        <View className={styles.actions}>
          <View className={styles.primaryBtn} id="btn-again" onClick={onNext}>
            <Text className={styles.primaryText}>再来一局</Text>
          </View>
          <View className={styles.ghostBtn} id="btn-home" onClick={onHome}>
            <Text className={styles.ghostText}>返回首页</Text>
          </View>
        </View>
      </View>
    </View>
  );
}
