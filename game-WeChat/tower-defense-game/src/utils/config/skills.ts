import { SkillConfig } from '../../types';

export const SKILLS: SkillConfig[] = [
  {
    id: 'thunder_strike',
    name: '天雷轰击',
    emoji: '⚡',
    description: '对全场敌人造成大量伤害',
    cooldown: 28,
    color: '#b388ff',
  },
  {
    id: 'ice_field',
    name: '冰封万里',
    emoji: '❄️',
    description: '全场敌人减速80%，持续5秒',
    cooldown: 24,
    color: '#7fdbff',
  },
  {
    id: 'soul_harvest',
    name: '引魂超度',
    emoji: '☯️',
    description: '超度血量低于30%的敌人',
    cooldown: 20,
    color: '#ffd700',
  },
];

export const getSkill = (id: string) => SKILLS.find((s) => s.id === id);
