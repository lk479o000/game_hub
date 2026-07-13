export type Lang = 'zh' | 'en'

type StringTable = Record<string, string>

const ZH: StringTable = {
  title: '英 雄 突 击',
  gold_diamond: '金币 {0}    钻石 {1}',
  kills_best_time_stages: '总击杀 {0}  |  最高连击 {1}  |  游戏时长 {2}  |  通过 {3} 关',
  quick_start: '开始冒险 · 第{0}关',
  stage_label: '第{0}关',
  endless: '无尽',
  shop: '强化商店',
  achievement_hall: '成就殿堂',
  settings: '设置',

  difficulty_normal: '普通',
  difficulty_hard: '困难',
  difficulty_hell: '地狱',

  stage: '第 {0} 关',
  final_battle: '最终战',
  endless_mode: '无尽模式',
  stage_boss: 'Boss: {0}',
  waves: '总波次: {0}  难度: {1}',
  element_dist: '元素分布: {0}',
  recommended_element: '推荐: {0} (克制 {1})',
  recommended_upgrades: '推荐: 弹道+1  穿透+1  射速提升',
  start: '开始',
  back: '返回',
  close: '关闭',

  slot_switch: '存档 {0}/{1}  点此切换',
  slot_title: '选择存档',
  slot_label: '存档{0}',
  slot_gold_stages_kills: '金币 {0}  通关 {1}关  击杀 {2}',
  slot_current: '当前',
  slot_empty: '空存档',
  slot_switch_btn: '切换',
  slot_create: '新建',

  achievement_title: '成就殿堂  ({0}/{1})',
  achievement_reward: '💰{0}💎{1}',
  achievement_claimed: '✓ 已领',
  achievement_prev: '上一页',
  achievement_next: '下一页',
  achievement_page: '第 {0}/{1} 页',

  settings_title: '设 置',
  bgm: 'BGM',
  sfx: '音效',
  bgm_volume: 'BGM音量',
  sfx_volume: '音效音量',
  pause_btn: 'Ⅱ',
  pause_skills: '技能',
  pause_stats: '属性',
  pause_items: '道具',
  pause_items_grid_empty: '(无)',
  pause_end_run: '结束冒险',
  pause_continue: '继续',

  tutorial_title: '操作指南',
  tutorial_move: '← 左右滑动 / A,D键 →  移动英雄',
  tutorial_auto: '英雄自动射击附近敌人',
  tutorial_skills: '技能快捷键:',
  tutorial_skill_1: '  1  大招 (全场伤害)',
  tutorial_skill_2: '  2  护盾 (3秒无敌)',
  tutorial_skill_3: '  3  时缓 (减速敌人)',
  tutorial_pickup: '拾取掉落的金币和道具强化自己',
  tutorial_milestone: '屏幕上方的进度条是连击里程碑',
  tutorial_ok: '知道了',

  game_over: 'GAME OVER',
  rank_S: 'S',
  rank_A: 'A',
  rank_B: 'B',
  rank_C: 'C',
  rank_D: 'D',

  result_title_win: '胜利!',
  result_title_lose: '失败',
  result_stage_cleared: '通关 {0}',
  result_endless_waves: '无尽波次: {0}',
  result_score: '得分: {0}',
  result_gold: '金币: {0}',
  result_diamond: '钻石: {0}',
  result_time: '时长: {0}',
  result_rank: '评级: {0}',
  result_home: '返回主页',
  result_retry: '重试',

  skill_shield: '护盾',
  skill_time_slow: '时缓',
  skill_ultimate: '大招',

  pickup_gold: '+{0}金币',
  pickup_diamond: '+{0}钻',
  pickup_heal: '+{0}HP',
  pickup_chest: '宝箱',

  combo_label: '{0}连击!',
  item_unlocked: '解锁道具: {0}',

  endless_wave: '无尽 第{0}波',
  mini_boss: '精英!',

  shield_bubble: '护盾',
  level_up: '升级!',
}

