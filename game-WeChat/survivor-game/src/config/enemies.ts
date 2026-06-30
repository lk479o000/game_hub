// ============================================
// 敌人配置 - M7增强版
// ============================================

import { EnemyConfig } from '../types/game';

export const ENEMY_TYPES: EnemyConfig[] = [
  // ===== 普通敌人 =====
  { id: 'zombie', name: '丧尸', type: 'normal', health: 50, speed: 80, damage: 10, reward: 10, sprite: '🧟' },
  { id: 'bat', name: '蝙蝠', type: 'fast', health: 25, speed: 160, damage: 5, reward: 8, sprite: '🦇' },
  { id: 'golem', name: '石头人', type: 'tank', health: 200, speed: 50, damage: 20, reward: 25, sprite: '🗿' },
  { id: 'skeleton_archer', name: '骷髅弓手', type: 'ranged', health: 30, speed: 60, damage: 8, reward: 12, sprite: '💀', attackRange: 250, attackSpeed: 1, bulletType: 'arrow' },
  { id: 'bomber', name: '自爆怪', type: 'exploder', health: 40, speed: 120, damage: 30, reward: 15, sprite: '💣', explosionRadius: 60, explosionDamage: 40 },
  { id: 'necromancer', name: '亡灵法师', type: 'summoner', health: 80, speed: 40, damage: 5, reward: 30, sprite: '🧙', summonType: 'zombie', summonInterval: 5 },
  { id: 'slime', name: '史莱姆', type: 'splitter', health: 60, speed: 70, damage: 8, reward: 12, sprite: '🟢', splitType: 'bat', splitCount: 3 },

  // ===== M7: 新敌人类型 =====
  { id: 'phantom', name: '幽灵', type: 'normal', health: 35, speed: 100, damage: 12, reward: 15, sprite: '👻',
    description: '半透明，难以击中' },
  { id: 'spider', name: '毒蛛', type: 'normal', health: 40, speed: 90, damage: 6, reward: 10, sprite: '🕷️',
    description: '攻击附带中毒' },
  { id: 'gargoyle', name: '石像鬼', type: 'tank', health: 300, speed: 40, damage: 25, reward: 35, sprite: '🗿',
    description: '高血量高护甲' },
  { id: 'shadow', name: '暗影刺客', type: 'fast', health: 20, speed: 200, damage: 15, reward: 18, sprite: '🥷',
    description: '极快移速，高伤害' },
  { id: 'mage', name: '元素法师', type: 'ranged', health: 45, speed: 55, damage: 12, reward: 20, sprite: '🧙‍♂️',
    attackRange: 280, attackSpeed: 0.8, bulletType: 'magic', description: '远程魔法攻击' },
  { id: 'vampire', name: '吸血鬼', type: 'normal', health: 70, speed: 85, damage: 10, reward: 22, sprite: '🧛',
    description: '击杀后回复生命' },
];

export const BOSS_TYPES: EnemyConfig[] = [
  // ===== 原有Boss =====
  {
    id: 'boss_ancient_tree', name: '古树守卫', type: 'boss', health: 2000, speed: 30, damage: 25, reward: 200, sprite: '🌳',
    phases: [
      { hpThreshold: 1.0, pattern: 'circle_burst', duration: 999 },
      { hpThreshold: 0.6, pattern: 'root_trap', duration: 999, summonWave: 'tree_root' },
      { hpThreshold: 0.3, pattern: 'berserk', duration: 999, summonWave: 'tree_minion' },
    ],
  },
  {
    id: 'boss_iron_giant', name: '钢铁巨像', type: 'boss', health: 3000, speed: 25, damage: 30, reward: 300, sprite: '🤖',
    phases: [
      { hpThreshold: 1.0, pattern: 'laser_sweep', duration: 999 },
      { hpThreshold: 0.5, pattern: 'missile_barrage', duration: 999 },
    ],
  },
  {
    id: 'boss_mutant_0', name: '异变体 0 号', type: 'boss', health: 4000, speed: 40, damage: 35, reward: 400, sprite: '👾',
    phases: [
      { hpThreshold: 1.0, pattern: 'acid_spit', duration: 999 },
      { hpThreshold: 0.4, pattern: 'clone', duration: 999 },
    ],
  },
  {
    id: 'boss_flame_lord', name: '冥焰领主', type: 'boss', health: 5000, speed: 35, damage: 40, reward: 500, sprite: '🔥',
    phases: [
      { hpThreshold: 1.0, pattern: 'flame_wave', duration: 999 },
      { hpThreshold: 0.3, pattern: 'meteor_rain', duration: 999 },
    ],
  },
  {
    id: 'boss_void', name: '虚空吞噬者', type: 'boss', health: 6000, speed: 30, damage: 50, reward: 600, sprite: '🕳️',
    phases: [
      { hpThreshold: 1.0, pattern: 'void_beam', duration: 999 },
      { hpThreshold: 0.5, pattern: 'gravity_well', duration: 999 },
      { hpThreshold: 0.15, pattern: 'enrage', duration: 999 },
    ],
  },

  // ===== M7: 新Boss =====
  {
    id: 'boss_ice_queen', name: '冰霜女王', type: 'boss', health: 4500, speed: 35, damage: 35, reward: 450, sprite: '❄️',
    phases: [
      { hpThreshold: 1.0, pattern: 'ice_storm', duration: 999 },
      { hpThreshold: 0.5, pattern: 'freeze_wave', duration: 999 },
      { hpThreshold: 0.2, pattern: 'blizzard', duration: 999 },
    ],
  },
  {
    id: 'boss_shadow_king', name: '暗影之王', type: 'boss', health: 5500, speed: 45, damage: 45, reward: 550, sprite: '👑',
    phases: [
      { hpThreshold: 1.0, pattern: 'shadow_clones', duration: 999 },
      { hpThreshold: 0.6, pattern: 'darkness', duration: 999 },
      { hpThreshold: 0.3, pattern: 'teleport_strike', duration: 999 },
    ],
  },
  {
    id: 'boss_tech_overlord', name: '机械霸主', type: 'boss', health: 7000, speed: 25, damage: 55, reward: 700, sprite: '🦾',
    phases: [
      { hpThreshold: 1.0, pattern: 'laser_grid', duration: 999 },
      { hpThreshold: 0.6, pattern: 'drone_swarm', duration: 999 },
      { hpThreshold: 0.25, pattern: 'overdrive', duration: 999 },
    ],
  },
];

export const ALL_ENEMY_TYPES = [...ENEMY_TYPES, ...BOSS_TYPES];

export const getEnemyConfig = (id: string): EnemyConfig | undefined =>
  ALL_ENEMY_TYPES.find((e) => e.id === id);
