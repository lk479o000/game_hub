export type AdScene = 'hint' | 'double' | 'revive' | 'result';

export type AdResult = 'completed' | 'skipped' | 'unavailable';

export const AD_SCENE_LABEL: Record<AdScene, string> = {
  hint: '提示落点',
  double: '星币翻倍',
  revive: '回溯一手',
  result: '对局结算',
};

/** 激励场景对应的奖励说明（用于 Mock 弹层与文案） */
export const AD_SCENE_REWARD: Record<AdScene, string> = {
  hint: '自动选好推荐落点与合法朝向',
  double: '本局星币奖励 ×2',
  revive: '回到你上一手之前，重新出牌',
  result: '结算展示',
};

