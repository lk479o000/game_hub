import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Canvas } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useGameStore } from '../../store/gameStore';
import { usePlayerStore } from '../../store/playerStore';
import { gameEngine } from '../../utils/gameEngine';
import { getLevelConfig } from '../../utils/config/levels';
import { TOWER_TYPES, getTowerType, calculateUpgradeCost, calculateSellPrice } from '../../utils/config/towers';
import { SKILLS } from '../../utils/config/skills';
import styles from './index.module.scss';

// 小程序查询直接给可 getContext 的 node；H5 给的是 <taro-canvas-core>，里面那块真 <canvas>
// 要等组件自己的一帧才创建出来。写死 id 也不行：Taro 会把上一页留在 DOM 里，getElementById
// 可能捞到那块看不见的旧画布。
let canvasSeq = 0;

function resolveCanvas(info: any, canvasId: string) {
  const direct = info?.node ?? info;
  const asResult = () =>
    direct && typeof direct.getContext === 'function'
      ? { node: direct, width: info?.width, height: info?.height }
      : null;
  const g = globalThis as any;
  if (!g.document || typeof g.document.getElementById !== 'function') return asResult();

  const host = g.document.getElementById(canvasId);
  const el = host && typeof host.querySelector === 'function' ? host.querySelector('canvas') : null;
  if (el && typeof el.getContext === 'function') {
    const rect = typeof host.getBoundingClientRect === 'function' ? host.getBoundingClientRect() : null;
    return {
      node: el,
      width: (info && info.width) || (rect && Math.round(rect.width)) || 375,
      height: (info && info.height) || (rect && Math.round(rect.height)) || 500,
    };
  }
  return asResult();
}

// 谁是最近一次挂载的对局页：只有它有权在卸载时拆掉模块级单例引擎
let engineOwner: object | null = null;

