import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, Canvas } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { gameEngine } from '../../engine/GameEngine';
import { getLevelConfig, DEFAULT_STATS, applyMetaBonus } from '../../config/levels';
import { useGameStore } from '../../store/gameStore';
import { usePlayerStore } from '../../store/playerStore';
import { LootItem, PlayerStats, GameStatus } from '../../types/game';
import styles from './index.module.scss';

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
  const savedRef = useRef(false);

  const initCanvas = useCallback(() => {
    const query = Taro.createSelectorQuery();
    query.select('#gameCanvas').fields({ node: true, size: true }).exec((res) => {
      const info = res?.[0];
      if (!info?.node) return;
      gameEngine.init(info);
      const bonus = getStatBonus();
      const baseStats = applyMetaBonus({ ...DEFAULT_STATS }, bonus);
      if (levelConfig) gameEngine.startLevel(levelConfig, baseStats);
    });
    query.select('#gameCanvas').boundingClientRect().exec((res) => {
      if (res?.[0]) canvasLeftRef.current = res[0].left;
    });
  }, [levelConfig]);

  useEffect(() => {
    savedRef.current = false;
    if (!levelConfig) return;

    gameEngine.onStatusChange = (s: GameStatus) => setStatus(s);
    gameEngine.onStatsChange = (s) => setStats(s);
    gameEngine.onScoreChange = (sc, cb) => setScore(sc, cb);
    gameEngine.onLootChoice = (choices) => setLootChoices(choices);
    gameEngine.onGateHit = (label, good) => {
      setGateNotif({ label, good });
      setTimeout(() => setGateNotif(null), 1200);
    };

    const progressTimer = setInterval(() => {
      setProgress(gameEngine.getProgress());
    }, 200);

    const timer = setTimeout(initCanvas, 50);
    return () => {
      clearTimeout(timer);
      clearInterval(progressTimer);
      gameEngine.destroy();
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
    if (status === 'won' || status === 'lost') saveResult(status);
  }, [status, saveResult]);

  const handleTouch = useCallback((e: any) => {
    const touch = e.touches?.[0] || e.changedTouches?.[0];
    if (!touch) return;
    gameEngine.setTargetX(touch.clientX, canvasLeftRef.current);
  }, []);

  const handlePause = () => {
    if (status === 'pickup') return;
    if (isPaused) { gameEngine.resume(); resumeGame(); }
    else { gameEngine.pause(); pauseGame(); }
  };

  const handleLoot = (item: LootItem) => {
    setLootChoices([]);
    gameEngine.applyLootChoice(item);
  };

  const handleBack = () => {
    gameEngine.destroy();
    Taro.navigateBack();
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
          <View className={styles.hpFill} style={{ width: `${(stats.bridgeHp / stats.bridgeMaxHp) * 100}%` }} />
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

      <Canvas id="gameCanvas" type="2d" className={styles.canvas} />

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
