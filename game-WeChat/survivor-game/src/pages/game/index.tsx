import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, Canvas, ITouchEvent } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useGameStore } from '../../store/gameStore';
import { usePlayerStore } from '../../store/playerStore';
import { gameEngine } from '../../engine/GameEngine';
import { getStageConfig } from '../../config/stages';
import { getRandomSkills } from '../../config/skills';
import { getChallengeConfig } from '../../config/challenges';
import { buildCombatLoadout } from '../../utils/combatStats';
import { SkillConfig, GameStatus, PowerUpConfig, Weapon } from '../../types/game';
import { getWeaponConfig, getRarityColor } from '../../config/weapons';
import styles from './index.module.scss';

interface MouseEventLike {
  clientX: number;
  clientY: number;
  button?: number;
  preventDefault: () => void;
}

const HUD_EXP_TOP = 48;
const HUD_WAVE_TOP = 68;
const HUD_BOTTOM = 100;

// H5 桌面浏览器上 100vw 会把战场拉成 1100+ px 的横条，怪物密度和走位距离都变形。
// scss 里写 max-width 会被 pxtransform 换成 rem（430px→11.47rem，基准只有 18px），
// 所以限宽必须走内联样式用真实像素；手机宽度本来就不超过 430，不受影响
const ARENA_STYLE: React.CSSProperties = { maxWidth: 430, marginLeft: 'auto', marginRight: 'auto' };

const getSafeTop = (): number => {
  try {
    const info = Taro.getSystemInfoSync() as any;
    const top = info?.safeArea?.top;
    if (Number.isFinite(top) && top > 0) return top;
    if (Number.isFinite(info?.statusBarHeight)) return info.statusBarHeight;
  } catch {
    // fall back to no inset
  }
  return 0;
};

const getNextStageId = (stageId: string): string | null => {
  const parts = stageId.split('-');
  if (parts.length !== 2) return null;
  const index = parseInt(parts[1], 10);
  if (Number.isNaN(index)) return null;
  const next = `${parts[0]}-${String(index + 1).padStart(2, '0')}`;
  return getStageConfig(next) ? next : null;
};

// H5 里 <Canvas type="2d"> 渲染的是 <taro-canvas-core>，真正能 getContext 的内层 <canvas>
// 由组件在下一帧才创建，异步查询很可能拿到空；id 按页面实例递增，因为 Taro 会把上一个对局页
// 留在 DOM 里，写死同一个 id 时 getElementById 会取到那块看不见的旧画布
let canvasSeq = 0;

function resolveCanvas(info: any, canvasId: string) {
  const direct = info?.node ?? info;
  const g = globalThis as any;
  if (!g.document) {
    return direct && typeof direct.getContext === 'function' ? direct : null;
  }
  const host = g.document.getElementById(canvasId);
  const el = host && typeof host.querySelector === 'function' ? host.querySelector('canvas') : null;
  if (el && typeof el.getContext === 'function') {
    return { node: el, width: info?.width, height: info?.height };
  }
  return direct && typeof direct.getContext === 'function' ? direct : null;
}

