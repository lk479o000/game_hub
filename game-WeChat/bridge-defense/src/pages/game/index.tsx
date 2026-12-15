import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, Canvas } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { gameEngine } from '../../engine/GameEngine';
import { getLevelConfig, DEFAULT_STATS, applyMetaBonus } from '../../config/levels';
import { useGameStore } from '../../store/gameStore';
import { usePlayerStore } from '../../store/playerStore';
import { LootItem, PlayerStats, GameStatus } from '../../types/game';
import styles from './index.module.scss';

// 小程序给的是能直接 getContext 的 node；H5 的查询结果形态不一（有时整个回调都不触发），
// 所以拿不到可画画的节点时统一回退到 DOM 里的真 <canvas>，否则逻辑在跑而画面全黑。
// id 按页面实例给：Taro 会把上一个对局页留在 DOM 里，写死同一个 id 时 getElementById
// 会拿到那块（可能已经看不见的）画布，把新一局画到旧页面上
let canvasSeq = 0;

function resolveCanvas(info: any, canvasId: string) {
  const direct = info?.node ?? info;
  const g = globalThis as any;
  if (!g.document) return direct && typeof direct?.getContext === 'function' ? direct : null;
  const host = g.document.getElementById(canvasId);
  const el = host && typeof host.querySelector === 'function' ? host.querySelector('canvas') : null;
  if (el && typeof el.getContext === 'function') {
    const rect = typeof host.getBoundingClientRect === 'function' ? host.getBoundingClientRect() : null;
    return {
      node: el,
      width: (info && info.width) || (rect && Math.round(rect.width)) || 375,
      height: (info && info.height) || (rect && Math.round(rect.height)) || 667,
    };
  }
  return direct && typeof direct?.getContext === 'function' ? direct : null;
}