const EN: StringTable = {
  gold_diamond: 'Gold {0}    Diamond {1}',
  stats_best_time_stages: 'Kills {0}  |  Best Combo {1}  |  Time {2}  |  Stages {3}',
  quick_start: 'Quick Start · Stage {0}',
  stage_label: 'Stage {0}',
  endless: 'Endless',
  shop: 'Upgrade Shop',
  achievement_hall: 'Achievements',
  settings: 'Settings',

  difficulty_normal: 'Normal',
  difficulty_hard: 'Hard',
  difficulty_hell: 'Hell',

  stage: 'Stage {0}',
  final_battle: 'Final Battle',
  endless_mode: 'Endless Mode',
  stage_boss: 'Boss: {0}',
  waves: 'Waves: {0}  Difficulty: {1}',
  element_dist: 'Elements: {0}',
  recommended_element: 'Recommended: {0} (counters {1})',
  recommended_upgrades: 'Recommended: +1 spread  +1 pierce  +1 fire rate',
  start: 'Start',
  back: 'Back',
  close: 'Close',

  slot_switch: 'Slot {0}/{1}  Tap to switch',
  slot_title: 'Select Save Slot',
  slot_label: 'Slot {0}',
  slot_gold_stages_kills: 'Gold {0}  Stage {1}  Kills {2}',
  slot_current: 'Current',
  slot_empty: 'Empty',
  slot_switch_btn: 'Switch',
  slot_create: 'Create',

  achievement_title: 'Achievements  ({0}/{1})',
  achievement_reward: '💰{0}💎{1}',
  achievement_claimed: '✓ Claimed',
  achievement_prev: 'Prev',
  achievement_next: 'Next',
  achievement_page: 'Page {0}/{1}',

  settings_title: 'Settings',
  bgm: 'BGM',
  sfx: 'SFX',
  bgm_volume: 'BGM Vol',
  sfx_volume: 'SFX Vol',
  on_btn: 'ON',
  off_btn: 'OFF',
  pause_skills: 'Skills',
  pause_stats: 'Stats',
  pause_items: 'Items',
  pause_end_run: 'End Run',
  pause_continue: 'Continue',

  tutorial_title: 'How to Play',
  tutorial_move: '← Swipe / A,D →  Move Hero',
  tutorial_auto: 'Hero auto-shoots nearby enemies',
  tutorial_skills_header: 'Skill Shortcuts:',
  tutorial_skill_1: '  1  Ultimate (AoE)',
  tutorial_skill_2: '  2  Shield (3s invincible)',
  tutorial_skill_3: '  3  Time Slow',
  tutorial_pickup: 'Collect gold and items to grow stronger',
  tutorial_milestone: 'Top bar shows combo milestones',
  tutorial_ok: 'Got it',

  game_over: 'GAME OVER',
  rank_S: 'S',
  rank_A: 'A',
  rank_B: 'B',
  rank_C: 'C',
  rank_D: 'D',

  result_title_win: 'Victory!',
  result_title_lose: 'Defeated',
  result_stage_cleared: 'Cleared {0}',
  result_endless_waves: 'Endless Waves: {0}',
  result_score: 'Score: {0}',
  result_gold: 'Gold: {0}',
  result_diamond: 'Diamond: {0}',
  result_time: 'Time: {0}',
  result_rank: 'Rank: {0}',
  result_home: 'Home',
  result_retry: 'Retry',

  skill_shield: 'Shield',
  skill_time_slow: 'Slow',
  skill_ultimate: 'Ultimate',

  pickup_gold: '+{0} Gold',
  pickup_diamond: '+{0} Dia',
  pickup_heal: '+{0} HP',
  pickup_chest: 'Chest',

  combo_label: '{0} Combo!',
  element_unlocked: 'Unlocked: {0}',

  endless_wave: 'Endless Wave {0}',
  mini_boss: 'Mini Boss!',
}

class I18nManager {
  private lang: Lang = 'zh'
  private table: StringTable = ZH

  static readonly LANGUAGES = ['zh', 'en'] as const

  setLang(l: Lang) {
    this.lang = l
    this.table = l === 'en' ? EN : ZH
  }

  getLang(): Lang {
    return this.lang
  }

  t(key: string, ...args: (string | number)[]): string {
    let tpl = this.table[key] ?? ZH[key] ?? key
    for (let i = 0; i < args.length; i++) {
      tpl = tpl.replace(new RegExp(`\\{${i}\\}`, 'g'), String(args[i]))
    }
    return tpl
  }
}

export const I18n = new I18nManager()