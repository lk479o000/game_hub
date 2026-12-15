import { create } from 'zustand';
import Taro from '@tarojs/taro';
import { AdService } from '../ads/AdService';
import { AD_CONFIG } from '../ads/adConfig';
import { chooseAiMove, chooseHintMove } from '../engine/ai';
import { getPileCard, pileOptions } from '../engine/cards';
import {
  applyFreePlacement,
  applyPlacement,
  buildOrientationOptions,
  cloneMatch,
  computeResult,
  computeScores,
  countCoveredDots,
  createMatch,
  listCandidateTargets,
  listLegalPlacements,
  type CandidateTarget,
  type OrientationOption,
} from '../engine/rules';
import { calcStarReward, DEFAULT_PLAYER_COUNT, REVIVE_MAX_PER_MATCH } from '../config/gameConfig';
import type { MatchResult, MatchState, Placement, PileSide } from '../types/game';
import { loadProfile, saveProfile, type Profile } from '../utils/storage';

export type Screen = 'home' | 'playing';

type AiTimer = ReturnType<typeof setTimeout> | null;

let aiTimer: AiTimer = null;

function clearAiTimer() {
  if (aiTimer) {
    clearTimeout(aiTimer);
    aiTimer = null;
  }
}

interface SelectedTarget {
  uid: string;
  socket: number;
}

export interface CoverFx {
  id: number;
  dots: number;
  combo: number;
  owners: number[];
}

export interface PileLegalCounts {
  top: number;
  bottom: number;
}

export interface GameStore {
  screen: Screen;
  playerCount: number;
  match: MatchState | null;

  selectedPile: PileSide | null;
  selectedCardId: string | null;
  placements: Placement[];
  candidates: CandidateTarget[];
  selectedTarget: SelectedTarget | null;
  previewOptions: OrientationOption[];
  previewIndex: number;
  selectedPlacement: Placement | null;
  noLegalMoves: boolean;
  hintTarget: SelectedTarget | null;
  hintFreeUsed: boolean;

  /** 顶/底牌当前合法落点数量，用于手牌提示 */
  pileLegalCounts: PileLegalCounts;
  /** 回合前快照，用于广告回溯 */
  history: MatchState[];
  combo: number;
  bestCombo: number;
  coverFx: CoverFx | null;
  reviveCount: number;
  settlePrevProfile: Profile | null;

  guideVisible: boolean;

  message: string;
  aiThinking: boolean;
  adBusy: boolean;

  result: MatchResult | null;
  showResult: boolean;
  rewardDoubled: boolean;
  lastReward: number;
  rulesOpen: boolean;

  profile: Profile;

  setPlayerCount: (count: number) => void;
  setMessage: (message: string) => void;
  toggleRules: (open?: boolean) => void;
  goHome: () => void;
  startMatch: (count?: number) => void;
  scheduleAiIfNeeded: () => void;
  runAiTurn: () => void;

  selectPile: (pile: PileSide) => void;
  selectTarget: (uid: string, socket: number) => void;
  cycleRotation: () => void;
  flipPreview: () => void;
  confirmPlacement: () => void;
  freePlace: () => void;
  clearCoverFx: () => void;
  requestHint: () => Promise<void>;
  doubleReward: () => Promise<void>;
  reviveWithAd: () => Promise<void>;

  skipGuide: () => void;
  completeGuide: () => void;
  restartGuide: () => void;

  finishCurrentMatch: () => void;
  nextMatch: () => void;

  debugStartMatch: (count: number, seed: number) => void;
  debugAutoPlayAll: () => void;
  debugPlayBestHuman: () => void;
  debugShowFreePlacement: () => void;
  debugStateSummary: () => Record<string, unknown>;
}

function clearSelectionState() {
  return {
    selectedPile: null as PileSide | null,
    selectedCardId: null as string | null,
    placements: [] as Placement[],
    candidates: [] as CandidateTarget[],
    selectedTarget: null as SelectedTarget | null,
    previewOptions: [] as OrientationOption[],
    previewIndex: 0,
    selectedPlacement: null as Placement | null,
    noLegalMoves: false,
    hintTarget: null as SelectedTarget | null,
  };
}

/** 只在轮到人类时计算顶/底牌合法落点数（每回合一次，避免每帧枚举） */
function computePileLegalCounts(match: MatchState | null): PileLegalCounts {
  const empty = { top: 0, bottom: 0 };
  if (!match || match.ended) return empty;
  const player = match.players[match.turn];
  if (!player || !player.isHuman) return empty;
  const result = { ...empty };
  pileOptions(player).forEach((pile) => {
    const card = getPileCard(player, pile);
    if (card) result[pile] = listLegalPlacements(match, card, pile).length;
  });
  return result;
}