const GamePage: React.FC = () => {
  const router = useRouter();
  const levelId = parseInt(router.params.level || '1', 10);

  const {
    status, currentWave, totalWaves, lives, maxLives, gold, score, kills,
    speed, isPaused, waveBonusGold,
    startGame, startWave, pauseGame, resumeGame, setSpeed,
    addGold, spendGold, loseLife, addKill, completeWave,
  } = useGameStore();

  const recordLevelComplete = usePlayerStore((s) => s.recordLevelComplete);

  const [selectedTowerType, setSelectedTowerType] = useState<string | null>(null);
  const [selectedPos, setSelectedPos] = useState<{ x: number; y: number } | null>(null);
  const [showTowerInfo, setShowTowerInfo] = useState(false);
  const [waveMsg, setWaveMsg] = useState('');
  const [skillCooldowns, setSkillCooldowns] = useState<Record<string, number>>({});
  const [passivePopup, setPassivePopup] = useState<number | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  // 画布贴上并 loadLevel 之后才允许开局：早于 attach 点"开始波次"，store 会把波次推进，
  // 而引擎那边 loadLevel 又清空了战场，这一局就再也等不到敌人、也出不了结算
  const [engineReady, setEngineReady] = useState(false);
  const savedRef = useRef(false);
  // 结算 effect 每次挂载都会先跑一遍，而 store 是模块级单例：这一次 render 的 status 很可能还是
  // 上一局的 won。这一趟必须跳过，否则"再玩一次/下一关"刚进来就会 recordLevelComplete + 800ms
  // 后被弹回结算页，等于没有第二局
  const skipStaleStatusRef = useRef(true);
  const canvasRectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const canvasIdRef = useRef('');
  if (!canvasIdRef.current) canvasIdRef.current = `towerCanvas-${++canvasSeq}`;
  const ownerRef = useRef({});
  // 画布只贴一次，所以鼠标回调必须走 ref 拿最新的暂停状态和落塔逻辑，不能被创建时的闭包冻住
  const isPausedRef = useRef(isPaused);
  const placeAtRef = useRef<(x: number, y: number) => void>(() => {});
  const levelConfig = getLevelConfig(levelId);

  const updateCanvasRect = useCallback(() => {
    const g = globalThis as any;
    const host = g.document && typeof g.document.getElementById === 'function'
      ? g.document.getElementById(canvasIdRef.current)
      : null;
    const rect = host && typeof host.getBoundingClientRect === 'function' ? host.getBoundingClientRect() : null;
    if (rect && rect.width > 0 && rect.height > 0) {
      canvasRectRef.current = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      return;
    }
    const query = Taro.createSelectorQuery();
    query
      .select(`#${canvasIdRef.current}`)
      .boundingClientRect()
      .exec((res) => {
        const r = res?.[0];
        if (r) {
          canvasRectRef.current = {
            left: r.left,
            top: r.top,
            width: r.width,
            height: r.height,
          };
        }
      });
  }, []);

  const initEngine = useCallback(() => {
    if (!levelConfig) return () => {};

    const id = canvasIdRef.current;
    const g = globalThis as any;
    let attached = false;
    let alive = true;
    let tries = 0;
    let host: any = null;
    let onPointerDown: ((e: any) => void) | null = null;

    // H5 桌面预览没有 touch 事件，鼠标点画布也得能建塔；触屏已由 onTouchEnd 处理，
    // pointerType 用来避免同一只手在混合设备上触发两次
    const bindMouse = () => {
      host = g.document && typeof g.document.getElementById === 'function'
        ? g.document.getElementById(id)
        : null;
      if (!host || typeof host.addEventListener !== 'function') return;
      onPointerDown = (e: any) => {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        if (isPausedRef.current) return;
        placeAtRef.current(e.clientX, e.clientY);
      };
      host.addEventListener('pointerdown', onPointerDown);
    };

    const setup = (src: any) => {
      // 只贴一次：重复 init/loadLevel 会清掉已建的塔，还会多挂一份鼠标监听
      if (attached) return true;
      if (!alive || !src) return false;

      const ready = gameEngine.init(src);
      if (!ready) return false;

      gameEngine.loadLevel(levelConfig);
      gameEngine.setSpeed(speed);

      gameEngine.onEnemyKilled = (enemy, reward) => {
        addGold(reward);
        addKill();
      };

      gameEngine.onEnemyReachedBase = (enemy) => {
        loseLife(enemy.damage);
      };

      gameEngine.onWaveComplete = (wave, bonus) => {
        setWaveMsg(`第 ${wave} 波清除！+${bonus} 阴钞`);
        setTimeout(() => setWaveMsg(''), 2500);
        completeWave(bonus);
      };

      gameEngine.onPassiveGold = (amount) => {
        addGold(amount);
        setPassivePopup(amount);
        setTimeout(() => setPassivePopup(null), 600);
      };

      attached = true;
      bindMouse();
      updateCanvasRect();
      setEngineReady(true);

      return gameEngine.start();
    };

    const queryOnce = () => {
      const query = Taro.createSelectorQuery();
      query
        .select(`#${id}`)
        .fields({ node: true, size: true })
        .exec((res) => setup(resolveCanvas(res?.[0], id)));
    };

    // 画布可能比第一次查询更晚出现，所以重试；后台标签页没有 rAF，只能靠定时器驱动
    const tick = () => {
      if (!alive || attached || ++tries > 60) return;
      if (g.document) {
        if (setup(resolveCanvas(null, id))) return;
        setTimeout(tick, 50);
      } else {
        queryOnce();
        setTimeout(tick, 100);
      }
    };

    queryOnce();
    tick();

    return () => {
      alive = false;
      if (host && onPointerDown && typeof host.removeEventListener === 'function') {
        host.removeEventListener('pointerdown', onPointerDown);
      }
    };
  }, [levelConfig, speed, updateCanvasRect]);

  useEffect(() => {
    savedRef.current = false;
    skipStaleStatusRef.current = true;
    setEngineReady(false);
    if (levelConfig) {
      startGame(levelId);
    }

    // Show tutorial on first visit
    const tutorialSeen = Taro.getStorageSync('tower_defense_tutorial_seen');
    if (!tutorialSeen) {
      setShowTutorial(true);
    }

    // H5 会把这个页面实例留在 DOM 里，重开一局时旧实例的卸载可能晚于新实例的挂载，
    // 所以只有当前持有者才允许拆引擎
    engineOwner = ownerRef.current;
    const dispose = initEngine();

    // Update canvas rect on resize
    const handleResize = () => updateCanvasRect();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleResize);
    }

    return () => {
      dispose();
      if (engineOwner === ownerRef.current) {
        engineOwner = null;
        gameEngine.destroy();
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleResize);
      }
    };
  }, [levelId]);

  useEffect(() => {
    gameEngine.setSpeed(speed);
  }, [speed]);

  useEffect(() => {
    // 挂载这一趟的 status 属于上一局，先消费掉再判断
    if (skipStaleStatusRef.current) {
      skipStaleStatusRef.current = false;
      return;
    }
    if (status === 'won' || status === 'lost') {
      if (savedRef.current) return;
      savedRef.current = true;
      const result = useGameStore.getState().getResult();
      if (result && result.result === 'win') {
        recordLevelComplete(levelId, result.stars, result.score, result.kills);
      }
      setTimeout(() => {
        Taro.redirectTo({ url: `/pages/result/index?level=${levelId}` });
      }, 800);
    }
  }, [status, levelId]);

  useEffect(() => {
    if (status !== 'playing') return;
    const timer = setInterval(() => {
      setSkillCooldowns((prev) => {
        const next = { ...prev };
        let changed = false;
        Object.keys(next).forEach((k) => {
          if (next[k] > 0) {
            next[k] = Math.max(0, next[k] - 0.5);
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 500);
    return () => clearInterval(timer);
  }, [status]);

  const getTouchGridPos = useCallback((clientX: number, clientY: number) => {
    // H5 直接量当前 rect：宽屏预览会随窗口重排，attach 时缓存的 rect 早就不是现在这块画布了
    if ((globalThis as any).document) updateCanvasRect();
    const rect = canvasRectRef.current;
    if (!rect) return null;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    return gameEngine.getGridPosition(x, y);
  }, [updateCanvasRect]);

  const placeAt = (clientX: number, clientY: number) => {
    if (isPaused) return;

    const gridPos = getTouchGridPos(clientX, clientY);
    if (!gridPos) return;

    const tower = gameEngine.getTowerAt(gridPos);
    if (tower) {
      setSelectedPos(gridPos);
      setShowTowerInfo(true);
      setSelectedTowerType(null);
      gameEngine.setSelectedTower(tower.id);
      gameEngine.setPreview(null, null);
    } else if (selectedTowerType) {
      const type = getTowerType(selectedTowerType);
      if (!type) return;
      if (!gameEngine.canBuild(gridPos)) {
        Taro.showToast({ title: '此处不可建造', icon: 'none' });
        return;
      }
      if (!spendGold(type.baseCost)) {
        Taro.showToast({ title: '阴钞不足', icon: 'none' });
        return;
      }
      gameEngine.placeTower(gridPos, selectedTowerType);
      useGameStore.setState((s) => ({ towersPlaced: s.towersPlaced + 1 }));
    } else {
      setShowTowerInfo(false);
      gameEngine.setSelectedTower(null);
    }
  };

  useEffect(() => {
    isPausedRef.current = isPaused;
    placeAtRef.current = placeAt;
  });

  // 小程序的 canvas 触摸事件除 clientX/clientY 还给了画布内坐标 x/y，H5 只有前者；
  // Taro 的类型声明只写了 x/y，所以这里按运行时结构取值，不跟类型定义较劲
  const touchToClientXY = (t: any) => {
    if (!t) return null;
    if (Number.isFinite(t.clientX) && Number.isFinite(t.clientY)) return { x: t.clientX, y: t.clientY };
    if (Number.isFinite(t.x) && Number.isFinite(t.y)) {
      const rect = canvasRectRef.current;
      return { x: t.x + (rect?.left || 0), y: t.y + (rect?.top || 0) };
    }
    return null;
  };

  const handleTouch = (e: any) => {
    const p = touchToClientXY(e?.touches?.[0] || e?.changedTouches?.[0]);
    if (!p) return;
    placeAt(p.x, p.y);
  };

  const handleTouchMove = (e: any) => {
    if (!selectedTowerType) return;
    const p = touchToClientXY(e?.touches?.[0]);
    if (!p) return;
    gameEngine.setPreview(getTouchGridPos(p.x, p.y), selectedTowerType);
  };

  const handleTowerSelect = (towerId: string) => {
    if (isPaused) return;
    const next = towerId === selectedTowerType ? null : towerId;
    setSelectedTowerType(next);
    setShowTowerInfo(false);
    gameEngine.setSelectedTower(null);
    gameEngine.setPreview(null, next);
  };

  const handleUpgrade = () => {
    if (!selectedPos) return;
    const tower = gameEngine.getTowerAt(selectedPos);
    if (!tower || tower.level >= 3) return;
    const type = getTowerType(tower.type);
    if (!type) return;
    const cost = calculateUpgradeCost(type, tower.level);
    if (spendGold(cost)) gameEngine.upgradeTower(tower.id);
  };

  const handleSell = () => {
    if (!selectedPos) return;
    const tower = gameEngine.getTowerAt(selectedPos);
    if (!tower) return;
    const type = getTowerType(tower.type);
    if (!type) return;
    addGold(calculateSellPrice(type, tower.level));
    gameEngine.sellTower(tower.id);
    setShowTowerInfo(false);
    setSelectedPos(null);
  };

  const waveLockRef = useRef(false);
  const handleStartWave = () => {
    if (waveLockRef.current) return;
    const state = useGameStore.getState();
    if (state.status !== 'preparing') return;
    waveLockRef.current = true;
    const waveIndex = state.currentWave;
    startWave();
    gameEngine.startWave(waveIndex);
    setTimeout(() => { waveLockRef.current = false; }, 300);
  };

  const handlePause = () => {
    if (isPaused) {
      resumeGame();
      gameEngine.resume();
    } else {
      pauseGame();
      gameEngine.pause();
    }
  };

  const handleSpeed = () => {
    const next = speed >= 2 ? 1 : 2;
    setSpeed(next);
  };

  const handleSkill = (skillId: string, cooldown: number) => {
    if (isPaused) return;
    if ((skillCooldowns[skillId] || 0) > 0) return;
    if (gameEngine.useSkill(skillId)) {
      setSkillCooldowns((prev) => ({ ...prev, [skillId]: cooldown }));
    }
  };

  const handleTutorialClose = () => {
    setShowTutorial(false);
    Taro.setStorageSync('tower_defense_tutorial_seen', true);
  };

  const handleShowHelp = () => {
    setShowTutorial(true);
  };

  const selectedTower = selectedPos ? gameEngine.getTowerAt(selectedPos) : undefined;
  const selectedTowerDef = selectedTower ? getTowerType(selectedTower.type) : null;
  const upgradeCost = selectedTower && selectedTowerDef
    ? calculateUpgradeCost(selectedTowerDef, selectedTower.level)
    : 0;

  return (
    <View className={styles.container}>
      <View className={styles.hud}>
        <View className={styles.hudRow}>
          <View className={styles.hudItem}>
            <Text className={styles.hudIcon}>💵</Text>
            <Text className={styles.hudValue}>{gold}</Text>
          </View>
          <View className={styles.hudItem}>
            <Text className={styles.hudIcon}>❤️</Text>
            <Text className={styles.hudValue}>{lives}/{maxLives}</Text>
          </View>
          <View className={styles.hudItem}>
            <Text className={styles.hudIcon}>🌊</Text>
            <Text className={styles.hudValue}>{currentWave}/{totalWaves}</Text>
          </View>
          <View className={styles.helpBtn} onClick={handleShowHelp}>
            <Text className={styles.helpBtnText}>?</Text>
          </View>
        </View>
        <View className={styles.hudSub}>
          <Text className={styles.levelTag}>{levelConfig?.chapter} · {levelConfig?.name}</Text>
          <Text className={styles.scoreTag}>击杀 {kills} · 得分 {score}</Text>
        </View>
      </View>

      <View className={styles.canvasWrap}>
        <Canvas
          id={canvasIdRef.current}
          type="2d"
          className={styles.gameCanvas}
          onTouchEnd={handleTouch}
          onTouchMove={handleTouchMove}
        />

        {waveMsg && (
          <View className={styles.waveBanner}>
            <Text className={styles.waveBannerText}>{waveMsg}</Text>
          </View>
        )}

        {passivePopup !== null && (
          <View className={styles.goldPopup}>
            <Text>+{passivePopup} 阴钞/秒</Text>
          </View>
        )}

        <View className={styles.controlButtons}>
          <View className={styles.controlBtn} onClick={handlePause}>
            <Text>{isPaused ? '▶️' : '⏸️'}</Text>
          </View>
          <View className={styles.controlBtn} onClick={handleSpeed}>
            <Text className={styles.speedText}>{speed}x</Text>
          </View>
        </View>
      </View>

      <View className={styles.skillBar}>
        {SKILLS.map((skill) => {
          const cd = skillCooldowns[skill.id] || 0;
          return (
            <View
              key={skill.id}
              className={`${styles.skillBtn} ${cd > 0 ? styles.skillCooldown : ''}`}
              onClick={() => handleSkill(skill.id, skill.cooldown)}
            >
              <Text className={styles.skillEmoji}>{skill.emoji}</Text>
              <Text className={styles.skillName}>{skill.name}</Text>
              {cd > 0 && <Text className={styles.cdText}>{Math.ceil(cd)}s</Text>}
            </View>
          );
        })}
      </View>

      {status === 'preparing' && engineReady && (
        <View className={styles.startWaveBtn} onClick={handleStartWave}>
          <Text className={styles.startWaveBtnText}>
            {currentWave === 0 ? '开始第 1 波' : `开始第 ${currentWave + 1} 波`}
          </Text>
          {waveBonusGold > 0 && (
            <Text className={styles.bonusHint}>上波奖励 +{waveBonusGold}</Text>
          )}
        </View>
      )}

      <View className={styles.towerPanel}>
        {TOWER_TYPES.map((tower) => (
          <View
            key={tower.id}
            className={`${styles.towerButton} ${selectedTowerType === tower.id ? styles.selected : ''} ${gold < tower.baseCost ? styles.disabled : ''}`}
            onClick={() => handleTowerSelect(tower.id)}
          >
            <Text className={styles.towerEmoji}>{tower.emoji}</Text>
            <Text className={styles.towerName}>{tower.name}</Text>
            <Text className={styles.towerCost}>{tower.baseCost}</Text>
          </View>
        ))}
      </View>

      {showTowerInfo && selectedTower && (
        <View className={styles.towerInfoPanel}>
          <View className={styles.towerInfoHeader}>
            <Text className={styles.towerInfoTitle}>
              {getTowerType(selectedTower.type)?.name} Lv{selectedTower.level}
            </Text>
            <Text className={styles.closeBtn} onClick={() => setShowTowerInfo(false)}>✕</Text>
          </View>
          <View className={styles.towerInfoContent}>
            <Text>伤害 {selectedTower.damage} · 射程 {selectedTower.range.toFixed(1)}</Text>
            <Text>攻速 {selectedTower.attackSpeed.toFixed(1)}/s</Text>
            {selectedTower.gateBonus > 1 && (
              <Text className={styles.gateBonus}>法阵增幅 ×{selectedTower.gateBonus}</Text>
            )}
          </View>
          <View className={styles.towerInfoActions}>
            {selectedTower.level < 3 && (
              <View
                className={`${styles.upgradeBtn} ${gold < upgradeCost ? styles.disabled : ''}`}
                onClick={handleUpgrade}
              >
                <Text>升级 {upgradeCost}</Text>
              </View>
            )}
            <View className={styles.sellBtn} onClick={handleSell}>
              <Text>出售</Text>
            </View>
          </View>
        </View>
      )}

      {showTutorial && (
        <View className={styles.tutorialOverlay} onClick={handleTutorialClose}>
          <View className={styles.tutorialCard} onClick={(e) => e.stopPropagation()}>
            <Text className={styles.tutorialTitle}>阴镇守塔 · 操作指南</Text>
            <View className={styles.tutorialContent}>
              <View className={styles.tutorialStep}>
                <Text className={styles.tutorialStepNum}>1</Text>
                <View className={styles.tutorialStepText}>
                  <Text className={styles.tutorialStepTitle}>选择法器</Text>
                  <Text className={styles.tutorialStepDesc}>点击底部塔面板选择要建造的塔</Text>
                </View>
              </View>
              <View className={styles.tutorialStep}>
                <Text className={styles.tutorialStepNum}>2</Text>
                <View className={styles.tutorialStepText}>
                  <Text className={styles.tutorialStepTitle}>建造防御塔</Text>
                  <Text className={styles.tutorialStepDesc}>点击绿色可建造格子放置塔</Text>
                </View>
              </View>
              <View className={styles.tutorialStep}>
                <Text className={styles.tutorialStepNum}>3</Text>
                <View className={styles.tutorialStepText}>
                  <Text className={styles.tutorialStepTitle}>开始战斗</Text>
                  <Text className={styles.tutorialStepDesc}>点击「开始波次」迎击敌人</Text>
                </View>
              </View>
              <View className={styles.tutorialStep}>
                <Text className={styles.tutorialStepNum}>4</Text>
                <View className={styles.tutorialStepText}>
                  <Text className={styles.tutorialStepTitle}>升级与出售</Text>
                  <Text className={styles.tutorialStepDesc}>点击已建塔可升级或出售</Text>
                </View>
              </View>
              <View className={styles.tutorialStep}>
                <Text className={styles.tutorialStepNum}>5</Text>
                <View className={styles.tutorialStepText}>
                  <Text className={styles.tutorialStepTitle}>释放道法</Text>
                  <Text className={styles.tutorialStepDesc}>点击技能栏释放强力道法</Text>
                </View>
              </View>
            </View>
            <View className={styles.tutorialCloseBtn} onClick={handleTutorialClose}>
              <Text className={styles.tutorialCloseBtnText}>知道了</Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

export default GamePage;
