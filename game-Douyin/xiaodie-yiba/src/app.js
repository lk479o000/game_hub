/*
 * 小游戏主程序：对局状态机（移植自旧版 Taro store）、输入分发与渲染循环。
 * 规则与对局推进全部走 src/engine，这里只负责交互状态与画面。
 */
'use strict';

var storage = require('./storage');
var metaMod = require('./meta');
var cfg = require('./config/gameConfig');
var cardsEngine = require('./engine/cards');
var rulesEngine = require('./engine/rules');
var aiEngine = require('./engine/ai');
var adServiceMod = require('./ads/adService');
var adConfigMod = require('./ads/adConfig');
var theme = require('./render/theme');
var homeView = require('./ui/home');
var gameView = require('./ui/game');
var overlays = require('./ui/overlays');
var bridge = require('./debug/bridge');

function clearSelectionState() {
  return {
    selectedPile: null,
    selectedCardId: null,
    placements: [],
    candidates: [],
    selectedTarget: null,
    previewOptions: [],
    previewIndex: 0,
    selectedPlacement: null,
    noLegalMoves: false,
    hintTarget: null,
  };
}

function computePileLegalCounts(match) {
  var result = { top: 0, bottom: 0 };
  if (!match || match.ended) return result;
  var player = match.players[match.turn];
  if (!player || !player.isHuman) return result;
  cardsEngine.pileOptions(player).forEach(function (pile) {
    var card = cardsEngine.getPileCard(player, pile);
    if (card) result[pile] = rulesEngine.listLegalPlacements(match, card, pile).length;
  });
  return result;
}

