import { View, Text } from '@tarojs/components';
import Taro, { useDidShow, useUnload } from '@tarojs/taro';
import { useEffect, useMemo, useState } from 'react';
import BoardView from '../../components/BoardView';
import GuideCoach from '../../components/GuideCoach';
import HandTray from '../../components/HandTray';
import MockAdOverlay from '../../components/MockAdOverlay';
import PlayerBar from '../../components/PlayerBar';
import ResultOverlay from '../../components/ResultOverlay';
import RulesModal from '../../components/RulesModal';
import { REVIVE_MAX_PER_MATCH } from '../../config/gameConfig';
import { computeScores } from '../../engine/rules';
import { getPileCard } from '../../engine/cards';
import { useGameStore } from '../../store/gameStore';
import styles from './index.module.scss';

export default function Game() {
  const [sys] = useState(() => Taro.getSystemInfoSync());
  const match = useGameStore((s) => s.match);
  const showResult = useGameStore((s) => s.showResult);
  const result = useGameStore((s) => s.result);
  const rewardDoubled = useGameStore((s) => s.rewardDoubled);
  const lastReward = useGameStore((s) => s.lastReward);
  const aiThinking = useGameStore((s) => s.aiThinking);
  const adBusy = useGameStore((s) => s.adBusy);
  const message = useGameStore((s) => s.message);
  const selectedPile = useGameStore((s) => s.selectedPile);
  const candidates = useGameStore((s) => s.candidates);
  const selectedTarget = useGameStore((s) => s.selectedTarget);
  const hintTarget = useGameStore((s) => s.hintTarget);
  const previewOptions = useGameStore((s) => s.previewOptions);
  const previewIndex = useGameStore((s) => s.previewIndex);
  const selectedPlacement = useGameStore((s) => s.selectedPlacement);
  const noLegalMoves = useGameStore((s) => s.noLegalMoves);
  const rulesOpen = useGameStore((s) => s.rulesOpen);
  const profile = useGameStore((s) => s.profile);
  const pileLegalCounts = useGameStore((s) => s.pileLegalCounts);
  const combo = useGameStore((s) => s.combo);
  const bestCombo = useGameStore((s) => s.bestCombo);
  const coverFx = useGameStore((s) => s.coverFx);
  const reviveCount = useGameStore((s) => s.reviveCount);
  const history = useGameStore((s) => s.history);
  const hintFreeUsed = useGameStore((s) => s.hintFreeUsed);
  const guideVisible = useGameStore((s) => s.guideVisible);

  const selectPile = useGameStore((s) => s.selectPile);
  const selectTarget = useGameStore((s) => s.selectTarget);
  const cycleRotation = useGameStore((s) => s.cycleRotation);
  const flipPreview = useGameStore((s) => s.flipPreview);
  const confirmPlacement = useGameStore((s) => s.confirmPlacement);
  const freePlace = useGameStore((s) => s.freePlace);
  const requestHint = useGameStore((s) => s.requestHint);
  const doubleReward = useGameStore((s) => s.doubleReward);
  const reviveWithAd = useGameStore((s) => s.reviveWithAd);
  const clearCoverFx = useGameStore((s) => s.clearCoverFx);
  const nextMatch = useGameStore((s) => s.nextMatch);
  const goHome = useGameStore((s) => s.goHome);
  const toggleRules = useGameStore((s) => s.toggleRules);
  const scheduleAiIfNeeded = useGameStore((s) => s.scheduleAiIfNeeded);
  const skipGuide = useGameStore((s) => s.skipGuide);
  const restartGuide = useGameStore((s) => s.restartGuide);
  const startMatch = useGameStore((s) => s.startMatch);
  const playerCount = useGameStore((s) => s.playerCount);

  useDidShow(() => {
    scheduleAiIfNeeded();
  });

  useUnload(() => {
    goHome();
  });

  useEffect(() => {
    if (!coverFx) return undefined;
    const timer = setTimeout(() => clearCoverFx(), 1250);
    return () => clearTimeout(timer);
  }, [coverFx, clearCoverFx]);

  const boardWidth = Math.max(300, sys.windowWidth - 20);
  // 新手引导条会占一行高度，此时压缩棋盘，保证底部「确认放置」完整可见
  const boardHeight = Math.max(220, Math.min(500, sys.windowHeight - (guideVisible ? 504 : 470)));

  const visibleScores = useMemo(() => {
    if (!match) return [];
    return computeScores(match).map((s) => s.dots);
  }, [match]);

  if (!match) {
    return (
      <View className={styles.emptyPage}>
        <Text className={styles.emptyText}>对局不存在</Text>
        <View className={styles.primaryBtn} onClick={() => Taro.reLaunch({ url: '/pages/index/index' })}>
          <Text className={styles.primaryText}>返回首页</Text>
        </View>
      </View>
    );
  }

  const human = match.players[0];
  const current = match.players[match.turn];
  const isHumanTurn = !!current && current.isHuman && !match.ended && !aiThinking;
  const previewOption = previewOptions[previewIndex];
  const previewPlacement = previewOption ? previewOption.placement : null;
  const previewLegal = !!previewOption && previewOption.legal;
  const previewCard = selectedPile ? getPileCard(human, selectedPile) : null;

  const turnText = match.ended
    ? '本局结束'
    : aiThinking || !current?.isHuman
      ? `${current?.name || 'AI'} 思考中…`
      : '你的回合';

  const guideStep = noLegalMoves
    ? 4
    : selectedPile
      ? selectedTarget
        ? selectedPlacement
          ? 3
          : 2
        : 1
      : 0;

  const canRevive =
    showResult &&
    !!result &&
    !result.winnerIndexes.includes(0) &&
    history.length > 0 &&
    reviveCount < REVIVE_MAX_PER_MATCH;

  const goBack = () => {
    Taro.navigateBack().catch(() => {
      Taro.reLaunch({ url: '/pages/index/index' });
    });
  };

  const handleHome = () => {
    goHome();
    Taro.navigateBack().catch(() => {
      Taro.reLaunch({ url: '/pages/index/index' });
    });
  };

  const hintLabel = adBusy ? '广告…' : hintFreeUsed ? '提示 · 广告' : '提示 · 免费';

  return (
    <View className={styles.page} id="game-screen">
      <View className={styles.topBar}>
        <View className={styles.iconBtn} id="btn-back" onClick={goBack}>
          <Text className={styles.iconText}>←</Text>
        </View>
        <View className={styles.topCenter}>
          <Text className={styles.topTitle}>小叠一把</Text>
          <Text className={styles.topSub}>第 {match.turnCount} 手 · 共 {match.players.length * 18} 张</Text>
        </View>
        <View className={styles.iconBtn} id="btn-rules-game" onClick={() => toggleRules(true)}>
          <Text className={styles.iconText}>?</Text>
        </View>
      </View>

      <View className={styles.statusRow}>
        <View className={`${styles.turnPill} ${isHumanTurn ? styles.turnMine : ''}`}>
          <Text className={styles.turnText}>{turnText}</Text>
        </View>
        {combo >= 2 && (
          <View className={styles.comboChip} id="combo-chip">
            <Text className={styles.comboText}>叠击 ×{combo}</Text>
          </View>
        )}
        <Text className={styles.messageText} numberOfLines={1}>
          {message}
        </Text>
      </View>

      <GuideCoach visible={guideVisible && !match.ended} step={guideStep} onSkip={skipGuide} />

      <PlayerBar match={match} visibleScores={visibleScores} />

      <View className={styles.boardWrap}>
        <BoardView
          match={match}
          width={boardWidth}
          height={boardHeight}
          candidates={candidates}
          selectedTarget={selectedTarget}
          hintTarget={hintTarget}
          previewPlacement={previewPlacement}
          previewLegal={previewLegal}
          previewCard={previewCard}
          onSelectTarget={selectTarget}
        />
        {coverFx && (
          <View key={coverFx.id} className={styles.coverFx}>
            <Text className={styles.coverFxMain}>压制 +{coverFx.dots}</Text>
            {coverFx.combo >= 2 && <Text className={styles.coverFxSub}>叠击 ×{coverFx.combo}</Text>}
          </View>
        )}
        {combo >= 2 && (
          <View className={styles.comboBanner}>
            <Text className={styles.comboBannerText}>叠击中 ×{combo}</Text>
          </View>
        )}
      </View>

      <View className={styles.actionRow}>
        <View
          className={`${styles.actionBtn} ${previewOptions.length === 0 ? styles.actionDisabled : ''}`}
          id="btn-rotate"
          onClick={() => {
            if (previewOptions.length > 0) cycleRotation();
          }}
        >
          <Text className={styles.actionIcon}>↻</Text>
          <Text className={styles.actionText}>旋转</Text>
        </View>
        <View
          className={`${styles.actionBtn} ${previewOptions.length === 0 ? styles.actionDisabled : ''}`}
          id="btn-flip"
          onClick={() => {
            if (previewOptions.length > 0) flipPreview();
          }}
        >
          <Text className={styles.actionIcon}>⇋</Text>
          <Text className={styles.actionText}>翻面</Text>
        </View>
        <View
          className={`${styles.actionBtn} ${styles.hintBtn} ${!isHumanTurn || adBusy ? styles.actionDisabled : ''}`}
          id="btn-hint"
          onClick={() => {
            if (isHumanTurn && !adBusy) requestHint();
          }}
        >
          <Text className={styles.actionIcon}>✦</Text>
          <Text className={styles.actionText}>{hintLabel}</Text>
        </View>
        <View className={styles.actionBtnGhost} id="btn-rules-action" onClick={() => toggleRules(true)}>
          <Text className={styles.actionGhostText}>规则</Text>
        </View>
      </View>

      <HandTray
        player={human}
        selectedPile={selectedPile}
        disabled={!isHumanTurn || showResult}
        legalCounts={isHumanTurn ? pileLegalCounts : undefined}
        onSelectPile={selectPile}
      />

      {noLegalMoves && (
        <View className={styles.freeBtn} id="btn-free" onClick={freePlace}>
          <Text className={styles.freeText}>无处可放 · 单独放置</Text>
        </View>
      )}

      {previewOptions.length > 0 && !noLegalMoves && (
        <View
          className={`${styles.confirmBtn} ${selectedPlacement ? '' : styles.confirmDisabled}`}
          id="btn-confirm"
          onClick={() => {
            if (selectedPlacement) confirmPlacement();
          }}
        >
          <Text className={styles.confirmText}>{selectedPlacement ? '确认放置' : '该朝向不合法，请旋转/翻面'}</Text>
        </View>
      )}

      {showResult && result && (
        <ResultOverlay
          result={result}
          reward={lastReward}
          rewardDoubled={rewardDoubled}
          adBusy={adBusy}
          starCoins={profile.starCoins}
          bestScore={profile.bestScore}
          bestCombo={bestCombo}
          canRevive={canRevive}
          reviveUsed={reviveCount >= REVIVE_MAX_PER_MATCH}
          onDouble={doubleReward}
          onRevive={reviveWithAd}
          onNext={nextMatch}
          onHome={handleHome}
        />
      )}

      <RulesModal
        open={rulesOpen}
        onClose={() => toggleRules(false)}
        onStartTutorial={() => {
          restartGuide();
          startMatch(playerCount);
        }}
      />
      <MockAdOverlay />
    </View>
  );
}