const GamePage: React.FC = () => {
  const router = useRouter();
  const levelId = parseInt(router.params.level || '1', 10);
  const levelConfig = getLevelConfig(levelId);

  const { status, score, combo, isPaused, setStatus, setScore, pauseGame, resumeGame } = useGameStore();
  const { completeLevel, addGold, getStatBonus } = usePlayerStore();

  const [stats, setStats] = useState<PlayerStats>({ ...DEFAULT_STATS });
  const [progress, setProgress] = useState(0);
  const [lootChoices, setLootChoices] = useState<LootItem[]>([]);
  const [gateNotif, setGateNotif] = useState<{ label: string; good: boolean } | null>(null);
  const canvasLeftRef = useRef(0);
  const startedRef = useRef(false);
  const canvasElRef = useRef<any>(null);
  const canvasIdRef = useRef('');
  if (!canvasIdRef.current) canvasIdRef.current = `gameCanvas-${++canvasSeq}`;
  // 引擎是模块单例，重进/跳转后旧页可能还挂在树上：接管者保证只有一份在推进，卸载也只拆自己这一份
  const ownerRef = useRef({});
  const savedRef = useRef(false);
  const endedRef = useRef(false);
  const gateNotifTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 小程序给的是能直接 getContext 的 node，H5 给的是 <taro-canvas-core>（真正能画画的子节点还可能晚到）
  const attachCanvas = useCallback((info?: any) => {
    const src = resolveCanvas(info, canvasIdRef.current);
    if (!src) return false;
    const node = src.node ?? src;
    // 同一块画布只 init 一次：init 会把炮口拉回屏宽中心，每帧重贴就永远瞄不准
    if (node === canvasElRef.current) return true;
    canvasElRef.current = node;
    gameEngine.init(src);
    const g = globalThis as any;
    const host = g.document && g.document.getElementById(canvasIdRef.current);
    if (host && typeof host.getBoundingClientRect === 'function') {
      canvasLeftRef.current = host.getBoundingClientRect().left;
    }
    return true;
  }, []);

  // 先贴画布再开局：init 会把 W/H 换成真实尺寸，晚于开局换的话已生成的宝箱/门/怪还留在小屏坐标上，
  // 宽屏 H5 上会挤在左边一块
  const startRun = useCallback((info?: any, force = false) => {
    const attached = attachCanvas(info);
    if (!levelConfig || startedRef.current) return;
    if (!attached && !force) return;
    startedRef.current = true;
    const bonus = getStatBonus();
    gameEngine.startLevel(levelConfig, applyMetaBonus({ ...DEFAULT_STATS }, bonus));
  }, [levelConfig, attachCanvas]);

  const initCanvas = useCallback(() => {
    const sel = `#${canvasIdRef.current}`;
    const query = Taro.createSelectorQuery();
    query.select(sel).fields({ node: true, size: true }).exec((res) => {
      startRun(res?.[0]);
    });
    query.select(sel).boundingClientRect().exec((res) => {
      if (res?.[0]) canvasLeftRef.current = res[0].left;
    });
  }, [startRun]);

  useEffect(() => {
    savedRef.current = false;
    endedRef.current = false;
    if (!levelConfig) return;

    const owner = ownerRef.current;
    gameEngine.claim(owner);
    gameEngine.onStatusChange = (s: GameStatus) => {
      if (s === 'won' || s === 'lost') endedRef.current = true;
      setStatus(s);
    };
    gameEngine.onStatsChange = (s) => setStats(s);
    gameEngine.onScoreChange = (sc, cb) => setScore(sc, cb);
    gameEngine.onLootChoice = (choices) => setLootChoices(choices);
    gameEngine.onGateHit = (label, good) => {
      setGateNotif({ label, good });
      if (gateNotifTimerRef.current) clearTimeout(gateNotifTimerRef.current);
      gateNotifTimerRef.current = setTimeout(() => setGateNotif(null), 1200);
    };

    const progressTimer = setInterval(() => {
      setProgress(gameEngine.getProgress());
    }, 200);

    startedRef.current = false;
    canvasElRef.current = null;
    // store 是模块级的，下一关/重试都是新页面实例：不清就有半屏挂着上一局的结算面板和分数
    setStatus('idle');
    setScore(0, 0);
    setProgress(0);
    setLootChoices([]);
    // H5 的内层 <canvas> 由组件异步创建，比查询更晚；小程序没有全局 rAF，只能重发查询、用定时器驱动。
    // 谁先贴上画布谁就开局，开局即停（墙钟定时器在后台标签页会被限流到秒级，所以首选帧驱动）
    const g = globalThis as any;
    const retry = typeof g.document !== 'undefined' ? () => startRun() : initCanvas;
    let alive = true;
    const tick = () => {
      if (!alive) return;
      retry();
      // 贴上且开局才停：兜底强开的局可能还没画布，继续找到为止，否则逻辑照跑、画面永久黑屏
      if (canvasElRef.current && startedRef.current) return;
      if (typeof g.requestAnimationFrame === 'function') g.requestAnimationFrame(tick);
      else setTimeout(tick, 100);
    };
    const startGuard = setTimeout(() => startRun(null, true), 1200);
    tick();
    return () => {
      alive = false;
      clearTimeout(startGuard);
      clearInterval(progressTimer);
      if (gateNotifTimerRef.current) clearTimeout(gateNotifTimerRef.current);
      gameEngine.release(owner);
    };
  }, [levelId]);

  const saveResult = useCallback((result: 'won' | 'lost') => {
    if (savedRef.current) return;
    savedRef.current = true;
    const finalScore = gameEngine.getScore();
    const goldEarned = result === 'won' ? 50 + levelId * 10 + Math.floor(finalScore / 100) : Math.floor(finalScore / 200);
    addGold(goldEarned);
    if (result === 'won') {
      let stars = 1;
      if (stats.bridgeHp > stats.bridgeMaxHp * 0.5) stars = 2;
      if (stats.bridgeHp > stats.bridgeMaxHp * 0.8) stars = 3;
      completeLevel(levelId, stars, finalScore);
    }
  }, [levelId, stats, addGold, completeLevel]);

  useEffect(() => {
    if (status !== 'won' && status !== 'lost') return;
    // store 和引擎都是模块级单例：下一关/重试挂上新实例时，这一次 render 的 status 还是上一局的
    // won，直接结算等于给还没打的新关卡白送 3 星和金币。只有本局引擎自己报过终局才发奖
    if (!endedRef.current) return;
    saveResult(status);
  }, [status, saveResult]);

  const handleTouch = useCallback((e: any) => {
    const touch = e.touches?.[0] || e.changedTouches?.[0];
    if (!touch) return;
    gameEngine.setTargetX(touch.clientX, canvasLeftRef.current);
  }, []);

  const handlePause = () => {
    // 以引擎为准：选卡/结算/还没开局时引擎不会改状态，只拧 store 的话 HUD 变成 ▶、暂停面板又出不来
    const s = gameEngine.getStatus();
    if (s === 'paused') { gameEngine.resume(); resumeGame(); }
    else if (s === 'playing') { gameEngine.pause(); pauseGame(); }
  };

  const handleLoot = (item: LootItem) => {
    setLootChoices([]);
    gameEngine.applyLootChoice(item);
  };

  const handleBack = () => {
    gameEngine.destroy();
    Taro.navigateBack();
  };

  const handleRetry = () => {
    gameEngine.destroy();
    Taro.redirectTo({ url: `/pages/game/index?level=${levelId}` });
  };

  if (!levelConfig) {
    return (
      <View className={styles.container}>
        <Text>关卡不存在</Text>
      </View>
    );
  }

  return (
    <View className={styles.container}>
      <View className={styles.hud}>
        <View className={styles.hpBar}>
          <View className={styles.hpFill} style={{ width: `${Math.max(0, Math.min(100, (stats.bridgeHp / stats.bridgeMaxHp) * 100))}%` }} />
          <Text className={styles.hpText}>🌉 {Math.ceil(stats.bridgeHp)}/{stats.bridgeMaxHp}</Text>
        </View>
        <View className={styles.hudCenter}>
          <Text className={styles.levelLabel}>{levelConfig.name}</Text>
          <Text className={styles.statLine}>🧙×{stats.squadCount} ⚡{stats.attackSpeed.toFixed(1)} 💥{stats.bulletDamage}</Text>
        </View>
        <View className={styles.hudRight}>
          <Text className={styles.score}>{score}</Text>
          {combo > 1 && <Text className={styles.combo}>连击 ×{combo}</Text>}
        </View>
      </View>

      <View className={styles.progressBar}>
        <View className={styles.progressFill} style={{ width: `${progress * 100}%` }} />
      </View>

      <Canvas id={canvasIdRef.current} type="2d" className={styles.canvas} />

      {status !== 'paused' && status !== 'pickup' && status !== 'won' && status !== 'lost' && (
        <View
          className={styles.inputLayer}
          onTouchStart={handleTouch}
          onTouchMove={handleTouch}
          onMouseMove={(e: any) => gameEngine.setTargetX(e.clientX, canvasLeftRef.current)}
        />
      )}

      <View className={styles.controls}>
        <View className={styles.ctrlBtn} onClick={handlePause}>
          <Text>{isPaused ? '▶' : '⏸'}</Text>
        </View>
        <View className={styles.ctrlBtn} onClick={handleBack}>
          <Text>✕</Text>
        </View>
      </View>

      {gateNotif && (
        <View className={`${styles.gateNotif} ${gateNotif.good ? styles.gateGood : styles.gateBad}`}>
          <Text>{gateNotif.good ? '✨' : '⚠️'} 门效果 {gateNotif.label}</Text>
        </View>
      )}

      {status === 'pickup' && lootChoices.length > 0 && (
        <View className={styles.overlay}>
          <View className={styles.lootPanel}>
            <Text className={styles.lootTitle}>📦 宝箱奖励！三选一</Text>
            {lootChoices.map((item) => (
              <View key={item.id} className={styles.lootCard} onClick={() => handleLoot(item)}>
                <Text className={styles.lootIcon}>{item.icon}</Text>
                <View>
                  <Text className={styles.lootName}>{item.name}</Text>
                  <Text className={styles.lootDesc}>{item.description}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      {isPaused && status === 'paused' && (
        <View className={styles.overlay}>
          <View className={styles.pausePanel}>
            <Text className={styles.pauseTitle}>暂停</Text>
            <View className={styles.pauseBtn} onClick={handlePause}><Text>继续</Text></View>
            <View className={styles.pauseBtn} onClick={handleBack}><Text>退出</Text></View>
          </View>
        </View>
      )}

      {(status === 'won' || status === 'lost') && (
        <View className={styles.overlay}>
          <View className={styles.resultPanel}>
            <Text className={styles.resultEmoji}>{status === 'won' ? '🎉' : '💀'}</Text>
            <Text className={styles.resultTitle}>{status === 'won' ? '守桥成功！' : '桥梁被攻破...'}</Text>
            <Text className={styles.resultStat}>得分: {score}</Text>
            <Text className={styles.resultStat}>剩余桥梁: {Math.ceil(stats.bridgeHp)}/{stats.bridgeMaxHp}</Text>
            <View className={styles.resultBtns}>
              <View className={styles.resultBtn} onClick={handleBack}><Text>返回</Text></View>
              {status === 'lost' && (
                <View className={styles.resultBtnPrimary} onClick={handleRetry}>
                  <Text>重试</Text>
                </View>
              )}
              {status === 'won' && levelId < 20 && (
                <View className={styles.resultBtnPrimary} onClick={() => {
                  saveResult('won');
                  gameEngine.destroy();
                  Taro.redirectTo({ url: `/pages/game/index?level=${levelId + 1}` });
                }}>
                  <Text>下一关</Text>
                </View>
              )}
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

export default GamePage;