function createApp(platform, options) {
  var opts = options || {};
  var adService = adServiceMod.createAdService(platform);

  var aiTimer = null;
  var dirty = true;
  var hotspots = [];
  var gesture = null;

  var state = {
    screen: 'home',
    playerCount: cfg.DEFAULT_PLAYER_COUNT,
    mode: 'classic',
    aiLevel: 1,
    match: null,
    starting: false,

    selectedPile: null,
    selectedCardId: null,
    placements: [],
    candidates: [],
    selectedTarget: null,
    previewOptions: [],
    previewIndex: 0,
    selectedPlacement: null,
    noLegalMoves: false,
    hintTarget: null,
    hintFreeUsed: 0,
    guidePlacements: 0,

    pileLegalCounts: { top: 0, bottom: 0 },
    visibleScores: [],
    history: [],
    combo: 0,
    bestCombo: 0,
    coverFx: null,
    coverFxAt: 0,
    reviveCount: 0,
    settlePrevProfile: null,

    guideVisible: false,
    message: '',
    aiThinking: false,
    adBusy: false,

    result: null,
    showResult: false,
    rewardDoubled: false,
    lastReward: 0,
    dailyBonus: 0,
    unlocked: [],
    dailyReport: null,
    resultShownAt: 0,
    achievementsOpen: false,
    rulesOpen: false,
    rulesScroll: 0,
    rulesContentH: 0,

    profile: storage.loadProfile(platform),
    view: { zoom: 1, panX: 0, panY: 0 },
    toast: null,
    tapFx: null,
    lastPlaceAt: 0,
  };
  state.guideVisible = !state.profile.onboardingDone;

  function now() {
    return platform.now();
  }

  function markDirty() {
    dirty = true;
  }

  function setState(next) {
    for (var key in next) {
      if (Object.prototype.hasOwnProperty.call(next, key)) state[key] = next[key];
    }
    markDirty();
  }

  function persist(profile) {
    storage.saveProfile(platform, profile);
  }

  function clearAiTimer() {
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
  }

  function syncDerived() {
    state.pileLegalCounts = computePileLegalCounts(state.match);
    if (state.match) {
      state.visibleScores = rulesEngine.computeScores(state.match).map(function (s) {
        return s.dots;
      });
    } else {
      state.visibleScores = [];
    }
  }

  /** 统一开局：模式只影响牌堆张数 / AI 强度 / 种子，其余状态一致 */
  function beginMatch(playerCount, mode, seed) {
    clearAiTimer();
    var aiLevel = mode.key === 'daily' ? Math.max(3, cfg.aiLevelFor('expert', state.profile.matches)) : cfg.aiLevelFor(mode.key, state.profile.matches);
    var match = rulesEngine.createMatch(playerCount, seed, { deckSize: mode.deckSize });
    var first = match.players[match.turn];
    setState(clearSelectionState());
    setState({
      screen: 'playing',
      playerCount: playerCount,
      mode: mode.key,
      aiLevel: aiLevel,
      match: match,
      result: null,
      showResult: false,
      rewardDoubled: false,
      lastReward: 0,
      dailyBonus: 0,
      unlocked: [],
      dailyReport: null,
      resultShownAt: 0,
      aiThinking: false,
      adBusy: false,
      hintFreeUsed: 0,
      guidePlacements: 0,
      combo: 0,
      bestCombo: 0,
      coverFx: null,
      history: [],
      reviveCount: 0,
      settlePrevProfile: null,
      guideVisible: !state.profile.onboardingDone,
      rulesOpen: false,
      achievementsOpen: false,
      starting: false,
      view: { zoom: 1, panX: 0, panY: 0 },
      message:
        mode.name +
        ' · ' +
        first.name +
        ' 先手（外侧最小点数 ' +
        Math.min(
          first.deck[0] ? first.deck[0].totalDots : 0,
          first.deck[first.deck.length - 1] ? first.deck[first.deck.length - 1].totalDots : 0,
        ) +
        '）',
    });
    syncDerived();
    actions.scheduleAiIfNeeded();
  }

  /** 新手引导：首局完成 3 次落子后自动收起，避免整局都在提示 */
  function tickGuide() {
    if (!state.guideVisible) return;
    var placed = (state.guidePlacements || 0) + 1;
    setState({ guidePlacements: placed });
    if (placed >= cfg.FIRST_MATCH_GUIDE_PLACEMENTS) actions.completeGuide();
  }

  var actions = {
    setPlayerCount: function (count) {
      setState({ playerCount: count });
    },

    setMode: function (modeKey) {
      if (!cfg.GAME_MODES[modeKey] || modeKey === state.mode) return;
      setState({ mode: modeKey });
    },

    setMessage: function (message) {
      setState({ message: message });
    },

    toast: function (text) {
      setState({ toast: { text: text, until: now() + 1800 } });
    },

    toggleRules: function (open) {
      setState({ rulesOpen: open == null ? !state.rulesOpen : !!open });
      if (open) setState({ rulesScroll: 0 });
    },

    goHome: function () {
      clearAiTimer();
      setState({
        screen: 'home',
        match: null,
        mode: state.mode === 'daily' ? 'classic' : state.mode,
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
        unlocked: [],
        dailyReport: null,
        dailyBonus: 0,
        achievementsOpen: false,
        pileLegalCounts: { top: 0, bottom: 0 },
        visibleScores: [],
        rulesOpen: false,
        starting: false,
        view: { zoom: 1, panX: 0, panY: 0 },
      });
      setState(clearSelectionState());
    },

    startMatch: function (count, modeKey) {
      var firstTimer = !state.profile.onboardingDone && state.profile.matches < cfg.NEW_PLAYER_MATCHES;
      var playerCount = count || (firstTimer ? 2 : state.playerCount);
      var mode = cfg.GAME_MODES[modeKey] || cfg.GAME_MODES[state.mode] || cfg.GAME_MODES.classic;
      if (!modeKey && firstTimer) mode = cfg.GAME_MODES.blitz;
      beginMatch(playerCount, mode, Date.now() >>> 0);
    },

    startDaily: function () {
      var view = metaMod.dailyView(state.profile, now());
      beginMatch(3, cfg.DAILY_MODE, view.seed);
      setState({ message: '每日挑战 ' + view.key + ' · 同日期同牌序，只记最佳成绩' });
    },

    toggleAchievements: function (open) {
      setState({ achievementsOpen: open == null ? !state.achievementsOpen : !!open });
    },

    scheduleAiIfNeeded: function () {
      var match = state.match;
      if (!match || match.ended || state.screen !== 'playing') return;
      var player = match.players[match.turn];
      if (!player || player.isHuman) return;
      if (aiTimer) return;
      setState({ aiThinking: true });
      var delayCfg = cfg.aiDelayFor(state.aiLevel);
      var min = opts.aiDelayMin != null ? opts.aiDelayMin : delayCfg.min;
      var max = opts.aiDelayMax != null ? opts.aiDelayMax : delayCfg.max;
      var delay = min + Math.random() * Math.max(0, max - min);
      aiTimer = setTimeout(function () {
        aiTimer = null;
        actions.runAiTurn();
      }, delay);
    },

    runAiTurn: function () {
      var match = state.match;
      if (!match || match.ended || state.screen !== 'playing') {
        setState({ aiThinking: false });
        return;
      }
      var player = match.players[match.turn];
      if (!player || player.isHuman) {
        setState({ aiThinking: false });
        return;
      }
      var move = aiEngine.chooseAiMove(match, match.turn, state.aiLevel);
      var ok = false;
      if (move) ok = rulesEngine.applyPlacement(match, move);
      if (!ok) {
        var piles = cardsEngine.pileOptions(player);
        if (piles.length > 0) ok = rulesEngine.applyFreePlacement(match, piles[0]);
      }
      syncDerived();
      setState({
        match: match,
        aiThinking: false,
        lastPlaceAt: ok ? now() : state.lastPlaceAt,
        message: ok ? player.name + ' 已出牌' : 'AI 无法出牌',
      });
      if (!ok) return;
      if (match.ended) {
        actions.finishCurrentMatch();
        return;
      }
      actions.scheduleAiIfNeeded();
    },

    selectPile: function (pile) {
      var match = state.match;
      if (!match || match.ended || state.aiThinking || state.screen !== 'playing') return;
      var player = match.players[match.turn];
      if (!player || !player.isHuman) return;
      var card = cardsEngine.getPileCard(player, pile);
      if (!card) return;
      var placements = rulesEngine.listLegalPlacements(match, card, pile);
      if (placements.length === 0) {
        var others = cardsEngine.pileOptions(player).filter(function (p) {
          return p !== pile;
        });
        var otherHasMove = others.some(function (p) {
          var c = cardsEngine.getPileCard(player, p);
          return c ? rulesEngine.listLegalPlacements(match, c, p).length > 0 : false;
        });
        if (otherHasMove) {
          setState({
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
          setState({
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
      setState({
        selectedPile: pile,
        selectedCardId: card.id,
        placements: placements,
        candidates: rulesEngine.listCandidateTargets(match, placements),
        selectedTarget: null,
        previewOptions: [],
        previewIndex: 0,
        selectedPlacement: null,
        noLegalMoves: false,
        hintTarget: null,
        message: '这张牌有 ' + placements.length + ' 个合法落点，点金色形状覆盖',
      });
    },

    selectTarget: function (uid, socket) {
      var match = state.match;
      var selectedPile = state.selectedPile;
      if (!match || !selectedPile) return;
      var player = match.players[match.turn];
      if (!player || !player.isHuman) return;
      var card = cardsEngine.getPileCard(player, selectedPile);
      if (!card) return;
      var legal = state.placements.find(function (p) {
        return p.targetUid === uid && p.targetSocket === socket;
      });
      if (!legal) {
        setState({ message: '这个位置当前不可放置' });
        return;
      }
      var options = rulesEngine.buildOrientationOptions(match, card, selectedPile, uid, socket, legal.sourceSocket);
      var index = -1;
      for (var i = 0; i < options.length; i += 1) {
        if (options[i].legal && options[i].placement.face === legal.face && options[i].placement.rotation === legal.rotation) {
          index = i;
          break;
        }
      }
      if (index < 0) {
        for (var j = 0; j < options.length; j += 1) {
          if (options[j].legal) {
            index = j;
            break;
          }
        }
      }
      if (index < 0) index = 0;
      setState({
        selectedTarget: { uid: uid, socket: socket },
        previewOptions: options,
        previewIndex: index,
        selectedPlacement: options[index] && options[index].legal ? options[index].placement : null,
        hintTarget: null,
        message: options[index] && options[index].legal ? '已自动选好合法朝向，确认即可' : '该朝向不合法，换一个朝向',
      });
    },

    cycleRotation: function () {
      if (state.previewOptions.length === 0) return;
      var current = state.previewOptions[state.previewIndex];
      if (!current) return;
      var order = [0, 90, 180, 270];
      var currentRotIdx = order.indexOf(current.placement.rotation);
      var targetRotation = order[(currentRotIdx + 1) % 4];
      var index = -1;
      for (var i = 0; i < state.previewOptions.length; i += 1) {
        var option = state.previewOptions[i];
        if (option.placement.face === current.placement.face && option.placement.rotation === targetRotation) {
          index = i;
          break;
        }
      }
      if (index < 0) index = state.previewIndex;
      var picked = state.previewOptions[index];
      setState({
        previewIndex: index,
        selectedPlacement: picked && picked.legal ? picked.placement : null,
        message: picked && picked.legal ? '旋转后可以放置' : '旋转后不合法',
      });
    },

    flipPreview: function () {
      if (state.previewOptions.length === 0) return;
      var current = state.previewOptions[state.previewIndex];
      var targetFace = current.placement.face === 0 ? 1 : 0;
      var index = -1;
      for (var i = 0; i < state.previewOptions.length; i += 1) {
        var option = state.previewOptions[i];
        if (option.placement.face === targetFace && option.placement.rotation === current.placement.rotation) {
          index = i;
          break;
        }
      }
      if (index < 0) return;
      var picked = state.previewOptions[index];
      setState({
        previewIndex: index,
        selectedPlacement: picked.legal ? picked.placement : null,
        message: picked.legal ? '翻面后可以放置' : '翻面后不合法',
      });
    },

    confirmPlacement: function () {
      var match = state.match;
      var placement = state.selectedPlacement;
      if (!match || match.ended || !placement) {
        setState({ message: '请先选择一个合法朝向' });
        return;
      }
      var player = match.players[match.turn];
      if (!player) return;
      var card = cardsEngine.getPileCard(player, placement.pile);
      if (!card) return;
      // 先算压制点数，再落子（落子后桌面已变化）
      var cover = rulesEngine.countCoveredDots(match, card, placement, match.turn);
      var snapshot = rulesEngine.cloneMatch(match);
      var ok = rulesEngine.applyPlacement(match, placement);
      if (!ok) {
        setState({ message: '该位置不合法，请调整朝向或换一个落点' });
        return;
      }
      var nextCombo = cover.dots > 0 ? state.combo + 1 : 0;
      var nextHistory = state.history.concat([snapshot]).slice(-12);
      setState(clearSelectionState());
      setState({
        match: match,
        history: nextHistory,
        combo: nextCombo,
        bestCombo: Math.max(state.bestCombo, nextCombo),
        coverFx: cover.dots > 0 ? { id: now(), dots: cover.dots, combo: nextCombo, owners: cover.owners, x: placement.x, y: placement.y } : null,
        coverFxAt: now(),
        lastPlaceAt: now(),
        message: cover.dots > 0 ? '压制 ' + cover.dots + ' 点！' : player.name + ' 已放置',
      });
      syncDerived();
      if (cover.dots > 0 && nextCombo === 1) {
        actions.toast('压住对手 ' + cover.dots + ' 点，叠击开始');
      }
      tickGuide();
      if (match.ended) {
        actions.finishCurrentMatch();
        return;
      }
      actions.scheduleAiIfNeeded();
    },

    freePlace: function () {
      var match = state.match;
      if (!match || match.ended) return;
      if (!state.noLegalMoves) {
        setState({ message: '当前还有合法位置，不能单独放置' });
        return;
      }
      var player = match.players[match.turn];
      var pile = state.selectedPile || cardsEngine.pileOptions(player)[0];
      if (!pile) return;
      var snapshot = rulesEngine.cloneMatch(match);
      var ok = rulesEngine.applyFreePlacement(match, pile);
      if (!ok) {
        setState({ message: '单独放置失败，请重试' });
        return;
      }
      setState(clearSelectionState());
      setState({
        match: match,
        history: state.history.concat([snapshot]).slice(-12),
        combo: 0,
        coverFx: null,
        lastPlaceAt: now(),
        message: '已单独放置在空白处',
      });
      syncDerived();
      tickGuide();
      if (match.ended) {
        actions.finishCurrentMatch();
        return;
      }
      actions.scheduleAiIfNeeded();
    },

    clearCoverFx: function () {
      setState({ coverFx: null });
    },

    requestHint: function () {
      var match = state.match;
      if (!match || match.ended || state.aiThinking || state.adBusy || state.screen !== 'playing') return Promise.resolve();
      var player = match.players[match.turn];
      if (!player || !player.isHuman) return Promise.resolve();
      var best = aiEngine.chooseHintMove(match, 0);
      if (!best) {
        setState({ message: '当前没有可落位置，使用单独放置' });
        return Promise.resolve();
      }

      function applyHint() {
        var current = state.match;
        if (!current) return;
        var p = current.players[current.turn];
        var card = cardsEngine.getPileCard(p, best.pile);
        if (!card) return;
        var placements = rulesEngine.listLegalPlacements(current, card, best.pile);
        var options = rulesEngine.buildOrientationOptions(
          current,
          card,
          best.pile,
          best.targetUid,
          best.targetSocket,
          best.sourceSocket,
        );
        var index = -1;
        for (var i = 0; i < options.length; i += 1) {
          if (options[i].legal) {
            index = i;
            break;
          }
        }
        if (index < 0) index = 0;
        var option = options[index];
        setState({
          selectedPile: best.pile,
          selectedCardId: card.id,
          placements: placements,
          candidates: rulesEngine.listCandidateTargets(current, placements),
          selectedTarget: { uid: best.targetUid, socket: best.targetSocket },
          previewOptions: options,
          previewIndex: index,
          selectedPlacement: option && option.legal ? option.placement : null,
          hintTarget: { uid: best.targetUid, socket: best.targetSocket },
          noLegalMoves: false,
          message: option && option.legal ? '已选好推荐落点，确认即可' : '已推荐落点，请调整朝向',
        });
      }

      var freeBudget = state.profile.matches < cfg.NEW_PLAYER_MATCHES ? cfg.NEW_PLAYER_FREE_HINTS : 1;
      if (state.hintFreeUsed < freeBudget) {
        setState({ hintFreeUsed: state.hintFreeUsed + 1 });
        applyHint();
        return Promise.resolve();
      }

      setState({ adBusy: true });
      return adService.showRewarded('hint').then(function (result) {
        setState({ adBusy: false });
        if (result === 'completed') {
          applyHint();
        } else if (result === 'skipped') {
          setState({ message: '完整观看广告才能获得提示' });
        } else {
          setState({ message: '广告暂时不可用，请稍后再试' });
        }
      });
    },

    doubleReward: function () {
      if (!state.showResult || state.rewardDoubled || state.adBusy) return Promise.resolve();
      setState({ adBusy: true });
      return adService.showRewarded('double').then(function (result) {
        if (result !== 'completed') {
          setState({ adBusy: false, message: result === 'skipped' ? '完整观看广告才能翻倍' : '广告暂时不可用' });
          return;
        }
        var profile = Object.assign({}, state.profile);
        profile.starCoins += state.lastReward;
        setState({ profile: profile, rewardDoubled: true, adBusy: false, message: '星币翻倍成功 +' + state.lastReward });
        persist(profile);
      });
    },

    reviveWithAd: function () {
      if (!state.showResult || !state.result || state.adBusy) return Promise.resolve();
      if (state.result.winnerIndexes.indexOf(0) >= 0) return Promise.resolve();
      if (state.reviveCount >= cfg.REVIVE_MAX_PER_MATCH) return Promise.resolve();
      var snapshot = state.history[state.history.length - 1];
      if (!snapshot) return Promise.resolve();

      setState({ adBusy: true });
      return adService.showRewarded('revive').then(function (adResult) {
        if (adResult !== 'completed') {
          setState({ adBusy: false, message: adResult === 'skipped' ? '完整观看广告才能回溯' : '广告暂时不可用' });
          return;
        }
        var restored = rulesEngine.cloneMatch(snapshot);
        var restoredProfile = state.settlePrevProfile
          ? Object.assign({}, state.settlePrevProfile, { lastInterstitialAt: state.profile.lastInterstitialAt })
          : state.profile;
        setState(clearSelectionState());
        setState({
          match: restored,
          history: state.history.slice(0, -1),
          result: null,
          showResult: false,
          rewardDoubled: false,
          lastReward: 0,
          settlePrevProfile: null,
          reviveCount: state.reviveCount + 1,
          combo: 0,
          bestCombo: 0,
          coverFx: null,
          aiThinking: false,
          adBusy: false,
          profile: restoredProfile,
          message: '已回溯到你上一手之前，重新出牌',
        });
        syncDerived();
        persist(restoredProfile);
        actions.scheduleAiIfNeeded();
      });
    },

    skipGuide: function () {
      var profile = Object.assign({}, state.profile, { onboardingDone: true });
      setState({ guideVisible: false, profile: profile });
      persist(profile);
    },

    completeGuide: function () {
      var profile = Object.assign({}, state.profile, { onboardingDone: true });
      setState({ guideVisible: false, profile: profile });
      persist(profile);
    },

    restartGuide: function () {
      var profile = Object.assign({}, state.profile, { onboardingDone: false });
      setState({ guideVisible: true, profile: profile });
      persist(profile);
    },

    finishCurrentMatch: function () {
      var match = state.match;
      if (!match || !match.ended || state.showResult) return;
      var result = rulesEngine.computeResult(match);
      var mode = cfg.GAME_MODES[state.mode] || cfg.GAME_MODES.classic;
      var rewardBase = cfg.calcStarReward(result.humanScore, state.bestCombo, mode.rewardMul);
      var prevProfile = Object.assign({}, state.profile);
      var record = metaMod.recordMatch(prevProfile, {
        score: result.humanScore,
        bestCombo: state.bestCombo,
        won: result.winnerIndexes.indexOf(0) >= 0,
        mode: state.mode,
        reward: rewardBase,
        now: now(),
      });
      var profile = record.profile;
      setState({
        result: result,
        showResult: true,
        resultShownAt: now(),
        lastReward: rewardBase,
        dailyBonus: Math.max(0, record.reward - rewardBase),
        dailyReport: record.daily,
        unlocked: record.unlocked,
        rewardDoubled: false,
        settlePrevProfile: prevProfile,
        profile: profile,
        aiThinking: false,
        message: '',
      });
      persist(profile);

      var adCfg = adConfigMod.AD_CONFIG;
      if (profile.matches >= adCfg.interstitialMinMatches && now() - profile.lastInterstitialAt >= adCfg.interstitialCooldownMs) {
        setTimeout(function () {
          adService.showInterstitial().then(function (shown) {
            if (shown) {
              if (adService.isMock('result')) actions.toast('模拟插屏广告（开发环境）');
              var nextProfile = Object.assign({}, state.profile, { lastInterstitialAt: now() });
              setState({ profile: nextProfile });
              persist(nextProfile);
            }
          });
        }, adCfg.interstitialDelayMs);
      }
    },

    nextMatch: function () {
      if (state.mode === 'daily') {
        actions.startDaily();
        return;
      }
      actions.startMatch(state.playerCount, state.mode);
    },

    debugStartMatch: function (count, seed, modeKey) {
      clearAiTimer();
      var mode = cfg.GAME_MODES[modeKey] || cfg.GAME_MODES[state.mode] || cfg.GAME_MODES.classic;
      var aiLevel = cfg.aiLevelFor(mode.key, state.profile.matches);
      var match = rulesEngine.createMatch(count, seed, { deckSize: mode.deckSize });
      setState(clearSelectionState());
      setState({
        screen: 'playing',
        playerCount: count,
        mode: mode.key,
        aiLevel: aiLevel,
        match: match,
        result: null,
        showResult: false,
        rewardDoubled: false,
        lastReward: 0,
        dailyBonus: 0,
        unlocked: [],
        dailyReport: null,
        resultShownAt: 0,
        aiThinking: false,
        adBusy: false,
        hintFreeUsed: 0,
        guidePlacements: 0,
        combo: 0,
        bestCombo: 0,
        coverFx: null,
        history: [],
        reviveCount: 0,
        settlePrevProfile: null,
        guideVisible: false,
        rulesOpen: false,
        view: { zoom: 1, panX: 0, panY: 0 },
        message: 'DEBUG 牌局 seed=' + seed + '，' + match.players[match.turn].name + ' 先手',
      });
      syncDerived();
      actions.scheduleAiIfNeeded();
    },

    debugAutoPlayAll: function () {
      var match = state.match;
      if (!match) return;
      var guard = 0;
      while (!match.ended && guard < 400) {
        guard += 1;
        var player = match.players[match.turn];
        var move = aiEngine.chooseAiMove(match, match.turn);
        var ok = false;
        if (move) ok = rulesEngine.applyPlacement(match, move);
        if (!ok) {
          var piles = cardsEngine.pileOptions(player);
          if (piles.length === 0) break;
          ok = rulesEngine.applyFreePlacement(match, piles[0]);
        }
        if (!ok) break;
      }
      syncDerived();
      setState(Object.assign({ match: match, aiThinking: false, lastPlaceAt: now() }, clearSelectionState()));
      if (match.ended) actions.finishCurrentMatch();
    },

    debugPlayBestHuman: function () {
      var match = state.match;
      if (!match || match.ended || state.showResult) return;
      var player = match.players[match.turn];
      if (!player || !player.isHuman) return;
      var move = aiEngine.chooseAiMove(match, match.turn);
      var ok = false;
      if (move) ok = rulesEngine.applyPlacement(match, move);
      if (!ok) {
        var piles = cardsEngine.pileOptions(player);
        if (piles.length > 0) ok = rulesEngine.applyFreePlacement(match, piles[0]);
      }
      syncDerived();
      setState(Object.assign({ match: match, message: ok ? 'DEBUG：已自动出手' : 'DEBUG：出牌失败' }, clearSelectionState()));
      if (match.ended) {
        actions.finishCurrentMatch();
        return;
      }
      actions.scheduleAiIfNeeded();
    },

    debugShowFreePlacement: function () {
      var match = state.match;
      if (!match) return;
      var player = match.players[match.turn];
      if (!player) return;
      var pile = cardsEngine.pileOptions(player)[0];
      var card = cardsEngine.getPileCard(player, pile);
      setState({
        noLegalMoves: true,
        selectedPile: pile,
        selectedCardId: card ? card.id : null,
        placements: [],
        candidates: [],
        selectedTarget: null,
        previewOptions: [],
        previewIndex: 0,
        selectedPlacement: null,
        message: 'DEBUG：模拟无处可放，可单独放置',
      });
    },

    debugStateSummary: function () {
      var summary = {
        screen: state.screen,
        playerCount: state.playerCount,
        showResult: state.showResult,
        aiThinking: state.aiThinking,
        mode: state.mode,
        aiLevel: state.aiLevel,
        deckSize: state.match ? state.match.deckSize : null,
        selectedPile: state.selectedPile,
        selectedCardId: state.selectedCardId,
        candidateCount: state.candidates.length,
        selectedTarget: state.selectedTarget,
        hintTarget: state.hintTarget,
        previewIndex: state.previewIndex,
        previewOptions: state.previewOptions.map(function (o) {
          return { face: o.placement.face, rotation: o.placement.rotation, legal: o.legal };
        }),
        hasSelectedPlacement: !!state.selectedPlacement,
        noLegalMoves: state.noLegalMoves,
        combo: state.combo,
        bestCombo: state.bestCombo,
        historyLen: state.history.length,
        reviveCount: state.reviveCount,
        pileLegalCounts: state.pileLegalCounts,
        guideVisible: state.guideVisible,
        profile: state.profile,
        daily: metaMod.dailyView(state.profile, now()),
        achievements: { total: metaMod.ACHIEVEMENTS.length, unlocked: metaMod.unlockedCount(state.profile), last: state.unlocked.map(function (a) { return a.id; }) },
        dailyReport: state.dailyReport,
        dailyBonus: state.dailyBonus,
        resultShownAt: state.resultShownAt,
        result: state.result
          ? {
              humanScore: state.result.humanScore,
              humanRank: state.result.humanRank,
              isDraw: state.result.isDraw,
              ranking: state.result.ranking.map(function (r) {
                return r.name + ':' + r.dots;
              }),
            }
          : null,
      };
      var match = state.match;
      if (!match) {
        summary.match = null;
        return summary;
      }
      var last = match.board.length > 1 ? match.board[match.board.length - 1] : null;
      summary.match = {
        ended: match.ended,
        turn: match.turn,
        turnName: match.players[match.turn] ? match.players[match.turn].name : '',
        turnCount: match.turnCount,
        boardCount: match.board.length,
        remaining: match.players.map(function (p) {
          return p.name + ':' + p.deck.length;
        }),
        visible: rulesEngine.computeScores(match).map(function (s) {
          return s.name + ':' + s.dots;
        }),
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
      var player = match.players[match.turn];
      if (player && player.isHuman && !match.ended) {
        summary.humanPiles = cardsEngine.pileOptions(player).map(function (pile) {
          var card = cardsEngine.getPileCard(player, pile);
          return {
            pile: pile,
            cardId: card ? card.id : null,
            dots: card ? card.totalDots : 0,
            legalCount: card ? rulesEngine.listLegalPlacements(match, card, pile).length : 0,
          };
        });
      }
      return summary;
    },
  };

  function addHotspot(id, x, y, w, h, handler) {
    hotspots.push({ id: id, x: x, y: y, w: w, h: h, handler: handler });
  }

  function inside(rect, x, y) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  function dispatchTap(x, y) {
    state.tapFx = { x: x, y: y, at: now() };
    for (var i = hotspots.length - 1; i >= 0; i -= 1) {
      var hit = hotspots[i];
      if (inside(hit, x, y)) {
        if (hit.handler) hit.handler();
        markDirty();
        return hit.id;
      }
    }
    return null;
  }

  var app = {
    state: state,
    actions: actions,
    platform: platform,
    adService: adService,
    hotspots: hotspots,
    gameLayout: null,
    now: now,
    addHotspot: addHotspot,
    markDirty: markDirty,
    render: function () {
      var ctx = platform.ctx;
      hotspots.length = 0;
      ctx.setTransform(platform.dpr, 0, 0, platform.dpr, 0, 0);
      theme.background(ctx, platform.width, platform.height);
      if (state.screen === 'home') {
        homeView.draw(ctx, app);
      } else {
        gameView.draw(ctx, app);
      }
      if (state.achievementsOpen) {
        overlays.drawAchievements(ctx, app);
      } else if (state.rulesOpen) {
        overlays.drawRules(ctx, app);
      } else if (state.showResult && state.result) {
        overlays.drawResult(ctx, app);
      }
      overlays.drawMockAd(ctx, app);
      overlays.drawToast(ctx, app);
      overlays.drawTapFx(ctx, app);
      dirty = false;
    },
    tap: function (x, y) {
      var id = dispatchTap(x, y);
      app.render();
      return id;
    },
    tapById: function (id) {
      for (var i = hotspots.length - 1; i >= 0; i -= 1) {
        if (hotspots[i].id === id) {
          var hit = hotspots[i];
          if (hit.handler) hit.handler();
          markDirty();
          app.render();
          return true;
        }
      }
      return false;
    },
    hotspotCenter: function (id) {
      for (var i = hotspots.length - 1; i >= 0; i -= 1) {
        if (hotspots[i].id === id) {
          return { x: hotspots[i].x + hotspots[i].w / 2, y: hotspots[i].y + hotspots[i].h / 2 };
        }
      }
      return null;
    },
    hotspotIds: function () {
      return hotspots.map(function (h) {
        return h.id;
      });
    },
    onTouchStart: function (p) {
      gesture = {
        x: p.x,
        y: p.y,
        moved: false,
        panX: state.view.panX,
        panY: state.view.panY,
        scroll: state.rulesScroll || 0,
      };
    },
    onTouchMove: function (p) {
      if (!gesture) return;
      var dx = p.x - gesture.x;
      var dy = p.y - gesture.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) gesture.moved = true;
      if (!gesture.moved) return;
      if (state.rulesOpen) {
        var maxScroll = state.rulesMaxScroll || 0;
        state.rulesScroll = Math.max(-maxScroll, Math.min(0, gesture.scroll + dy));
        markDirty();
        return;
      }
      if (state.screen === 'playing' && !state.showResult && app.gameLayout && inside(app.gameLayout.board, gesture.x, gesture.y)) {
        state.view.panX = gesture.panX + dx;
        state.view.panY = gesture.panY + dy;
        markDirty();
      }
    },
    onTouchEnd: function () {
      if (!gesture) return;
      var wasMoved = gesture.moved;
      var point = { x: gesture.x, y: gesture.y };
      gesture = null;
      if (!wasMoved) {
        dispatchTap(point.x, point.y);
        app.render();
      }
    },
    frame: function () {
      var animate =
        state.screen === 'home' ||
        (state.coverFx && now() - state.coverFxAt < 1250) ||
        state.combo >= 2 ||
        !!state.toast ||
        (state.tapFx && now() - state.tapFx.at < 260) ||
        (state.lastPlaceAt > 0 && now() - state.lastPlaceAt < 280) ||
        (state.showResult && now() - state.resultShownAt < 300) ||
        (state.guideVisible && state.screen === 'playing');
      if (dirty || animate) app.render();
      else dirty = false;
      platform.raf(app.frame);
    },
    start: function () {
      platform.onTouch({
        start: app.onTouchStart,
        move: app.onTouchMove,
        end: app.onTouchEnd,
      });
      adService.preload();
      app.render();
      platform.raf(app.frame);
      bridge.attach(app);
      return app;
    },
  };

  return app;
}

module.exports = { createApp: createApp, computePileLegalCounts: computePileLegalCounts };
