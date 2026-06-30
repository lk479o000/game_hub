// ============================================
// 皮肤配置
// ============================================

import { SkinConfig } from '../types/game';

export const SKIN_LIST: SkinConfig[] = [
  // 普通
  { id: 'skin_001', name: '新手猎人', species: 'human', quality: 'N', description: '刚刚踏上冒险之路的年轻猎人', sprite: '🧑', bulletSprite: '•', deathEffect: 'poof', statBonus: {}, source: 'default' },
  { id: 'skin_002', name: '森林狼', species: 'animal', quality: 'N', description: '来自深林的敏捷猎手', sprite: '🐺', bulletSprite: '◆', deathEffect: 'poof', statBonus: { moveSpeed: 6 }, source: 'drop', sourceParam: { stageId: '1-05' } },
  { id: 'skin_003', name: '小浣熊', species: 'animal', quality: 'N', description: '看起来可爱但打人很疼', sprite: '🦝', bulletSprite: '●', deathEffect: 'poof', statBonus: { critRate: 0.02 }, source: 'drop', sourceParam: { stageId: '1-10' } },

  // 稀有
  { id: 'skin_004', name: '铁甲卫士', species: 'robot', quality: 'R', description: '重装型战斗机器人', sprite: '🤖', bulletSprite: '▮', deathEffect: 'explosion', statBonus: { armor: 5 }, source: 'shop', sourceParam: { price: 500 } },
  { id: 'skin_005', name: '暗影刺客', species: 'fantasy', quality: 'R', description: '来自暗影世界的神秘杀手', sprite: '🥷', bulletSprite: '◆', deathEffect: 'shadow', statBonus: { critRate: 0.04, critDamage: 0.2 }, source: 'drop', sourceParam: { stageId: '2-10' } },
  { id: 'skin_006', name: '熊猫武僧', species: 'animal', quality: 'R', description: '修炼千年的功夫大师', sprite: '🐼', bulletSprite: '○', deathEffect: 'poof', statBonus: { attackDamage: 3, maxHp: 30 }, source: 'achievement', sourceParam: { achievement: 'kill_1000' } },

  // 史诗
  { id: 'skin_007', name: '炎龙骑士', species: 'fantasy', quality: 'E', description: '驾驭火焰之力的龙骑士', sprite: '🐲', bulletSprite: '🔥', deathEffect: 'fire', statBonus: { attackDamage: 6, attackSpeed: 0.2 }, passive: { type: 'fire_trail', value: 3 }, source: 'event', sourceParam: { event: 'spring_2025' } },
  { id: 'skin_008', name: '星际指挥官', species: 'alien', quality: 'E', description: '来自遥远星系的战士领袖', sprite: '👽', bulletSprite: '⚡', deathEffect: 'energy', statBonus: { attackSpeed: 0.5, moveSpeed: 10 }, passive: { type: 'shield_regen', value: 1 }, source: 'achievement', sourceParam: { achievement: 'clear_ch3' } },
  { id: 'skin_009', name: '赛博忍者', species: 'robot', quality: 'E', description: '半人半机械的未来战士', sprite: '🦾', bulletSprite: '◈', deathEffect: 'glitch', statBonus: { critRate: 0.06, critDamage: 0.3 }, source: 'shop', sourceParam: { price: 2000 } },

  // 传说
  { id: 'skin_010', name: '死亡收割者', species: 'fantasy', quality: 'L', description: '掌控生死之力的远古存在', sprite: '💀', bulletSprite: '☠', deathEffect: 'soul', statBonus: { maxHp: 20, attackDamage: 8, attackSpeed: 0.3, critRate: 0.05 }, passive: { type: 'death_explosion', value: 5 }, source: 'event', sourceParam: { event: 'legendary_lottery' } },
  { id: 'skin_011', name: '虚空之主', species: 'alien', quality: 'L', description: '来自虚空维度的至高存在', sprite: '🕳️', bulletSprite: '◉', deathEffect: 'void', statBonus: { maxHp: 30, moveSpeed: 15, armor: 5 }, passive: { type: 'void_shield', value: 3 }, source: 'achievement', sourceParam: { achievement: 'clear_all' } },
];

export const getSkinConfig = (id: string): SkinConfig | undefined =>
  SKIN_LIST.find((s) => s.id === id);

export const getSkinsByQuality = (quality: SkinConfig['quality']): SkinConfig[] =>
  SKIN_LIST.filter((s) => s.quality === quality);

export const getSkinsBySource = (source: SkinConfig['source']): SkinConfig[] =>
  SKIN_LIST.filter((s) => s.source === source);
