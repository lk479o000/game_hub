import { GameCategory, GameConfig } from './types';

export const gameConfigs: GameConfig[] = [
  {
    id: 'snake',
    name: '贪吃蛇',
    category: 'casual',
    renderType: 'canvas',
    description: '控制蛇吃食物变长，避免撞墙和自身，速度逐渐加快',
    controls: '方向键 / WASD / 滑动手势',
    icon: '🐍',
    color: 'from-green-500 to-emerald-700',
  },
  {
    id: '2048',
    name: '2048',
    category: 'puzzle',
    renderType: 'dom',
    description: '滑动合并数字，目标达到2048！简单易学，难以精通',
    controls: '方向键 / WASD / 滑动手势',
    icon: '🔢',
    color: 'from-amber-500 to-orange-700',
  },
  {
    id: 'minesweeper',
    name: '扫雷',
    category: 'puzzle',
    renderType: 'dom',
    description: '根据数字推理排除地雷，首次点击保证安全',
    controls: '左键揭开 / 右键标旗 / 长按标旗(移动端)',
    icon: '💣',
    color: 'from-slate-500 to-gray-700',
  },
  {
    id: 'sudoku',
    name: '数独',
    category: 'puzzle',
    renderType: 'dom',
    description: '9×9格填数字，每行每列每宫不重复，锻炼逻辑思维',
    controls: '点击格子 + 数字键 / 数字面板',
    icon: '🧩',
    color: 'from-blue-500 to-indigo-700',
  },
  {
    id: 'match3',
    name: '消消乐',
    category: 'casual',
    renderType: 'canvas',
    description: '交换相邻元素，三消得分，连锁消除额外加分',
    controls: '点击/拖拽交换相邻元素',
    icon: '💎',
    color: 'from-purple-500 to-violet-700',
  },
  {
    id: 'memory',
    name: '记忆翻牌',
    category: 'casual',
    renderType: 'dom',
    description: '翻开卡牌找配对，锻炼记忆力，翻牌次数越少越好',
    controls: '点击翻牌',
    icon: '🃏',
    color: 'from-pink-500 to-rose-700',
  },
  {
    id: 'flappy',
    name: 'Flappy Bird',
    category: 'action',
    renderType: 'canvas',
    description: '点击屏幕控制小鸟飞行，穿越管道，挑战最高分',
    controls: '空格键 / 点击 / 触摸',
    icon: '🐦',
    color: 'from-cyan-500 to-sky-700',
  },
  {
    id: 'breakout',
    name: '打砖块',
    category: 'action',
    renderType: 'canvas',
    description: '控制挡板反弹球消除砖块，收集道具增强能力',
    controls: '鼠标移动 / 触摸移动 / 方向键',
    icon: '🧱',
    color: 'from-red-500 to-rose-700',
  },
  {
    id: 'pong',
    name: '弹球对战',
    category: 'action',
    renderType: 'canvas',
    description: '经典弹球对战，控制挡板与AI对抗，先得7分者获胜',
    controls: '鼠标移动 / 方向键上下 / 触摸滑动',
    icon: '🏓',
    color: 'from-violet-500 to-purple-700',
  },
  {
    id: 'gomoku',
    name: '五子棋',
    category: 'strategy',
    renderType: 'canvas',
    description: '黑白对弈，五子连珠获胜，挑战AI对手',
    controls: '点击交叉点落子 / 触摸落子',
    icon: '⚫',
    color: 'from-slate-500 to-zinc-700',
  },
  {
    id: 'whack',
    name: '打地鼠',
    category: 'action',
    renderType: 'canvas',
    description: '快速敲击冒出的地鼠得分，小心炸弹！连击获得额外加成',
    controls: '点击 / 触摸',
    icon: '🔨',
    color: 'from-amber-500 to-yellow-700',
  },
  {
    id: 'tetris',
    name: '俄罗斯方块',
    category: 'puzzle',
    renderType: 'canvas',
    description: '经典方块消除游戏，旋转排列消除整行，挑战最高分',
    controls: '方向键移动/旋转 / 空格硬降 / 滑动手势',
    icon: '🟦',
    color: 'from-cyan-500 to-blue-700',
  },
];

export const gameMap = new Map(gameConfigs.map(g => [g.id, g]));

export function getGameById(id: string): GameConfig | undefined {
  return gameMap.get(id);
}

export function getGamesByCategory(category: GameCategory): GameConfig[] {
  return gameConfigs.filter(g => g.category === category);
}
