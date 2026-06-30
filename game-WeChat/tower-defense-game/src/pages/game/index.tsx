import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Canvas, TouchEvent } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useGameStore } from '../../store/gameStore';
import { usePlayerStore } from '../../store/playerStore';
import { gameEngine } from '../../utils/gameEngine';
import { getLevelConfig } from '../../utils/config/levels';
import { TOWER_TYPES, getTowerType, calculateUpgradeCost, calculateSellPrice } from '../../utils/config/towers';
import { SKILLS } from '../../utils/config/skills';
import styles from './index.module.scss';

const GamePage: React.FC = () => {
  const router = useRouter();
  const levelId = parseInt(router.params.level || '1', 10);

  const {
    status, currentWave, totalWaves, lives, maxLives, gold, score, kills,
    speed, isPaused, waveBonusGold,
    startGame, startWave, pauseGame, resumeGame, setSpeed,
    addGold, spendGold, loseLife, addKill, completeWave, tickTime,
  } = useGameStore();

  const recordLevelComplete = usePlayerStore((s) => s.recordLevelComplete);

  const [selectedTowerType, setSelectedTowerType] = useState<string | null>(null);
  const [selectedPos, setSelectedPos] = useState<{ x: number; y: number } | null>(null);
  const [showTowerInfo, setShowTowerInfo] = useState(false);
  const [waveMsg, setWaveMsg] = useState('');
  const [skillCooldowns, setSkillCooldowns] = useState<Record<string, number>>({});
  const [passivePopup, setPassivePopup] = useState<number | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const savedRef = useRef(false);
  const canvasRectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const levelConfig = getLevelConfig(levelId);

  const updateCanvasRect = useCallback(() => {
    const query = Taro.createSelectorQuery();
    query
      .select('#gameCanvas')
      .boundingClientRect()
      .exec((res) => {
        const rect = res?.[0];
        if (rect) {
          canvasRectRef.current = {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          };
        }
      });
  }, []);

  const initEngine = useCallback(() => {
    if (!levelConfig) return;

    const setup = (info: { node?: any; width?: number; height?: number } | null) => {
      if (!info?.node) return false;

      const ready = gameEngine.init(info);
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

      // Cache canvas rect after init
      setTimeout(updateCanvasRect, 200);

      return gameEngine.start();
    };

    const query = Taro.createSelectorQuery();
    query
      .select('#gameCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (setup(res?.[0])) return;

        // H5：尺寸可能尚未就绪，用 boundingClientRect 再试一次
        Taro.createSelectorQuery()
          .select('#gameCanvas')
          .boundingClientRect()
          .exec((rectRes) => {
            const rect = rectRes?.[0];
            const node = res?.[0]?.node;
            if (!node || !rect) return;
            setup({ node, width: rect.width, height: rect.height });
          });
      });
  }, [levelConfig, speed]);

  useEffect(() => {
    savedRef.current = false;
    if (levelConfig) {
      startGame(levelId);
    }

    // Show tutorial on first visit
    const tutorialSeen = Taro.getStorageSync('tower_defense_tutorial_seen');
    if (!tutorialSeen) {
      setShowTutorial(true);
    }

    const timer = setTimeout(initEngine, 150);

    // Update canvas rect on resize
    const handleResize = () => updateCanvasRect();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleResize);
    }

    return () => {
      clearTimeout(timer);
      gameEngine.destroy();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleResize);
      }
    };
  }, [levelId]);

  useEffect(() => {
    gameEngine.setSpeed(speed);
  }, [speed]);

  useEffect(() => {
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
    if (status !== 'playing' || isPaused) return;
    const timer = setInterval(() => tickTime(1), 1000);
    return () => clearInterval(timer);
  }, [status, isPaused]);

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
    const rect = canvasRectRef.current;
    if (!rect) return null;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    return gameEngine.getGridPosition(x, y);
  }, []);

  const handleTouch = (e: TouchEvent) => {
    const touch = e.touches?.[0] || e.changedTouches?.[0];
    if (!touch) return;

    const gridPos = getTouchGridPos(touch.clientX, touch.clientY);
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
      if (type && gameEngine.canBuild(gridPos) && spendGold(type.baseCost)) {
        gameEngine.placeTower(gridPos, selectedTowerType);
        useGameStore.setState((s) => ({ towersPlaced: s.towersPlaced + 1 }));
      }
    } else {
      setShowTowerInfo(false);
      gameEngine.setSelectedTower(null);
    }
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (!selectedTowerType) return;
    const touch = e.touches?.[0];
    if (!touch) return;
    const gridPos = getTouchGridPos(touch.clientX, touch.clientY);
    gameEngine.setPreview(gridPos, selectedTowerType);
  };

  const handleTowerSelect = (towerId: string) => {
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

  const handleStartWave = () => {
    if (status !== 'preparing') return;
    const waveIndex = currentWave;
    startWave();
    gameEngine.startWave(waveIndex);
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
  const upgradeCost = selectedTower
    ? calculateUpgradeCost(getTowerType(selectedTower.type)!, selectedTower.level)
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
          id="gameCanvas"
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

      {status === 'preparing' && (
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
