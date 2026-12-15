import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Canvas } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { gameEngine } from '../../engine/instance';
import { getLevel } from '../../config/levels';
import { CFG } from '../../config/gameConfig';
import { useGameStore } from '../../store/gameStore';
import { usePlayerStore } from '../../store/playerStore';
import { RunResult } from '../../types/game';
import styles from './index.module.scss';

const getSafeTop = (): number => {
  try {
    const info = Taro.getSystemInfoSync() as any;
    const top = info?.safeArea?.top;
    if (typeof top === 'number' && top > 0) return top;
    if (typeof info?.statusBarHeight === 'number') return info.statusBarHeight;
  } catch {
    // fall back to no inset
  }
  return 0;
};

// 小程序查询给的是能直接 getContext 的 node；H5 给的是 <taro-canvas-core>，而且这块真 <canvas>
// 由组件异步创建，比查询和兜底都可能更晚。id 按页面实例给：Taro 会把上一个对局页留在 DOM 里，
// 写死同一个 id 时 getElementById 可能拿到那块看不见的旧画布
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
  const level = getLevel(levelId);

  const hud = useGameStore((s) => s.hud);
  const isPaused = useGameStore((s) => s.isPaused);
  const setHud = useGameStore((s) => s.setHud);
  const setPaused = useGameStore((s) => s.setPaused);
  const setLastResult = useGameStore((s) => s.setLastResult);
  const resetHud = useGameStore((s) => s.reset);

  const [safeTop] = useState(getSafeTop);
  const pollRef = useRef<any>(null);
  const savedRef = useRef(false);
  const dragActiveRef = useRef(false);
  const ownerRef = useRef({});
  const canvasIdRef = useRef('');
  if (!canvasIdRef.current) canvasIdRef.current = `gameCanvas-${++canvasSeq}`;
  const canvasLeftRef = useRef(0);

  const addGold = usePlayerStore((s) => s.addGold);
  const registerResult = usePlayerStore((s) => s.registerResult);

  useEffect(() => {
    resetHud();
    if (!level) return;

    // 引擎是模块单例，重进/跳转后旧页可能还挂在树上：先接管，卸载时也只拆自己这一份
    const owner = ownerRef.current;
    gameEngine.claim(owner);
    savedRef.current = false;
    gameEngine.setSeed(Date.now() & 0xffffff);

    gameEngine.onEnd = (result: RunResult) => {
      if (savedRef.current) return;
      savedRef.current = true;
      addGold(result.gold);
      registerResult(result.levelId, result.won);
      const q = [
        `level=${result.levelId}`,
        `won=${result.won ? 1 : 0}`,
        `kills=${result.kills}`,
        `gold=${result.gold}`,
        `time=${result.timeSec}`,
        `baseHp=${result.baseHp}`,
        `wave=${result.wave}`,
        `total=${result.totalWaves}`,
      ].join('&');
      // URL 参数在 H5 应用内跳转会丢，结算页以 store 里的对象为准
      setLastResult(result);
      Taro.redirectTo({ url: `/pages/result/index?${q}` });
    };

    // 先 init 拿到真实画布尺寸再 startLevel：道具队列和碰撞线是按 H 排版的
    const id = canvasIdRef.current;
    let canvasEl: any = null;
    let started = false;
    const attach = (info?: any) => {
      const src = resolveCanvas(info, id);
      if (!src) return false;
      const node = src.node ?? src;
      // 同一块画布只 init 一次：init 会重置变换和排版，反复贴等于每帧重来
      if (node !== canvasEl) {
        canvasEl = node;
        gameEngine.init(src);
        // 战场居中后画布不再贴着窗口左边，触摸要减掉这段偏移才对得上列
        const g = globalThis as any;
        const host = g.document && g.document.getElementById(id);
        if (host && typeof host.getBoundingClientRect === 'function') {
          canvasLeftRef.current = host.getBoundingClientRect().left;
        }
      }
      return true;
    };
    const startRun = (info?: any, force = false) => {
      const ok = attach(info);
      if (!started && (ok || force)) {
        started = true;
        gameEngine.startLevel(level);
        gameEngine.resume();
        // 开局瞬间就刷一次 HUD：不然首帧还在显示上一局的血量/波次，要等 200ms 轮询才纠正
        setHud(gameEngine.getHud());
      }
      return started && !!canvasEl;
    };
    const g = globalThis as any;
    const queryRetry = () => {
      const query = Taro.createSelectorQuery();
      query
        .select(`#${id}`)
        .fields({ node: true, size: true })
        .exec((res) => startRun(res?.[0]));
    };
    // H5 的内层 <canvas> 由组件异步创建，比查询更晚；小程序没有全局 rAF，只能重发查询、用定时器驱动。
    // 墙钟定时器在后台标签页会被限流到秒级，所以帧驱动是首选，1.2s 兜底保证永不卡死
    const retry = typeof g.document !== 'undefined' ? () => startRun() : queryRetry;
    let alive = true;
    const tick = () => {
      if (!alive) return;
      // 贴上了也开了局才停：兜底强开的局可能还没画布，继续找到为止，否则逻辑照跑、画面永久黑屏
      if (startRun()) return;
      if (typeof g.requestAnimationFrame === 'function') g.requestAnimationFrame(tick);
      else setTimeout(tick, 100);
    };
    const startGuard = setTimeout(() => startRun(null, true), 1200);
    queryRetry();
    tick();

    pollRef.current = setInterval(() => {
      // 引擎还没开局就别推：这时 getHud 给的是空局数据，会把 reset 的默认值刷成"波次 1/0"
      if (!started && gameEngine.getStatus() === 'idle') return;
      setHud(gameEngine.getHud());
    }, 200);

    return () => {
      alive = false;
      clearTimeout(startGuard);
      if (pollRef.current) clearInterval(pollRef.current);
      gameEngine.release(owner);
    };
  }, [levelId]);

  // 画布 left 只在挂载时量一次并不保险：H5 的页面入场动画/重排会让那一刻量到的值偏掉，
  // 缓存下来后整局所有触摸都被夹到同一侧。每次触摸按当前真实的 rect 换算才是对的。
  const cssXFromTouch = useCallback((clientX: number) => {
    const g = globalThis as any;
    const host = g.document && typeof g.document.getElementById === 'function'
      ? g.document.getElementById(canvasIdRef.current)
      : null;
    if (host && typeof host.getBoundingClientRect === 'function') {
      const rect = host.getBoundingClientRect();
      if (rect.width > 0) return clientX - rect.left;
    }
    return clientX - canvasLeftRef.current;
  }, []);

  const handleTouchStart = useCallback((e: any) => {
    const touch = e.touches[0];
    if (!touch) return;
    const winH = (Taro.getSystemInfoSync() as any).windowHeight || 667;
    if (touch.clientY < winH * 0.6) return;
    dragActiveRef.current = true;
    gameEngine.setDrag(cssXFromTouch(touch.clientX));
  }, [cssXFromTouch]);

  const handleTouchMove = useCallback((e: any) => {
    if (!dragActiveRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    gameEngine.setDrag(cssXFromTouch(touch.clientX));
  }, [cssXFromTouch]);

  const handleTouchEnd = useCallback(() => {
    dragActiveRef.current = false;
  }, []);

  const handlePause = useCallback(() => {
    const s = gameEngine.getStatus();
    if (s === 'won' || s === 'lost') return;
    if (isPaused) {
      gameEngine.resume();
      setPaused(false);
    } else {
      gameEngine.pause();
      setPaused(true);
    }
  }, [isPaused, setPaused]);

  const handleSpeed = useCallback(() => {
    const cur = gameEngine.getHud().speed;
    const idx = CFG.SPEED_OPTIONS.indexOf(cur);
    const next = CFG.SPEED_OPTIONS[(idx + 1) % CFG.SPEED_OPTIONS.length];
    gameEngine.setSpeed(next);
    setHud(gameEngine.getHud());
  }, [setHud]);

  const handleQuit = useCallback(() => {
    gameEngine.destroy();
    Taro.reLaunch({ url: '/pages/index/index' });
  }, []);

  if (!level) {
    return (
      <View className={styles.container}>
        <View className={styles.overlay}>
          <View className={styles.panel}>
            <Text className={styles.panelTitle}>关卡不存在</Text>
            <View className={styles.btn} onClick={handleQuit}>
              <Text className={styles.btnText}>返回</Text>
            </View>
          </View>
        </View>
      </View>
    );
  }

  const hpRatio = Math.max(0, hud.baseHp / hud.maxBaseHp);

  return (
    <View className={styles.container}>
      <View className={styles.stage} style={{ maxWidth: '430px' }}>
        <Canvas id={canvasIdRef.current} type="2d" className={styles.gameCanvas} />

        <View className={styles.inputLayer} onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd} onTouchCancel={handleTouchEnd} />

        <View className={styles.hud} style={safeTop > 0 ? { top: safeTop } : undefined}>
          <View className={styles.hpSection}>
            <Text className={styles.hpLabel}>基地</Text>
            <View className={styles.hpBarBg}>
              <View className={styles.hpBarFill} style={{ width: `${hpRatio * 100}%` }} />
            </View>
            <Text className={styles.hpText}>{hud.baseHp}/{hud.maxBaseHp}</Text>
          </View>
          <View className={styles.hudCenter}>
            <Text className={styles.waveText}>波次 {hud.wave}/{hud.totalWaves}</Text>
            <Text className={styles.timeText}>{Math.floor(hud.timeSec / 60)}:{String(hud.timeSec % 60).padStart(2, '0')}</Text>
          </View>
          <View className={styles.hudRight}>
            <Text className={styles.killText}>击杀 {hud.kills}</Text>
            <Text className={styles.goldText}>金币 {hud.gold}</Text>
          </View>
        </View>

        <View className={styles.statsBar} style={safeTop > 0 ? { top: safeTop + 52 } : undefined}>
          <Text className={styles.statChip}>攻 {hud.attack}</Text>
          <Text className={styles.statChip}>射速 {hud.fireInterval.toFixed(2)}s</Text>
          <Text className={styles.statChip}>弹道 x{hud.bullets}</Text>
          <Text className={styles.statChip}>角色 x{hud.chars}</Text>
          <Text className={styles.statChip}>暴击 {Math.round(hud.critChance * 100)}%</Text>
          <Text className={styles.statChip}>穿 {hud.pierce}</Text>
        </View>

        <View className={styles.controls} style={safeTop > 0 ? { top: safeTop + 96 } : undefined}>
          <View className={styles.ctrlBtn} onClick={handleSpeed}>
            <Text className={styles.ctrlText}>x{hud.speed}</Text>
          </View>
          <View className={styles.ctrlBtn} onClick={handlePause}>
            <Text className={styles.ctrlText}>{isPaused ? '▶' : '⏸'}</Text>
          </View>
          <View className={styles.ctrlBtn} onClick={handleQuit}>
            <Text className={styles.ctrlText}>✕</Text>
          </View>
        </View>

        {isPaused && (
          <View className={styles.overlay}>
            <View className={styles.panel}>
              <Text className={styles.panelTitle}>暂停</Text>
              <View className={styles.btn} onClick={handlePause}>
                <Text className={styles.btnText}>继续</Text>
              </View>
              <View className={`${styles.btn} ${styles.btnWarn}`} onClick={handleQuit}>
                <Text className={styles.btnText}>退出</Text>
              </View>
            </View>
          </View>
        )}
      </View>
    </View>
  );
};

export default GamePage;
