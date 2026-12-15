import React, { useState, useEffect } from 'react';
import { View, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { CHAPTER_STAGES } from '../../config/stages';
import { SKIN_LIST } from '../../config/skins';
import { UPGRADES, getUpgradeCost, UpgradeCategory } from '../../config/upgrades';
import { CHALLENGES, getAvailableChallenges } from '../../config/challenges';
import { usePlayerStore } from '../../store/playerStore';
import styles from './index.module.scss';

const CHAPTERS = [
  { id: 1, name: '森林', emoji: '🌲', color: '#27ae60', unlockStars: 0 },
  { id: 2, name: '废墟', emoji: '🏚️', color: '#7f8c8d', unlockStars: 10 },
  { id: 3, name: '实验室', emoji: '🔬', color: '#3498db', unlockStars: 25 },
  { id: 4, name: '地狱', emoji: '🔥', color: '#c0392b', unlockStars: 45 },
  { id: 5, name: '太空', emoji: '🚀', color: '#8e44ad', unlockStars: 70 },
  { id: 6, name: '虚空', emoji: '🕳️', color: '#1a1a2e', unlockStars: 100 },
];

const QUALITY_COLORS: Record<string, string> = { N: '#aaa', R: '#4488ff', E: '#aa44ff', L: '#f1c40f' };
const STAR_EMOJIS = ['☆', '⭐', '⭐⭐', '⭐⭐⭐'];

const CATEGORY_LABELS: Record<UpgradeCategory, { name: string; icon: string }> = {
  offense: { name: '攻击', icon: '⚔️' },
  defense: { name: '防御', icon: '🛡️' },
  utility: { name: '辅助', icon: '🔧' },
  economy: { name: '经济', icon: '💰' },
};

const IndexPage: React.FC = () => {
  const [selectedChapter, setSelectedChapter] = useState(1);
  const [tab, setTab] = useState<'stage' | 'skin' | 'upgrade' | 'challenge'>('stage');
  const [upgradeCategory, setUpgradeCategory] = useState<UpgradeCategory>('offense');
  const [showDailyReward, setShowDailyReward] = useState(false);
  const [dailyRewardInfo, setDailyRewardInfo] = useState<{ gold: number; day: number } | null>(null);

  const {
    gold, gems, ownedSkins, equippedSkin, upgradeLevels, equipSkin,
    isStageUnlocked, getStageStars, getTotalStars, upgradeSkill, claimDailyReward,
    completedChallenges,
  } = usePlayerStore();
  const getStatBonus = usePlayerStore((s) => s.getStatBonus);

  const chapterStages = CHAPTER_STAGES.filter((s) => s.chapterId === selectedChapter);
  const totalStars = getTotalStars();
  const statBonus = getStatBonus();

  const isChapterUnlocked = (chapterId: number) => {
    const ch = CHAPTERS.find(c => c.id === chapterId);
    return ch ? totalStars >= ch.unlockStars : false;
  };

  const handleStageClick = (stageId: string) => {
    if (!isStageUnlocked(stageId)) return;
    Taro.navigateTo({ url: `/pages/game/index?stage=${stageId}` });
  };

  const handleUpgrade = (upgradeId: string) => {
    const success = upgradeSkill(upgradeId);
    if (!success) {
      Taro.showToast({ title: '金币不足或已满级', icon: 'none' });
    }
  };

  const handleClaimDaily = () => {
    const result = claimDailyReward();
    if (result) {
      setDailyRewardInfo(result);
      setShowDailyReward(true);
      setTimeout(() => setShowDailyReward(false), 2000);
    } else {
      Taro.showToast({ title: '今日已领取', icon: 'none' });
    }
  };

  const filteredUpgrades = UPGRADES.filter(u => u.category === upgradeCategory);

  return (
    <View className={styles.container}>
      <View className={styles.header}>
        <Text className={styles.title}>⚔️ Survivor</Text>
        <View className={styles.currency}>
          <Text className={styles.currencyItem} onClick={handleClaimDaily}>💰 {gold}</Text>
          <Text className={styles.currencyItem}>💎 {gems}</Text>
          <Text className={styles.currencyItem}>⭐ {totalStars}</Text>
        </View>
      </View>

      <View className={styles.tabs}>
        {(['stage', 'skin', 'upgrade', 'challenge'] as const).map((t) => (
          <View
            key={t}
            className={`${styles.tab} ${tab === t ? styles.tabActive : ''}`}
            onClick={() => setTab(t)}
          >
            <Text>{t === 'stage' ? '关卡' : t === 'skin' ? '皮肤' : t === 'upgrade' ? '升级' : '挑战'}</Text>
          </View>
        ))}
      </View>

      {tab === 'stage' && (
        <View className={styles.content}>
          <View className={styles.chapterList}>
            {CHAPTERS.map((ch) => {
              const unlocked = isChapterUnlocked(ch.id);
              return (
                <View
                  key={ch.id}
                  className={`${styles.chapterBtn} ${selectedChapter === ch.id ? styles.chapterActive : ''} ${!unlocked ? styles.chapterLocked : ''}`}
                  style={selectedChapter === ch.id && unlocked ? { borderColor: ch.color } : {}}
                  onClick={() => unlocked && setSelectedChapter(ch.id)}
                >
                  <Text className={styles.chapterEmoji}>{unlocked ? ch.emoji : '🔒'}</Text>
                  <Text className={styles.chapterName}>{ch.name}</Text>
                  {!unlocked && <Text className={styles.chapterUnlock}>⭐{ch.unlockStars}</Text>}
                </View>
              );
            })}
          </View>

          <View className={styles.stageGrid}>
            {chapterStages.map((stage) => {
              const unlocked = isStageUnlocked(stage.stageId);
              const stars = getStageStars(stage.stageId);
              return (
                <View
                  key={stage.stageId}
                  className={`${styles.stageCard} ${!unlocked ? styles.stageLocked : ''}`}
                  onClick={() => handleStageClick(stage.stageId)}
                >
                  {!unlocked ? (
                    <Text className={styles.stageLockIcon}>🔒</Text>
                  ) : (
                    <>
                      <Text className={styles.stageNum}>{stage.stageIndex}</Text>
                      {stars > 0 && <Text className={styles.stageStars}>{STAR_EMOJIS[stars]}</Text>}
                    </>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      )}

      {tab === 'skin' && (
        <View className={styles.content}>
          <View className={styles.skinList}>
            {SKIN_LIST.map((skin) => {
              const owned = ownedSkins.includes(skin.id);
              const equipped = equippedSkin === skin.id;
              return (
                <View
                  key={skin.id}
                  className={`${styles.skinCard} ${equipped ? styles.skinEquipped : ''}`}
                  style={{ borderColor: QUALITY_COLORS[skin.quality] }}
                  onClick={() => {
                    if (owned && !equipped) equipSkin(skin.id);
                  }}
                >
                  <Text className={styles.skinEmoji}>{skin.sprite}</Text>
                  <Text className={styles.skinName}>{skin.name}</Text>
                  <Text className={styles.skinQuality} style={{ color: QUALITY_COLORS[skin.quality] }}>
                    {skin.quality}
                  </Text>
                  {equipped && <Text className={styles.equippedBadge}>装备中</Text>}
                  {!owned && <Text className={styles.lockedBadge}>🔒</Text>}
                </View>
              );
            })}
          </View>
        </View>
      )}

      {tab === 'upgrade' && (
        <View className={styles.content}>
          <View className={styles.upgradeCategories}>
            {(Object.keys(CATEGORY_LABELS) as UpgradeCategory[]).map((cat) => (
              <View
                key={cat}
                className={`${styles.categoryBtn} ${upgradeCategory === cat ? styles.categoryActive : ''}`}
                onClick={() => setUpgradeCategory(cat)}
              >
                <Text>{CATEGORY_LABELS[cat].icon} {CATEGORY_LABELS[cat].name}</Text>
              </View>
            ))}
          </View>

          {filteredUpgrades.map((config) => {
            const level = upgradeLevels[config.id] || 0;
            const cost = getUpgradeCost(config, level);
            const isMaxed = level >= config.maxLevel;
            const canAfford = gold >= cost;
            // 用配置里的 description，不拿 name+value 自己拼：critRate 这类属性存的是小数，
            // 拼出来是 "致命精准 +0.015"，而且这行文字和上面的名称本来就重复
            const effectDesc = config.description;

            return (
              <View key={config.id} className={styles.upgradeRow}>
                <Text className={styles.upgradeIcon}>{config.icon}</Text>
                <View className={styles.upgradeInfo}>
                  <View className={styles.upgradeHeader}>
                    <Text className={styles.upgradeName}>{config.name}</Text>
                    <Text className={styles.upgradeLevel}>Lv.{level}/{config.maxLevel}</Text>
                  </View>
                  <Text className={styles.upgradeDesc}>{effectDesc}</Text>
                  <View className={styles.upgradeProgressBar}>
                    <View className={styles.upgradeProgressFill} style={{ width: `${(level / config.maxLevel) * 100}%` }} />
                  </View>
                </View>
                {isMaxed ? (
                  <View className={styles.upgradeBtnMaxed}>
                    <Text className={styles.upgradeBtnText}>MAX</Text>
                  </View>
                ) : (
                  <View
                    className={`${styles.upgradeBtn} ${!canAfford ? styles.upgradeBtnDisabled : ''}`}
                    onClick={() => canAfford && handleUpgrade(config.id)}
                  >
                    <Text className={styles.upgradeBtnText}>💰{cost}</Text>
                  </View>
                )}
              </View>
            );
          })}

          <View className={styles.statSummary}>
            <Text className={styles.statSummaryTitle}>属性加成总览</Text>
            {Object.entries(statBonus).map(([key, val]) => {
              if (!val) return null;
              const labels: Record<string, string> = {
                maxHp: '生命', attackDamage: '攻击', attackSpeed: '攻速',
                critRate: '暴击', critDamage: '暴伤', armor: '护甲',
                bulletCount: '子弹数', bulletSpeed: '弹速', moveSpeed: '移速',
                hpRegen: '回复', pickupRange: '拾取范围',
                goldFind: '金币加成', expBoost: '经验加成',
              };
              // 按属性判断是不是百分比，不能拿数值大小猜：回复是 0.5 HP/s 这种小数点量，
              // 按大小猜会被显示成 +50%
              const PCT_STATS = ['attackSpeed', 'critRate', 'critDamage', 'bulletSpeed', 'moveSpeed', 'pickupRange', 'goldFind', 'expBoost'];
              const trimNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
              return (
                <View key={key} className={styles.statRow}>
                  <Text className={styles.statLabel}>{labels[key] || key}</Text>
                  <Text className={styles.statValue}>
                    {typeof val === 'number'
                      ? (PCT_STATS.includes(key) ? `+${trimNum(val * 100)}%` : `+${trimNum(val)}`)
                      : `+${val}`}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {tab === 'challenge' && (
        <View className={styles.content}>
          <View className={styles.challengeList}>
            {getAvailableChallenges(totalStars).map((challenge) => {
              const completed = completedChallenges.includes(challenge.id);
              return (
              <View
                key={challenge.id}
                className={styles.challengeCard}
                onClick={() => {
                  Taro.navigateTo({ url: `/pages/game/index?stage=endless&challenge=${challenge.id}` });
                }}
              >
                <Text className={styles.challengeIcon}>{challenge.icon}</Text>
                <View className={styles.challengeInfo}>
                  <Text className={styles.challengeName}>{challenge.name}</Text>
                  <Text className={styles.challengeDesc}>{challenge.description}</Text>
                  <View className={styles.challengeRewards}>
                    <Text className={styles.challengeReward}>💰 {challenge.rewards.gold}</Text>
                    <Text className={styles.challengeReward}>💎 {challenge.rewards.gems}</Text>
                    {completed && <Text className={styles.challengeReward}>✅ 已完成</Text>}
                  </View>
                </View>
                {challenge.unlockCondition && (
                  <Text className={styles.challengeLock}>
                    ⭐{challenge.unlockCondition.value} 解锁
                  </Text>
                )}
              </View>
            );
            })}
          </View>
        </View>
      )}

      {/* Daily Reward Popup */}
      {showDailyReward && dailyRewardInfo && (
        <View className={styles.overlay}>
          <View className={styles.dailyPopup}>
            <Text className={styles.dailyEmoji}>🎁</Text>
            <Text className={styles.dailyTitle}>每日签到</Text>
            <Text className={styles.dailyDay}>第 {dailyRewardInfo.day} 天</Text>
            <Text className={styles.dailyGold}>+{dailyRewardInfo.gold} 💰</Text>
          </View>
        </View>
      )}
    </View>
  );
};

export default IndexPage;