const GamePage: React.FC = () => {
  const router = useRouter();
  const stageId = router.params.stage || '1-01';
  const challengeId = router.params.challenge;

  const {
    status, currentWave, kills, score, isPaused,
    setStatus, addKill, addScore, startGame, startWave, pauseGame, resumeGame,
  } = useGameStore();

  const [showLevelUp, setShowLevelUp] = useState(false);
  const [levelUpSkills, setLevelUpSkills] = useState<SkillConfig[]>([]);
  const [powerUpChoices, setPowerUpChoices] = useState<PowerUpConfig[]>([]);
  const [joystickStart, setJoystickStart] = useState<{ x: number; y: number } | null>(null);
  const [joystickPos, setJoystickPos] = useState<{ x: number; y: number } | null>(null);
  const [playerHp, setPlayerHp] = useState(100);
  const [playerMaxHp, setPlayerMaxHp] = useState(100);
  const [playerExp, setPlayerExp] = useState(0);
  const [playerExpToNext, setPlayerExpToNext] = useState(100);
  const [playerLevel, setPlayerLevel] = useState(1);
  const [gameTime, setGameTime] = useState(0);
  const [waveCountdown, setWaveCountdown] = useState(0);
  const [bossName, setBossName] = useState('');
  const [showBossAlert, setShowBossAlert] = useState(false);
  const [powerUpNotification, setPowerUpNotification] = useState<PowerUpConfig | null>(null);
  const [playerWeapons, setPlayerWeapons] = useState<Weapon[]>([]);
  const [currentWeaponIndex, setCurrentWeaponIndex] = useState(0);
  const [goldPopup, setGoldPopup] = useState<{ amount: number; total: number } | null>(null);
  const timerRef = useRef<any>(null);
  const savedRef = useRef(false);
  const endedRef = useRef(false);
  const joystickOriginRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);
  const bossAlertTimerRef = useRef<any>(null);
  const powerUpTimerRef = useRef<any>(null);
  const goldPopupTimerRef = useRef<any>(null);
  const [safeTop] = useState(getSafeTop);
  // 重玩靠重新走一遍开局 effect：redirectTo 同一个 stage 在 H5 的 hash 路由上是同一个
  // hash，不触发路由变化，点了只会原地不动
  const [runNonce, setRunNonce] = useState(0);
  const canvasIdRef = useRef('');
  if (!canvasIdRef.current) canvasIdRef.current = `survivorCanvas-${++canvasSeq}`;

  const getEconomyBonus = usePlayerStore((s) => s.getEconomyBonus);
  const upgradeLevels = usePlayerStore((s) => s.upgradeLevels);
  const equippedSkin = usePlayerStore((s) => s.equippedSkin);
  const completeStage = usePlayerStore((s) => s.completeStage);
  const completeChallenge = usePlayerStore((s) => s.completeChallenge);
  const addGold = usePlayerStore((s) => s.addGold);

  const challengeConfig = challengeId ? getChallengeConfig(challengeId) : undefined;
  const stageConfig = getStageConfig(stageId);
  const isEndless = stageId === 'endless' || challengeConfig?.type === 'endless';
  const maxWaves = isEndless ? null : (stageConfig?.waves.length || 0);
  const nextStageId = getNextStageId(stageId);
  const safeTopStyle = (offset: number) => (safeTop > 0 ? { top: safeTop + offset } : undefined);

  useEffect(() => {
    savedRef.current = false;
    endedRef.current = false;
    if (stageConfig) {
      startGame(stageId);
      const loadout = buildCombatLoadout(upgradeLevels, equippedSkin);
      gameEngine.startGame(stageConfig, {
        loadout: loadout.stats,
        hpRegen: loadout.hpRegen,
        skinId: loadout.skinId,
        challenge: challengeConfig,
      });

      const { goldFind, expBoost } = getEconomyBonus();
      gameEngine.setGoldFindBonus(goldFind);
      gameEngine.setExpBoostBonus(expBoost);
      gameEngine.setTopInset(safeTop + HUD_BOTTOM);

      gameEngine.onStatusChange = (s: GameStatus) => {
        if (s === 'won' || s === 'lost') endedRef.current = true;
        setStatus(s);
        if (s === 'paused') {
          pauseGame();
        } else if (s === 'playing') {
          resumeGame();
          setShowLevelUp(false);
          setPowerUpChoices([]);
        } else if (s === 'levelup' || s === 'pickup') {
          // Selection overlays pause combat but are not manual pause
          resumeGame();
        }
      };

      gameEngine.onLevelUp = () => {
        const player = gameEngine.getPlayer();
        setLevelUpSkills(getRandomSkills(3, player?.skills || []));
        setShowLevelUp(true);
      };

      gameEngine.onLootChoice = (choices: PowerUpConfig[]) => {
        setPowerUpChoices(choices);
      };

      gameEngine.onEnemyKilled = () => {
        addKill();
        addScore(10);
      };

      gameEngine.onWaveComplete = (w: number) => {
        // wave completed
      };

      gameEngine.onExpChange = (exp, expToNext, level) => {
        setPlayerExp(exp);
        setPlayerExpToNext(expToNext);
        setPlayerLevel(level);
      };

      gameEngine.onHpChange = (hp, maxHp) => {
        setPlayerHp(hp);
        setPlayerMaxHp(maxHp);
      };

      gameEngine.onBossAppear = (name) => {
        setBossName(name);
        setShowBossAlert(true);
        if (bossAlertTimerRef.current) clearTimeout(bossAlertTimerRef.current);
        bossAlertTimerRef.current = setTimeout(() => setShowBossAlert(false), 3000);
      };

      gameEngine.onPowerUp = (pu) => {
        setPowerUpNotification(pu);
        if (powerUpTimerRef.current) clearTimeout(powerUpTimerRef.current);
        powerUpTimerRef.current = setTimeout(() => setPowerUpNotification(null), 2000);
      };

      gameEngine.onWaveCountdown = (sec) => {
        setWaveCountdown(sec);
      };

      gameEngine.onWeaponChange = (weapons, currentIndex) => {
        setPlayerWeapons([...weapons]);
        setCurrentWeaponIndex(currentIndex);
      };

      gameEngine.onGoldEarned = (amount, total) => {
        setGoldPopup({ amount, total });
        if (goldPopupTimerRef.current) clearTimeout(goldPopupTimerRef.current);
        goldPopupTimerRef.current = setTimeout(() => setGoldPopup(null), 1000);
      };

      // Initialize weapon state
      const player = gameEngine.getPlayer();
      if (player) {
        setPlayerWeapons([...player.weapons]);
        setCurrentWeaponIndex(player.currentWeaponIndex);
        setPlayerHp(player.health);
        setPlayerMaxHp(player.maxHealth);
        setPlayerExp(player.exp);
        setPlayerExpToNext(player.expToNext);
        setPlayerLevel(player.level);
      }
      setGameTime(0);
      setShowLevelUp(false);
      setPowerUpChoices([]);
    }

    return () => {
      gameEngine.destroy();
      if (timerRef.current) clearInterval(timerRef.current);
      if (bossAlertTimerRef.current) clearTimeout(bossAlertTimerRef.current);
      if (powerUpTimerRef.current) clearTimeout(powerUpTimerRef.current);
      if (goldPopupTimerRef.current) clearTimeout(goldPopupTimerRef.current);
    };
  }, [stageId, challengeId, runNonce]);

  const saveGameResult = useCallback((resultStatus: 'won' | 'lost') => {
    if (savedRef.current) return;
    savedRef.current = true;

    // 以引擎为准：最后一箱金币和死亡是同一帧报的，此时 sessionGold 这个 state 还停在旧值，
    // 用 state 结算会少给一截
    const earned = gameEngine.getSessionGold();
    if (earned > 0) {
      addGold(earned);
    }

    if (resultStatus === 'won') {
      if (challengeId && challengeConfig) {
        completeChallenge(challengeId, score, kills);
      } else if (stageId !== 'endless') {
        let stars = 1;
        if (kills >= 50) stars = 2;
        if (kills >= 100) stars = 3;
        completeStage(stageId, stars, score, kills);
      }
    }
  }, [challengeId, challengeConfig, stageId, score, kills, addGold, completeChallenge, completeStage]);

  useEffect(() => {
    if (status !== 'won' && status !== 'lost') return;
    // store 和引擎都是模块级单例：重玩/下一关挂上新实例时，第一次 render 拿到的 status
    // 还是上一局的 won，直接结算会把新 stage 记成通关、白送星星。只认本局引擎报过的终局
    if (!endedRef.current) return;
    saveGameResult(status);
  }, [status, saveGameResult]);

  // game time counter
  useEffect(() => {
    if (status === 'playing') {
      timerRef.current = setInterval(() => setGameTime(Math.floor(gameEngine.getElapsed())), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [status]);

  const initCanvas = useCallback(() => {
    const id = canvasIdRef.current;
    const g = globalThis as any;
    let attached = false;
    let tries = 0;

    const attach = (info?: any) => {
      if (attached) return true;
      const src = resolveCanvas(info, id);
      if (!src) return false;
      attached = true;
      gameEngine.init(src);
      gameEngine.resume();
      return true;
    };

    const queryOnce = () => {
      const query = Taro.createSelectorQuery();
      query
        .select(`#${id}`)
        .fields({ node: true, size: true })
        .exec((res) => attach(res?.[0]));
    };

    const tick = () => {
      if (attached || ++tries > 40) return;
      if (g.document) {
        if (attach()) return;
        setTimeout(tick, 50);
      } else {
        queryOnce();
        setTimeout(tick, 100);
      }
    };

    queryOnce();
    tick();
    // 卸载后停止重试：attach 会重排画布，页面已经不在了
    return () => { attached = true; };
  }, []);

  useEffect(() => initCanvas(), [initCanvas]);

  // 战场被限宽居中后不再是贴着窗口左边缘，clientX 要减掉这段偏移才对得上摇杆原点；
  // 小程序里画布本来就贴左，取不到 document 时按 0 处理
  const arenaLeft = useCallback((): number => {
    const g = globalThis as any;
    if (!g.document || typeof g.document.getElementById !== 'function') return 0;
    const host = g.document.getElementById(canvasIdRef.current);
    const rect = host && typeof host.getBoundingClientRect === 'function' ? host.getBoundingClientRect() : null;
    return rect && Number.isFinite(rect.left) ? rect.left : 0;
  }, []);

  const applyJoystick = useCallback((clientX: number, clientY: number) => {
    const origin = joystickOriginRef.current;
    if (!origin) return;

    const dx = clientX - arenaLeft() - origin.x;
    const dy = clientY - origin.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxDist = 60;
    const clampedDist = Math.min(dist, maxDist);
    const angle = Math.atan2(dy, dx);
    const normX = (Math.cos(angle) * clampedDist) / maxDist;
    const normY = (Math.sin(angle) * clampedDist) / maxDist;

    setJoystickStart(origin);
    setJoystickPos({
      x: origin.x + Math.cos(angle) * clampedDist,
      y: origin.y + Math.sin(angle) * clampedDist,
    });
    gameEngine.setJoystick({ x: normX, y: normY });
  }, [arenaLeft]);

  const startJoystick = useCallback((clientX: number, clientY: number) => {
    const origin = { x: clientX - arenaLeft(), y: clientY };
    joystickOriginRef.current = origin;
    isDraggingRef.current = true;
    setJoystickStart(origin);
    setJoystickPos(origin);
    gameEngine.setJoystick({ x: 0, y: 0 });
  }, [arenaLeft]);

  const endJoystick = useCallback(() => {
    joystickOriginRef.current = null;
    isDraggingRef.current = false;
    setJoystickStart(null);
    setJoystickPos(null);
    gameEngine.setJoystick({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const onMouseMove = (e: MouseEventLike) => {
      if (!isDraggingRef.current) return;
      e.preventDefault();
      applyJoystick(e.clientX, e.clientY);
    };
    const onMouseUp = () => endJoystick();

    const g = globalThis as any;
    if (typeof g.addEventListener !== 'function') return;
    g.addEventListener('mousemove', onMouseMove);
    g.addEventListener('mouseup', onMouseUp);
    return () => {
      g.removeEventListener('mousemove', onMouseMove);
      g.removeEventListener('mouseup', onMouseUp);
    };
  }, [applyJoystick, endJoystick]);

  const handleTouchStart = useCallback((e: ITouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    startJoystick(touch.clientX, touch.clientY);
  }, [startJoystick]);

  const handleTouchMove = useCallback((e: ITouchEvent) => {
    if (!joystickOriginRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    applyJoystick(touch.clientX, touch.clientY);
  }, [applyJoystick]);

  const handleTouchEnd = useCallback(() => {
    endJoystick();
  }, [endJoystick]);

  const handleMouseDown = useCallback((e: MouseEventLike) => {
    if (e.button != null && e.button !== 0) return;
    startJoystick(e.clientX, e.clientY);
  }, [startJoystick]);

  const handleSkillSelect = useCallback((skill: SkillConfig) => {
    setShowLevelUp(false);
    const player = gameEngine.getPlayer();
    const existing = player?.skills.find(s => s.skillId === skill.id);
    const newLevel = (existing?.level || 0) + 1;
    const levelValue = skill.levelDescs && skill.levelDescs[newLevel - 1]
      ? skill.levelDescs[newLevel - 1].value
      : skill.value;
    gameEngine.applySkill(skill.id, levelValue, skill.type, newLevel);
    gameEngine.resumeFromSelection();
  }, []);

  const handlePowerUpSelect = useCallback((powerUp: PowerUpConfig) => {
    setPowerUpChoices([]);
    gameEngine.applyLootChoice(powerUp);
  }, []);

  const handleStartWave = useCallback(() => {
    const s = gameEngine.getStatus();
    if (s === 'preparing') {
      startWave();
      gameEngine.startWave();
    }
  }, []);

  const handlePause = useCallback(() => {
    if (status === 'levelup' || status === 'pickup') return;
    if (isPaused) {
      gameEngine.resume();
      resumeGame();
    } else {
      gameEngine.pause();
      pauseGame();
    }
  }, [isPaused, pauseGame, resumeGame, status]);

  const isSelectionActive = status === 'levelup' || status === 'pickup';

  const handleWeaponSwitch = useCallback((index: number) => {
    gameEngine.switchWeapon(index);
  }, []);

  const handleBack = useCallback(() => {
    if (status === 'won' || status === 'lost') {
      saveGameResult(status);
    } else {
      const accrued = gameEngine.getSessionGold();
      if (accrued > 0) addGold(accrued);
    }
    gameEngine.destroy();
    Taro.navigateBack();
  }, [status, saveGameResult, addGold]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (!stageConfig) {
    return (
      <View className={styles.container} style={ARENA_STYLE}>
        <View className={styles.overlay}>
          <View className={styles.pausePanel}>
            <Text className={styles.pauseTitle}>关卡不存在</Text>
            <View className={styles.pauseBtn} onClick={() => Taro.navigateBack()}>
              <Text className={styles.pauseBtnText}>返回</Text>
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View className={styles.container} style={ARENA_STYLE}>
      {/* HUD - Top */}
      <View className={styles.hud} style={safeTopStyle(0)}>
        <View className={styles.hpSection}>
          <Text className={styles.hpIcon}>❤️</Text>
          <View className={styles.hpBarBg}>
            <View className={styles.hpBarFill} style={{ width: `${(playerHp / playerMaxHp) * 100}%` }} />
          </View>
          <Text className={styles.hpText}>{Math.max(0, Math.ceil(playerHp))}/{playerMaxHp}</Text>
        </View>

        <View className={styles.hudCenter}>
          <Text className={styles.levelText}>Lv.{playerLevel}</Text>
          <Text className={styles.timeText}>{formatTime(gameTime)}</Text>
        </View>

        <View className={styles.hudRight}>
          <Text className={styles.scoreLabel}>分数</Text>
          <Text className={styles.scoreValue}>{score}</Text>
        </View>
      </View>

      {/* EXP Bar */}
      <View className={styles.expBarBg} style={safeTopStyle(HUD_EXP_TOP)}>
        <View className={styles.expBarFill} style={{ width: `${(playerExp / playerExpToNext) * 100}%` }} />
        <Text className={styles.expText}>EXP {playerExp}/{playerExpToNext}</Text>
      </View>

      {/* Wave Info */}
      <View className={styles.waveInfo} style={safeTopStyle(HUD_WAVE_TOP)}>
        <Text className={styles.waveText}>
          波次 {currentWave}/{isEndless ? '∞' : maxWaves}
        </Text>
        {challengeConfig && (
          <Text className={styles.challengeTag}>{challengeConfig.icon} {challengeConfig.name}</Text>
        )}
        <Text className={styles.goldText}>💰 {gameEngine.getSessionGold()}</Text>
        <Text className={styles.killText}>击杀 {kills}</Text>
      </View>

      {/* Gold Popup */}
      {goldPopup && (
        <View className={styles.goldPopup} style={{ top: safeTop + HUD_BOTTOM }}>
          <Text className={styles.goldPopupText}>+{goldPopup.amount} 💰</Text>
        </View>
      )}

      {/* Weapon HUD */}
      <View className={styles.weaponHud}>
        {playerWeapons.map((weapon, index) => {
          const cfg = getWeaponConfig(weapon.configId);
          const isActive = index === currentWeaponIndex;
          return (
            <View
              key={weapon.configId}
              className={`${styles.weaponSlot} ${isActive ? styles.weaponSlotActive : ''}`}
              onClick={() => handleWeaponSwitch(index)}
              style={{ borderColor: isActive ? getRarityColor(cfg?.rarity || 'N') : 'rgba(255,255,255,0.2)' }}
            >
              <Text className={styles.weaponIcon}>{cfg?.icon || '🔫'}</Text>
              <Text className={styles.weaponName} style={{ color: getRarityColor(cfg?.rarity || 'N') }}>
                {cfg?.name || '未知'}
              </Text>
              <Text className={styles.weaponLevel}>Lv.{weapon.level}</Text>
            </View>
          );
        })}
      </View>

      {/* Canvas */}
      <Canvas
        id={canvasIdRef.current}
        type="2d"
        className={styles.gameCanvas}
      />

      {/* Input layer: touch (mobile) + mouse drag (H5 desktop) */}
      {!isSelectionActive && status !== 'paused' && (
        <View
          className={styles.inputLayer}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          {...({ onMouseDown: handleMouseDown } as any)}
        />
      )}

      {/* Joystick */}
      {joystickStart && joystickPos && (
        <View className={styles.joystickBase} style={{ left: joystickStart.x - 40, top: joystickStart.y - 40 }}>
          <View className={styles.joystickThumb} style={{ left: joystickPos.x - joystickStart.x + 25, top: joystickPos.y - joystickStart.y + 25 }} />
        </View>
      )}

      {/* Controls */}
      <View className={styles.controls} style={{ top: safeTop + 90 }}>
        <View className={styles.ctrlBtn} onClick={handlePause}>
          <Text>{isPaused ? '▶' : '⏸'}</Text>
        </View>
        <View className={styles.ctrlBtn} onClick={handleBack}>
          <Text>✕</Text>
        </View>
      </View>

      {/* Wave Countdown */}
      {status === 'countdown' && (
        <View className={styles.countdownOverlay}>
          <Text className={styles.countdownNumber}>{waveCountdown}</Text>
          <Text className={styles.countdownText}>下一波即将来袭</Text>
        </View>
      )}

      {/* Start Wave */}
      {status === 'preparing' && (
        <View className={styles.startBtn} onClick={handleStartWave}>
          <Text className={styles.startBtnText}>{currentWave === 0 ? '开始战斗' : '下一波'}</Text>
        </View>
      )}

      {/* Boss Alert */}
      {showBossAlert && (
        <View className={styles.bossAlert}>
          <Text className={styles.bossAlertIcon}>⚠️</Text>
          <Text className={styles.bossAlertText}>{bossName} 出现了！</Text>
        </View>
      )}

      {/* Power-Up Notification */}
      {powerUpNotification && (
        <View className={styles.powerUpNotif}>
          <Text className={styles.powerUpNotifIcon}>{powerUpNotification.icon}</Text>
          <Text className={styles.powerUpNotifText}>{powerUpNotification.name}</Text>
        </View>
      )}

      {/* Level Up Panel */}
      {showLevelUp && status === 'levelup' && (
        <View className={styles.overlay}>
          <View className={styles.levelUpPanel}>
            <Text className={styles.levelUpTitle}>⬆ 等级提升！</Text>
            <Text className={styles.levelUpHint}>选择一项强化，战斗将自动继续</Text>
            <View className={styles.skillChoices}>
              {levelUpSkills.map((skill) => {
                const player = gameEngine.getPlayer();
                const currentLevel = player?.skills.find(s => s.skillId === skill.id)?.level || 0;
                const newLevel = currentLevel + 1;
                const desc = skill.levelDescs && skill.levelDescs[newLevel - 1]
                  ? skill.levelDescs[newLevel - 1].description
                  : skill.description;
                return (
                  <View key={skill.id} className={styles.skillCard} onClick={() => handleSkillSelect(skill)}>
                    <Text className={styles.skillIcon}>{skill.icon}</Text>
                    <View className={styles.skillInfo}>
                      <View className={styles.skillHeader}>
                        <Text className={styles.skillName}>{skill.name}</Text>
                        <Text className={styles.skillLevel}>Lv.{newLevel}</Text>
                      </View>
                      <Text className={styles.skillDesc}>{desc}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      )}

      {/* Loot Box Power-Up Panel */}
      {status === 'pickup' && powerUpChoices.length > 0 && (
        <View className={styles.overlay}>
          <View className={styles.levelUpPanel}>
            <Text className={styles.levelUpTitle}>📦 获得道具！</Text>
            <Text className={styles.levelUpHint}>选择一项道具，战斗将自动继续</Text>
            <View className={styles.skillChoices}>
              {powerUpChoices.map((powerUp) => (
                <View key={powerUp.id} className={styles.skillCard} onClick={() => handlePowerUpSelect(powerUp)}>
                  <Text className={styles.skillIcon}>{powerUp.icon}</Text>
                  <View className={styles.skillInfo}>
                    <View className={styles.skillHeader}>
                      <Text className={styles.skillName}>{powerUp.name}</Text>
                    </View>
                    <Text className={styles.skillDesc}>{powerUp.description}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {/* Pause Overlay */}
      {isPaused && status === 'paused' && (
        <View className={styles.overlay}>
          <View className={styles.pausePanel}>
            <Text className={styles.pauseTitle}>暂停</Text>
            <View className={styles.pauseBtn} onClick={handlePause}>
              <Text className={styles.pauseBtnText}>继续</Text>
            </View>
            <View className={styles.pauseBtn} onClick={handleBack}>
              <Text className={styles.pauseBtnText}>退出</Text>
            </View>
          </View>
        </View>
      )}

      {/* Win/Lose Overlay */}
      {(status === 'won' || status === 'lost') && (
        <View className={styles.overlay}>
          <View className={styles.resultPanel}>
            <Text className={styles.resultEmoji}>{status === 'won' ? '🎉' : '💀'}</Text>
            <Text className={styles.resultTitle}>{status === 'won' ? '胜利！' : '失败...'}</Text>
            <Text className={styles.resultStat}>击杀: {kills}</Text>
            <Text className={styles.resultStat}>分数: {score}</Text>
            <Text className={styles.resultStat}>用时: {formatTime(Math.floor(gameEngine.getElapsed()))}</Text>
            <Text className={styles.resultStat}>波次: {currentWave}/{isEndless ? '∞' : maxWaves}</Text>
            <Text className={styles.resultGold}>💰 获得金币: {gameEngine.getSessionGold()}</Text>
            <View className={styles.resultBtns}>
              <View className={styles.resultBtn} onClick={handleBack}>
                <Text className={styles.resultBtnText}>返回</Text>
              </View>
              <View className={styles.resultBtn} onClick={() => setRunNonce((n) => n + 1)}>
                <Text className={styles.resultBtnText}>重玩</Text>
              </View>
              {status === 'won' && !isEndless && !challengeId && nextStageId && (
                <View className={`${styles.resultBtn} ${styles.resultBtnPrimary}`} onClick={() => {
                  saveGameResult('won');
                  gameEngine.destroy();
                  Taro.redirectTo({ url: `/pages/game/index?stage=${nextStageId}` });
                }}>
                  <Text className={styles.resultBtnText}>下一关</Text>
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