const initialProfile = loadProfile();

export const useGameStore = create<GameStore>((set, get) => ({
  screen: 'home',
  playerCount: DEFAULT_PLAYER_COUNT,
  match: null,

  ...clearSelectionState(),
  hintFreeUsed: false,

  pileLegalCounts: { top: 0, bottom: 0 },
  history: [],
  combo: 0,
  bestCombo: 0,
  coverFx: null,
  reviveCount: 0,
  settlePrevProfile: null,
  guideVisible: !initialProfile.onboardingDone,

  message: '',
  aiThinking: false,
  adBusy: false,

  result: null,
  showResult: false,
  rewardDoubled: false,
  lastReward: 0,
  rulesOpen: false,

  profile: initialProfile,

  setPlayerCount: (count) => set({ playerCount: count }),

  setMessage: (message) => set({ message }),

  toggleRules: (open) => set({ rulesOpen: open ?? !get().rulesOpen }),

  goHome: () => {
    clearAiTimer();
    set({
      screen: 'home',
      match: null,
      result: null,
      showResult: false,
      aiThinking: false,
      adBusy: false,
      message: '',
      history: [],
      combo: 0,
      bestCombo: 0,
      coverFx: null,
      reviveCount: 0,
      settlePrevProfile: null,
      pileLegalCounts: { top: 0, bottom: 0 },
      ...clearSelectionState(),
    });
  },

  startMatch: (count) => {
    clearAiTimer();
    const playerCount = count ?? get().playerCount;
    const match = createMatch(playerCount, Date.now() >>> 0);
    const first = match.players[match.turn];
    set({
      screen: 'playing',
      playerCount,
      match,
      result: null,
      showResult: false,
      rewardDoubled: false,
      lastReward: 0,
      aiThinking: false,
      adBusy: false,
      hintFreeUsed: false,
      combo: 0,
      bestCombo: 0,
      coverFx: null,
      history: [],
      reviveCount: 0,
      settlePrevProfile: null,
      pileLegalCounts: computePileLegalCounts(match),
      guideVisible: !get().profile.onboardingDone,
      message: `${first.name} 先手（外侧最小点数 ${Math.min(
        first.deck[0]?.totalDots ?? 0,
        first.deck[first.deck.length - 1]?.totalDots ?? 0,
      )}）`,
      ...clearSelectionState(),
    });
    get().scheduleAiIfNeeded();
  },

  scheduleAiIfNeeded: () => {
    const { match, screen } = get();
    if (!match || match.ended || screen !== 'playing') return;
    const player = match.players[match.turn];
    if (!player || player.isHuman) return;
    if (aiTimer) return;
    set({ aiThinking: true });
    const delay = 550 + Math.random() * 350;
    aiTimer = setTimeout(() => {
      aiTimer = null;
      get().runAiTurn();
    }, delay);
  },

  runAiTurn: () => {
    const { match, screen } = get();
    if (!match || match.ended || screen !== 'playing') {
      set({ aiThinking: false });
      return;
    }
    const player = match.players[match.turn];
    if (!player || player.isHuman) {
      set({ aiThinking: false });
      return;
    }
    const move = chooseAiMove(match, match.turn);
    let ok = false;
    if (move) ok = applyPlacement(match, move);
    if (!ok) {
      const piles = pileOptions(player);
      if (piles.length > 0) ok = applyFreePlacement(match, piles[0]);
    }
    set({
      match: { ...match },
      aiThinking: false,
      pileLegalCounts: computePileLegalCounts(match),
      message: ok ? `${player.name} 已出牌` : 'AI 无法出牌',
    });
    if (!ok) return;
    if (match.ended) {
      get().finishCurrentMatch();
      return;
    }
    get().scheduleAiIfNeeded();
  },

  selectPile: (pile) => {
    const { match, aiThinking, screen } = get();
    if (!match || match.ended || aiThinking || screen !== 'playing') return;
    const player = match.players[match.turn];
    if (!player || !player.isHuman) return;
    const card = getPileCard(player, pile);
    if (!card) return;
    const placements = listLegalPlacements(match, card, pile);
    if (placements.length === 0) {
      const others = pileOptions(player).filter((p) => p !== pile);
      const otherHasMove = others.some((p) => {
        const c = getPileCard(player, p);
        return c ? listLegalPlacements(match, c, p).length > 0 : false;
      });
      if (otherHasMove) {
        set({
          selectedPile: null,
          selectedCardId: null,
          placements: [],
          candidates: [],
          selectedTarget: null,
          previewOptions: [],
          selectedPlacement: null,
          noLegalMoves: false,
          message: '这张牌无处可放，换另一张试试',
        });
      } else {
        set({
          selectedPile: pile,
          selectedCardId: card.id,
          placements: [],
          candidates: [],
          selectedTarget: null,
          previewOptions: [],
          selectedPlacement: null,
          noLegalMoves: true,
          message: '两张外侧牌都无处可放，可以单独放置',
        });
      }
      return;
    }
    set({
      selectedPile: pile,
      selectedCardId: card.id,
      placements,
      candidates: listCandidateTargets(match, placements),
      selectedTarget: null,
      previewOptions: [],
      previewIndex: 0,
      selectedPlacement: null,
      noLegalMoves: false,
      hintTarget: null,
      message: `这张牌有 ${placements.length} 个合法落点，点金色形状覆盖`,
    });
  },

  selectTarget: (uid, socket) => {
    const { match, selectedPile, placements } = get();
    if (!match || !selectedPile) return;
    const player = match.players[match.turn];
    if (!player || !player.isHuman) return;
    const card = getPileCard(player, selectedPile);
    if (!card) return;
    const legal = placements.find((p) => p.targetUid === uid && p.targetSocket === socket);
    if (!legal) {
      set({ message: '这个位置当前不可放置' });
      return;
    }
    const options = buildOrientationOptions(match, card, selectedPile, uid, socket, legal.sourceSocket);
    let index = options.findIndex(
      (o) => o.legal && o.placement.face === legal.face && o.placement.rotation === legal.rotation,
    );
    if (index < 0) index = options.findIndex((o) => o.legal);
    if (index < 0) index = 0;
    set({
      selectedTarget: { uid, socket },
      previewOptions: options,
      previewIndex: index,
      selectedPlacement: options[index]?.legal ? options[index].placement : null,
      hintTarget: null,
      message: options[index]?.legal ? '已自动选好合法朝向，确认即可' : '该朝向不合法，换一个朝向',
    });
  },

  cycleRotation: () => {
    const { previewOptions, previewIndex } = get();
    if (previewOptions.length === 0) return;
    const current = previewOptions[previewIndex];
    if (!current) return;
    const order = [0, 90, 180, 270];
    const currentRotIdx = order.indexOf(current.placement.rotation);
    const targetRotation = order[(currentRotIdx + 1) % 4];
    let index = previewOptions.findIndex(
      (o) => o.placement.face === current.placement.face && o.placement.rotation === targetRotation,
    );
    if (index < 0) index = previewIndex;
    const option = previewOptions[index];
    set({
      previewIndex: index,
      selectedPlacement: option && option.legal ? option.placement : null,
      message: option && option.legal ? '旋转后可以放置' : '旋转后不合法',
    });
  },

  flipPreview: () => {
    const { previewOptions, previewIndex } = get();
    if (previewOptions.length === 0) return;
    const current = previewOptions[previewIndex];
    const targetFace = current.placement.face === 0 ? 1 : 0;
    const index = previewOptions.findIndex(
      (o) => o.placement.face === targetFace && o.placement.rotation === current.placement.rotation,
    );
    if (index < 0) return;
    const option = previewOptions[index];
    set({
      previewIndex: index,
      selectedPlacement: option.legal ? option.placement : null,
      message: option.legal ? '翻面后可以放置' : '翻面后不合法',
    });
  },

  confirmPlacement: () => {
    const { match, selectedPlacement, combo, bestCombo } = get();
    if (!match || match.ended || !selectedPlacement) {
      set({ message: '请先选择一个合法朝向' });
      return;
    }
    const player = match.players[match.turn];
    if (!player) return;
    const card = getPileCard(player, selectedPlacement.pile);
    if (!card) return;
    // 先算压制点数，再落子（落子后桌面已变化）
    const cover = countCoveredDots(match, card, selectedPlacement, match.turn);
    const snapshot = cloneMatch(match);
    const ok = applyPlacement(match, selectedPlacement);
    if (!ok) {
      set({ message: '该位置不合法，请调整朝向或换一个落点' });
      return;
    }
    const nextCombo = cover.dots > 0 ? combo + 1 : 0;
    set({
      match: { ...match },
      history: [...get().history, snapshot].slice(-12),
      combo: nextCombo,
      bestCombo: Math.max(bestCombo, nextCombo),
      coverFx:
        cover.dots > 0
          ? { id: Date.now(), dots: cover.dots, combo: nextCombo, owners: cover.owners }
          : null,
      pileLegalCounts: computePileLegalCounts(match),
      ...clearSelectionState(),
      message: cover.dots > 0 ? `压制 ${cover.dots} 点！` : `${player.name} 已放置`,
    });
    if (get().guideVisible) get().completeGuide();
    if (match.ended) {
      get().finishCurrentMatch();
      return;
    }
    get().scheduleAiIfNeeded();
  },

  freePlace: () => {
    const { match, selectedPile, noLegalMoves } = get();
    if (!match || match.ended) return;
    if (!noLegalMoves) {
      set({ message: '当前还有合法位置，不能单独放置' });
      return;
    }
    const player = match.players[match.turn];
    const pile = selectedPile ?? pileOptions(player)[0];
    if (!pile) return;
    const snapshot = cloneMatch(match);
    const ok = applyFreePlacement(match, pile);
    if (!ok) {
      set({ message: '单独放置失败，请重试' });
      return;
    }
    set({
      match: { ...match },
      history: [...get().history, snapshot].slice(-12),
      combo: 0,
      coverFx: null,
      pileLegalCounts: computePileLegalCounts(match),
      ...clearSelectionState(),
      message: '已单独放置在空白处',
    });
    if (get().guideVisible) get().completeGuide();
    if (match.ended) {
      get().finishCurrentMatch();
      return;
    }
    get().scheduleAiIfNeeded();
  },

  clearCoverFx: () => set({ coverFx: null }),

  requestHint: async () => {
    const { match, aiThinking, adBusy, screen } = get();
    if (!match || match.ended || aiThinking || adBusy || screen !== 'playing') return;
    const player = match.players[match.turn];
    if (!player || !player.isHuman) return;
    const best = chooseHintMove(match, 0);
    if (!best) {
      set({ message: '当前没有可落位置，使用单独放置' });
      return;
    }
    const applyHint = () => {
      const current = get().match;
      if (!current) return;
      const p = current.players[current.turn];
      const card = getPileCard(p, best.pile);
      if (!card) return;
      const placements = listLegalPlacements(current, card, best.pile);
      const options = buildOrientationOptions(
        current,
        card,
        best.pile,
        best.targetUid,
        best.targetSocket,
        best.sourceSocket,
      );
      let index = options.findIndex((o) => o.legal);
      if (index < 0) index = 0;
      const option = options[index];
      set({
        selectedPile: best.pile,
        selectedCardId: card.id,
        placements,
        candidates: listCandidateTargets(current, placements),
        selectedTarget: { uid: best.targetUid, socket: best.targetSocket },
        previewOptions: options,
        previewIndex: index,
        selectedPlacement: option && option.legal ? option.placement : null,
        hintTarget: { uid: best.targetUid, socket: best.targetSocket },
        noLegalMoves: false,
        message: option && option.legal ? '已选好推荐落点，确认即可' : '已推荐落点，请调整朝向',
      });
    };

    if (!get().hintFreeUsed) {
      set({ hintFreeUsed: true });
      applyHint();
      return;
    }

    set({ adBusy: true });
    const result = await AdService.showRewarded('hint');
    set({ adBusy: false });
    if (result === 'completed') {
      applyHint();
    } else if (result === 'skipped') {
      set({ message: '完整观看广告才能获得提示' });
    } else {
      set({ message: '广告暂时不可用，请稍后再试' });
    }
  },

  doubleReward: async () => {
    const { showResult, rewardDoubled, adBusy, lastReward } = get();
    if (!showResult || rewardDoubled || adBusy) return;
    set({ adBusy: true });
    const result = await AdService.showRewarded('double');
    if (result !== 'completed') {
      set({ adBusy: false, message: result === 'skipped' ? '完整观看广告才能翻倍' : '广告暂时不可用' });
      return;
    }
    const profile = { ...get().profile };
    profile.starCoins += lastReward;
    set({ profile, rewardDoubled: true, adBusy: false, message: `星币翻倍成功 +${lastReward}` });
    saveProfile(profile);
  },

  reviveWithAd: async () => {
    const {
      showResult,
      result,
      reviveCount,
      adBusy,
      history,
      settlePrevProfile,
      profile,
    } = get();
    if (!showResult || !result || adBusy) return;
    if (result.winnerIndexes.includes(0)) return;
    if (reviveCount >= REVIVE_MAX_PER_MATCH) return;
    const snapshot = history[history.length - 1];
    if (!snapshot) return;

    set({ adBusy: true });
    const adResult = await AdService.showRewarded('revive');
    if (adResult !== 'completed') {
      set({ adBusy: false, message: adResult === 'skipped' ? '完整观看广告才能回溯' : '广告暂时不可用' });
      return;
    }

    const restored = cloneMatch(snapshot);
    // 回滚本局已发放的奖励，避免「结算 → 回溯 → 再结算」刷星币
    const restoredProfile: Profile = settlePrevProfile
      ? { ...settlePrevProfile, lastInterstitialAt: profile.lastInterstitialAt }
      : profile;
    set({
      match: restored,
      history: history.slice(0, -1),
      result: null,
      showResult: false,
      rewardDoubled: false,
      lastReward: 0,
      settlePrevProfile: null,
      reviveCount: reviveCount + 1,
      combo: 0,
      bestCombo: 0,
      coverFx: null,
      aiThinking: false,
      adBusy: false,
      pileLegalCounts: computePileLegalCounts(restored),
      profile: restoredProfile,
      ...clearSelectionState(),
      message: '已回溯到你上一手之前，重新出牌',
    });
    saveProfile(restoredProfile);
    get().scheduleAiIfNeeded();
  },

  skipGuide: () => {
    const profile = { ...get().profile, onboardingDone: true };
    set({ guideVisible: false, profile });
    saveProfile(profile);
  },

  completeGuide: () => {
    const profile = { ...get().profile, onboardingDone: true };
    set({ guideVisible: false, profile });
    saveProfile(profile);
  },

  restartGuide: () => {
    const profile = { ...get().profile, onboardingDone: false };
    set({ guideVisible: true, profile });
    saveProfile(profile);
  },

  finishCurrentMatch: () => {
    const { match, showResult, bestCombo } = get();
    if (!match || !match.ended || showResult) return;
    const result = computeResult(match);
    const reward = calcStarReward(result.humanScore, bestCombo);
    const prevProfile = { ...get().profile };
    const profile = { ...prevProfile };
    profile.starCoins += reward;
    profile.bestScore = Math.max(profile.bestScore, result.humanScore);
    profile.bestCombo = Math.max(profile.bestCombo, bestCombo);
    profile.matches += 1;
    set({
      result,
      showResult: true,
      lastReward: reward,
      rewardDoubled: false,
      settlePrevProfile: prevProfile,
      profile,
      aiThinking: false,
      message: '',
    });
    saveProfile(profile);

    if (
      profile.matches >= AD_CONFIG.interstitialMinMatches &&
      Date.now() - profile.lastInterstitialAt >= AD_CONFIG.interstitialCooldownMs
    ) {
      setTimeout(async () => {
        const shown = await AdService.showInterstitial();
        if (shown) {
          const nextProfile = { ...get().profile, lastInterstitialAt: Date.now() };
          set({ profile: nextProfile });
          saveProfile(nextProfile);
        }
      }, AD_CONFIG.interstitialDelayMs);
    }
  },

  nextMatch: () => {
    get().startMatch(get().playerCount);
  },

  debugStartMatch: (count, seed) => {
    clearAiTimer();
    const match = createMatch(count, seed);
    set({
      screen: 'playing',
      playerCount: count,
      match,
      result: null,
      showResult: false,
      rewardDoubled: false,
      lastReward: 0,
      aiThinking: false,
      adBusy: false,
      hintFreeUsed: false,
      combo: 0,
      bestCombo: 0,
      coverFx: null,
      history: [],
      reviveCount: 0,
      settlePrevProfile: null,
      pileLegalCounts: computePileLegalCounts(match),
      guideVisible: false,
      message: `DEBUG 牌局 seed=${seed}，${match.players[match.turn].name} 先手`,
      ...clearSelectionState(),
    });
  },

  debugAutoPlayAll: () => {
    const { match } = get();
    if (!match) return;
    let guard = 0;
    while (!match.ended && guard < 400) {
      guard += 1;
      const player = match.players[match.turn];
      const move = chooseAiMove(match, match.turn);
      let ok = false;
      if (move) ok = applyPlacement(match, move);
      if (!ok) {
        const piles = pileOptions(player);
        if (piles.length === 0) break;
        ok = applyFreePlacement(match, piles[0]);
      }
      if (!ok) break;
    }
    set({
      match: { ...match },
      aiThinking: false,
      pileLegalCounts: computePileLegalCounts(match),
      ...clearSelectionState(),
    });
    if (match.ended) {
      get().finishCurrentMatch();
    }
  },

  debugPlayBestHuman: () => {
    const { match, showResult } = get();
    if (!match || match.ended || showResult) return;
    const player = match.players[match.turn];
    if (!player || !player.isHuman) return;
    const move = chooseAiMove(match, match.turn);
    let ok = false;
    if (move) ok = applyPlacement(match, move);
    if (!ok) {
      const piles = pileOptions(player);
      if (piles.length > 0) ok = applyFreePlacement(match, piles[0]);
    }
    set({
      match: { ...match },
      pileLegalCounts: computePileLegalCounts(match),
      ...clearSelectionState(),
      message: ok ? 'DEBUG：已自动出手' : 'DEBUG：出牌失败',
    });
    if (match.ended) {
      get().finishCurrentMatch();
      return;
    }
    get().scheduleAiIfNeeded();
  },

  debugShowFreePlacement: () => {
    const { match } = get();
    if (!match) return;
    const player = match.players[match.turn];
    if (!player) return;
    const pile = pileOptions(player)[0];
    set({
      noLegalMoves: true,
      selectedPile: pile,
      selectedCardId: getPileCard(player, pile)?.id ?? null,
      placements: [],
      candidates: [],
      selectedTarget: null,
      previewOptions: [],
      previewIndex: 0,
      selectedPlacement: null,
      message: 'DEBUG：模拟无处可放，可单独放置',
    });
  },

  debugStateSummary: () => {
    const {
      match,
      screen,
      showResult,
      selectedPile,
      selectedCardId,
      candidates,
      selectedTarget,
      previewOptions,
      previewIndex,
      selectedPlacement,
      hintTarget,
      noLegalMoves,
      aiThinking,
      result,
      profile,
      playerCount,
      combo,
      bestCombo,
      history,
      reviveCount,
      pileLegalCounts,
      guideVisible,
    } = get();
    const summary: Record<string, unknown> = {
      screen,
      playerCount,
      showResult,
      aiThinking,
      selectedPile,
      selectedCardId,
      candidateCount: candidates.length,
      selectedTarget,
      hintTarget,
      previewIndex,
      previewOptions: previewOptions.map((o) => ({
        face: o.placement.face,
        rotation: o.placement.rotation,
        legal: o.legal,
      })),
      hasSelectedPlacement: !!selectedPlacement,
      noLegalMoves,
      combo,
      bestCombo,
      historyLen: history.length,
      reviveCount,
      pileLegalCounts,
      guideVisible,
      profile,
      result: result
        ? {
            humanScore: result.humanScore,
            humanRank: result.humanRank,
            isDraw: result.isDraw,
            ranking: result.ranking.map((r) => `${r.name}:${r.dots}`),
          }
        : null,
    };
    if (!match) {
      summary.match = null;
      return summary;
    }
    const last = match.board.length > 1 ? match.board[match.board.length - 1] : null;
    summary.match = {
      ended: match.ended,
      turn: match.turn,
      turnName: match.players[match.turn]?.name,
      turnCount: match.turnCount,
      boardCount: match.board.length,
      remaining: match.players.map((p) => `${p.name}:${p.deck.length}`),
      visible: computeScores(match).map((s) => `${s.name}:${s.dots}`),
      lastPlaced: last
        ? {
            owner: last.owner,
            face: last.face,
            rotation: last.rotation,
            x: Math.round(last.x * 100) / 100,
            y: Math.round(last.y * 100) / 100,
            pile: last.pile,
          }
        : null,
      log: match.log.slice(-5),
    };
    const player = match.players[match.turn];
    if (player && player.isHuman && !match.ended) {
      summary.humanPiles = pileOptions(player).map((pile) => {
        const card = getPileCard(player, pile);
        return {
          pile,
          cardId: card?.id,
          dots: card?.totalDots,
          legalCount: card ? listLegalPlacements(match, card, pile).length : 0,
        };
      });
    }
    return summary;
  },
}));

export function showToastMessage(message: string) {
  if (!message) return;
  Taro.showToast({ title: message, icon: 'none', duration: 1800 });
}
