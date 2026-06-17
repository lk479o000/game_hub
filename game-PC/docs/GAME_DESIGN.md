# Game Hub - 游戏详细设计文档

## 目录
1. [贪吃蛇 (Snake)](#1-贪吃蛇-snake)
2. [2048](#2-2048)
3. [扫雷 (Minesweeper)](#3-扫雷-minesweeper)
4. [数独 (Sudoku)](#4-数独-sudoku)
5. [消消乐 (Match-3)](#5-消消乐-match-3)
6. [记忆翻牌 (Memory)](#6-记忆翻牌-memory)
7. [Flappy Bird](#7-flappy-bird)
8. [打砖块 (Breakout)](#8-打砖块-breakout)
9. [俄罗斯方块 (Tetris)](#9-俄罗斯方块-tetris)
10. [五子棋 (Gomoku)](#10-五子棋-gomoku)
11. [弹球对战 (Pong)](#11-弹球对战-pong)
12. [打地鼠 (Whack-a-Mole)](#12-打地鼠-whack-a-mole)

---

## 1. 贪吃蛇 (Snake)

### 1.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `snake` |
| 分类 | casual |
| 渲染方式 | Canvas 2D |
| 操作方式 | 方向键 / WASD / 滑动手势 |

### 1.2 游戏规则
- 蛇在网格中移动，吃到食物后身体增长一节，得分 +10
- 撞墙或撞到自身则游戏结束
- 食物随机生成在空位上
- 速度随分数增加逐渐加快

### 1.3 数据结构
```typescript
interface SnakeState {
  snake: Point[];           // 蛇身坐标数组，[0]为蛇头
  food: Point;              // 食物坐标
  direction: Direction;     // 当前方向
  nextDirection: Direction; // 下一步方向（防止180°转向）
  score: number;
  speed: number;            // 移动间隔(ms)
  gridSize: number;         // 网格大小(px)
  cols: number;
  rows: number;
}

type Direction = 'up' | 'down' | 'left' | 'right';
type Point = { x: number; y: number };
```

### 1.4 核心算法
```
游戏循环 (定时器驱动):
1. 更新方向 → nextDirection 赋给 direction
2. 计算新蛇头位置 = 当前蛇头 + direction偏移
3. 碰撞检测:
   - 撞墙 → Game Over
   - 撞自身 → Game Over
   - 吃到食物 → 蛇身增长，生成新食物，分数+10
   - 空位 → 移除蛇尾
4. 渲染:
   - 清屏
   - 绘制网格背景
   - 绘制食物（圆形，带发光效果）
   - 绘制蛇身（圆角矩形，渐变色）
   - 绘制分数
```

### 1.5 视觉设计
- 背景：深色网格（#1a1a2e），网格线微弱可见
- 蛇身：渐变色（头部 #4ade80 → 尾部 #166534），圆角
- 蛇头：略大，带眼睛
- 食物：红色圆形，带脉冲发光动画
- 吃到食物时：粒子爆炸效果

### 1.6 难度递进
| 分数 | 速度(ms) | 等级 |
|------|----------|------|
| 0-50 | 150 | 1 |
| 50-150 | 120 | 2 |
| 150-300 | 100 | 3 |
| 300-500 | 80 | 4 |
| 500+ | 65 | 5 |

---

## 2. 2048

### 2.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `2048` |
| 分类 | puzzle |
| 渲染方式 | DOM (React) |
| 操作方式 | 方向键 / WASD / 滑动手势 |

### 2.2 游戏规则
- 4×4 网格，初始随机生成2个数字（2或4）
- 滑动时所有数字向该方向移动，相同数字合并
- 每次有效移动后随机空位生成一个新数字（90%概率为2，10%为4）
- 合并出 2048 即为胜利，无法移动则失败

### 2.3 数据结构
```typescript
interface Game2048State {
  board: number[][];        // 4×4 数字矩阵
  score: number;
  bestScore: number;
  isGameOver: boolean;
  isWin: boolean;
  moveCount: number;
}
```

### 2.4 核心算法
```
移动算法 (以左移为例):
1. 对每一行:
   a. 过滤掉0，得到非零数组
   b. 从左到右遍历，相邻相同则合并
      [2,2,4,4] → [4,_,8,_] → [4,8,_,_]
   c. 补0到原长度
2. 检查是否有变化（与移动前比较）
3. 如有变化，在随机空位生成新数字
4. 检查游戏状态（是否胜利/失败）

失败检测:
- 所有格子非0 且
- 水平方向无相邻相同 且
- 垂直方向无相邻相同
```

### 2.5 视觉设计
| 数字 | 背景色 | 文字色 |
|------|--------|--------|
| 2 | #eee4da | #776e65 |
| 4 | #ede0c8 | #776e65 |
| 8 | #f2b179 | #f9f6f2 |
| 16 | #f59563 | #f9f6f2 |
| 32 | #f67c5f | #f9f6f2 |
| 64 | #f65e3b | #f9f6f2 |
| 128 | #edcf72 | #f9f6f2 |
| 256 | #edcc61 | #f9f6f2 |
| 512 | #edc850 | #f9f6f2 |
| 1024 | #edc53f | #f9f6f2 |
| 2048 | #edc22e | #f9f6f2 |

- 合并动画：数字弹跳放大 → 缩回
- 新数字出现：淡入 + 轻微放大
- 移动动画：CSS transition 0.15s

### 2.6 扩展模式
- **6×6 模式**：目标 4096，更大的棋盘
- **限时模式**：3分钟内尽可能高分
- **挑战模式**：预设布局，限定步数达到目标

---

## 3. 扫雷 (Minesweeper)

### 3.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `minesweeper` |
| 分类 | puzzle |
| 渲染方式 | DOM (React) |
| 操作方式 | 左键揭开 / 右键标旗 / 长按标旗(移动端) |

### 3.2 游戏规则
- 网格中隐藏若干地雷，揭开非雷格子显示周围8格的雷数
- 揭开地雷则游戏失败
- 标旗标记疑似地雷的位置
- 揭开所有非雷格子即为胜利
- 首次点击保证安全（不会踩雷）

### 3.3 数据结构
```typescript
interface MinesweeperState {
  board: Cell[][];
  rows: number;
  cols: number;
  mineCount: number;
  flagCount: number;
  revealedCount: number;
  isGameOver: boolean;
  isWin: boolean;
  isFirstClick: boolean;
  startTime: number | null;
}

interface Cell {
  isMine: boolean;
  isRevealed: boolean;
  isFlagged: boolean;
  adjacentMines: number;  // 0-8
}
```

### 3.4 核心算法
```
首次点击安全算法:
1. 记录首次点击位置
2. 生成地雷时排除该位置及其周围8格
3. 生成后再计算所有格子的 adjacentMines

揭开算法 (递归洪水填充):
1. 如果格子是雷 → Game Over
2. 如果格子 adjacentMines > 0 → 只揭开该格
3. 如果格子 adjacentMines = 0 → 揭开该格 + 递归揭开周围8格

胜利检测:
revealedCount === rows * cols - mineCount

双击/中键快速揭开:
如果已揭开数字格周围旗数 === adjacentMines，则揭开周围未标旗格子
```

### 3.5 难度预设
| 难度 | 行×列 | 雷数 | 雷密度 |
|------|-------|------|--------|
| 初级 | 9×9 | 10 | 12.3% |
| 中级 | 16×16 | 40 | 15.6% |
| 高级 | 30×16 | 99 | 20.6% |
| 自定义 | 5-30 × 5-30 | 自定义 | - |

### 3.6 视觉设计
- 未揭开：凸起3D效果（浅灰）
- 已揭开：平坦（白色/浅色）
- 数字颜色：1蓝 2绿 3红 4深蓝 5暗红 6青 7黑 8灰
- 地雷：黑色圆形 + 红色背景
- 旗帜：红色三角旗
- 游戏结束时：错误标旗显示 ✕，未标记的雷全部显示

---

## 4. 数独 (Sudoku)

### 4.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `sudoku` |
| 分类 | puzzle |
| 渲染方式 | DOM (React) |
| 操作方式 | 点击格子 + 数字键 / 数字面板 |

### 4.2 游戏规则
- 9×9 网格分为9个3×3宫
- 部分格子预填数字（提示数）
- 玩家填入1-9，使得每行、每列、每宫数字不重复
- 全部正确填满即为胜利

### 4.3 数据结构
```typescript
interface SudokuState {
  puzzle: number[][];       // 初始题目（0表示空）
  solution: number[][];     // 完整答案
  current: number[][];      // 当前玩家填写状态
  notes: boolean[][][];     // 笔记 [row][col][1-9]
  selectedCell: Point | null;
  mistakes: number;
  maxMistakes: number;      // 默认3次
  hints: number;            // 剩余提示次数
  difficulty: 'easy' | 'medium' | 'hard' | 'expert';
  timer: number;
}
```

### 4.4 核心算法
```
数独生成算法:
1. 使用回溯法生成完整合法数独
2. 根据难度挖空:
   - easy: 挖 35-40 个
   - medium: 挖 41-50 个
   - hard: 挖 51-55 个
   - expert: 挖 56-60 个
3. 验证唯一解（回溯求解器计数，超过1解则回退）

冲突检测:
对当前填入的数字，检查同行/同列/同宫是否有相同数字

提示功能:
从 solution 中获取选中格子的正确答案
```

### 4.5 视觉设计
- 宫格线加粗（3×3边界）
- 选中格子高亮（同行/同列/同宫浅色高亮）
- 相同数字高亮
- 冲突数字标红
- 预填数字：深色粗体
- 玩家填入：蓝色
- 笔记模式：小号数字 3×3 排列在格子内

---

## 5. 消消乐 (Match-3)

### 5.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `match3` |
| 分类 | casual |
| 渲染方式 | Canvas 2D |
| 操作方式 | 点击/拖拽交换相邻元素 |

### 5.2 游戏规则
- 8×8 网格，6种颜色元素
- 交换相邻两个元素，形成3个或以上相同颜色连线即消除
- 交换后若无法形成连线则交换回原位
- 消除后上方元素下落，顶部生成新元素
- 连锁消除（cascade）额外加分
- 限时模式：60秒内尽可能高分

### 5.3 数据结构
```typescript
interface Match3State {
  board: (number | null)[][];  // 颜色ID矩阵，null表示空
  rows: number;
  cols: number;
  colorCount: number;
  score: number;
  combo: number;               // 连击数
  moves: number;               // 剩余步数（步数模式）
  timeLeft: number;            // 剩余时间（限时模式）
  isAnimating: boolean;        // 动画中不可操作
  selected: Point | null;
  mode: 'moves' | 'timed';
}

type GemType = 0 | 1 | 2 | 3 | 4 | 5; // 6种宝石
```

### 5.4 核心算法
```
初始化算法（保证无初始匹配）:
1. 随机填充每个格子
2. 检查是否形成3连，若是则重新生成该格
3. 重复直到无初始匹配

匹配检测:
1. 水平扫描：找连续3+相同颜色
2. 垂直扫描：找连续3+相同颜色
3. 返回所有匹配位置集合

消除与下落:
1. 标记所有匹配位置为 null
2. 从底部向上遍历每列:
   - 非空元素下落到最低空位
   - 顶部空位生成新随机元素
3. 下落完成后再次检测匹配（连锁）
4. 无新匹配则结束

交换验证:
1. 交换两个相邻元素
2. 检测是否有匹配
3. 无匹配 → 交换回原位
4. 有匹配 → 执行消除流程
```

### 5.5 视觉设计
- 6种宝石：红(圆)、蓝(菱)、绿(六角)、黄(星)、紫(三角)、橙(方)
- 选中：发光边框 + 轻微放大
- 消除：缩小 + 旋转 + 粒子效果
- 下落：弹性缓动动画
- 连击：屏幕中央显示 "Combo x3!" 等文字

### 5.6 计分规则
| 消除数 | 基础分 | 连击倍率 |
|--------|--------|----------|
| 3消 | 30 | ×1 |
| 4消 | 60 | ×1.5 |
| 5消 | 100 | ×2 |
| 6消+ | 150 | ×3 |
| 连击2 | - | ×1.5 |
| 连击3 | - | ×2 |
| 连击4+ | - | ×3 |

---

## 6. 记忆翻牌 (Memory)

### 6.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `memory` |
| 分类 | casual |
| 渲染方式 | DOM (React) |
| 操作方式 | 点击翻牌 |

### 6.2 游戏规则
- N 对卡牌正面朝下排列
- 每次翻开两张，相同则配对成功保持翻开
- 不同则短暂展示后翻回
- 全部配对成功即为胜利
- 记录翻牌次数和时间

### 6.3 数据结构
```typescript
interface MemoryState {
  cards: Card[];
  flippedIndices: number[];    // 当前翻开的卡牌索引（最多2）
  matchedPairs: number;        // 已配对数
  totalPairs: number;
  moves: number;               // 翻牌次数
  timer: number;
  isLocked: boolean;           // 翻牌动画中锁定操作
}

interface Card {
  id: number;
  symbol: string;              // 配对标识
  isFlipped: boolean;
  isMatched: boolean;
}
```

### 6.4 难度预设
| 难度 | 网格 | 对数 |
|------|------|------|
| 简单 | 4×3 | 6对 |
| 普通 | 4×4 | 8对 |
| 困难 | 6×4 | 12对 |
| 专家 | 6×6 | 18对 |

### 6.5 视觉设计
- 卡牌背面：统一花纹（深蓝+几何图案）
- 卡牌正面：彩色 emoji 或图标
- 翻转动画：CSS 3D transform (rotateY)
- 配对成功：绿色发光 + 轻微弹跳
- 配对失败：红色闪烁 + 翻回

---

## 7. Flappy Bird

### 7.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `flappy` |
| 分类 | action |
| 渲染方式 | Canvas 2D |
| 操作方式 | 空格键 / 点击 / 触摸 |

### 7.2 游戏规则
- 小鸟受重力下落，点击/空格使其向上跳跃
- 管道从右向左移动，上下各一根，中间留缝隙
- 小鸟穿过缝隙得分，碰到管道或地面/天花板则游戏结束
- 管道间距随分数增加逐渐缩小

### 7.3 数据结构
```typescript
interface FlappyState {
  bird: {
    x: number;
    y: number;
    velocity: number;        // 垂直速度
    rotation: number;        // 旋转角度
    width: number;
    height: number;
  };
  pipes: Pipe[];
  score: number;
  bestScore: number;
  gameState: 'ready' | 'playing' | 'over';
  gravity: number;
  jumpForce: number;
  pipeSpeed: number;
  pipeGap: number;           // 管道缝隙高度
  groundY: number;
}

interface Pipe {
  x: number;
  topHeight: number;         // 上管道高度
  gap: number;               // 缝隙高度
  scored: boolean;           // 是否已计分
  width: number;
}
```

### 7.4 核心算法
```
物理模型:
- 重力: velocity += gravity * deltaTime
- 位置: y += velocity * deltaTime
- 跳跃: velocity = -jumpForce
- 旋转: rotation = clamp(velocity * 3, -30°, 90°)

管道生成:
- 每隔 pipeSpacing 像素生成一对管道
- topHeight 随机范围: [minTop, maxTop]
- gap 随分数递减: gap = max(minGap, baseGap - score * 0.5)

碰撞检测 (AABB):
- 小鸟矩形 vs 上管道矩形
- 小鸟矩形 vs 下管道矩形
- 小鸟 y < 0 或 y > groundY

计分:
- 小鸟 x 超过管道 x + width 且 !scored → score++
```

### 7.5 视觉设计
- 背景：渐变天空 + 移动的云朵 + 远山
- 小鸟：像素风/卡通风，翅膀扇动动画
- 管道：绿色管道，带高光和阴影
- 地面：棕色 + 移动的草地纹理
- 分数：大号白色数字，带黑色描边
- 死亡效果：屏幕闪白 + 小鸟下坠旋转

---

## 8. 打砖块 (Breakout)

### 8.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `breakout` |
| 分类 | action |
| 渲染方式 | Canvas 2D |
| 操作方式 | 鼠标移动 / 触摸移动 / 方向键 |

### 8.2 游戏规则
- 底部挡板左右移动反弹球
- 球碰到砖块则消除该砖块
- 球落到底部（挡板未接住）则失去一条命
- 消除所有砖块进入下一关
- 3条命，全部用完则游戏结束

### 8.3 数据结构
```typescript
interface BreakoutState {
  paddle: {
    x: number;
    y: number;
    width: number;
    height: number;
    speed: number;
  };
  ball: {
    x: number;
    y: number;
    radius: number;
    dx: number;               // x方向速度
    dy: number;               // y方向速度
    speed: number;
  };
  bricks: Brick[];
  lives: number;
  score: number;
  level: number;
  gameState: 'ready' | 'playing' | 'over' | 'win';
}

interface Brick {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  hits: number;               // 需要击打次数
  maxHits: number;
  points: number;             // 消除得分
  powerUp?: PowerUpType;      // 掉落道具
}

type PowerUpType = 'wide' | 'multi' | 'slow' | 'life';
```

### 8.4 核心算法
```
球运动:
- x += dx * deltaTime
- y += dy * deltaTime

碰撞检测:
1. 墙壁: 左右墙反弹(dx = -dx), 顶墙反弹(dy = -dy)
2. 挡板:
   - 球底部碰到挡板顶部 → dy = -dy
   - 根据碰撞点在挡板的位置调整 dx:
     左端 → dx偏左, 右端 → dx偏右, 中间 → 垂直反弹
3. 砖块:
   - 球与砖块矩形碰撞 → 反弹 + 砖块 hits--
   - hits === 0 → 消除砖块 + 得分
   - 随机掉落道具

道具效果:
- wide: 挡板宽度 ×1.5，持续10秒
- multi: 分裂出2个额外球
- slow: 球速 ×0.7，持续8秒
- life: 额外 +1 生命

关卡设计:
- 每关砖块排列不同，难度递增
- 高关卡出现多击砖块(2击/3击)
- 球速随关卡增加
```

### 8.5 视觉设计
- 砖块颜色：红(1击) → 橙(1击) → 黄(1击) → 绿(2击) → 蓝(2击) → 紫(3击)
- 多击砖块：显示裂纹效果
- 球：白色圆形，带运动拖尾
- 挡板：渐变色圆角矩形
- 道具下落：带发光的图标
- 消除效果：砖块碎裂粒子

### 8.6 关卡设计
```
第1关: 5行×8列，全1击砖块
第2关: 6行×8列，顶部2行2击
第3关: 7行×8列，顶部3行2击+1行3击
第4关: 菱形排列，混合击打次数
第5关: 心形排列，大量3击砖块
```

---

## 9. 俄罗斯方块 (Tetris)

### 9.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `tetris` |
| 分类 | puzzle |
| 渲染方式 | Canvas 2D |
| 操作方式 | 方向键移动/旋转 / 空格硬降 / 滑动手势 |

### 9.2 游戏规则
- 7种标准方块（I/O/T/S/Z/J/L）从顶部下落
- 玩家旋转和移动方块，使其填满整行消除
- 消除行数越多得分越高，4行消除（Tetris）得分最高
- 方块堆到顶部则游戏结束
- 每消除10行升一级，速度递增

### 9.3 数据结构
```typescript
interface TetrisState {
  board: number[][];         // 10×20 网格，0为空，1-7为方块类型
  currentPiece: Piece;       // 当前方块
  nextPiece: Piece;          // 下一个方块
  score: number;
  level: number;
  lines: number;             // 已消除行数
  isPlaying: boolean;
  isGameOver: boolean;
}

interface Piece {
  type: 0 | 1 | 2 | 3 | 4 | 5 | 6;  // I/O/T/S/Z/J/L
  shape: number[][];         // 方块形状矩阵
  x: number;
  y: number;
  rotation: number;          // 旋转状态 0-3
}
```

### 9.4 核心算法
```
方块旋转 (SRS简化版):
1. 旋转形状矩阵
2. 检查旋转后是否碰撞
3. 如碰撞，尝试墙踢偏移（±1, ±2格）
4. 全部失败则不旋转

消行检测:
1. 遍历每行，检查是否全部填满
2. 消除满行，上方行下移
3. 根据消除行数计分

幽灵方块:
1. 从当前位置向下逐行检测碰撞
2. 最早碰撞位置即为幽灵方块位置
```

### 9.5 计分规则
| 消除行数 | 基础分 | 乘以等级 |
|----------|--------|----------|
| 1行 | 100 | ×level |
| 2行 | 300 | ×level |
| 3行 | 500 | ×level |
| 4行(Tetris) | 800 | ×level |

### 9.6 视觉设计
- 7种方块颜色：I(青)、O(黄)、T(紫)、S(绿)、Z(红)、J(蓝)、L(橙)
- 幽灵方块：半透明显示
- 网格线：微弱可见
- 消行粒子效果
- 侧边面板显示分数、等级、行数、下一个方块

---

## 10. 五子棋 (Gomoku)

### 10.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `gomoku` |
| 分类 | strategy |
| 渲染方式 | Canvas 2D |
| 操作方式 | 点击交叉点落子 / 触摸落子 |

### 10.2 游戏规则
- 15×15 棋盘，黑白双方交替落子
- 玩家执黑先手，AI执白
- 先在横/竖/斜方向形成五子连珠者获胜
- 棋盘下满无五连则平局

### 10.3 数据结构
```typescript
interface GomokuState {
  board: (0 | 1 | 2)[][];   // 15×15，0空/1黑/2白
  currentPlayer: 1 | 2;
  isGameOver: boolean;
  winner: 0 | 1 | 2 | null; // 0=平局
  lastMove: Point | null;
  winLine: Point[] | null;   // 获胜连线
}
```

### 10.4 AI算法
```
评估函数:
1. 检查必胜点（己方四连→五连）
2. 检查必堵点（对方四连→堵住）
3. 综合评估进攻与防守分数:
   - 活四: 100000
   - 冲四: 10000
   - 活三: 5000
   - 眠三: 500
   - 活二: 200
   - 眠二: 50
4. 选择最高分位置落子
```

### 10.5 视觉设计
- 棋盘：木色背景 + 网格线
- 星位：天元 + 四角星（5个圆点）
- 黑子：深色渐变 + 阴影
- 白子：浅色渐变 + 阴影
- 最后落子：红色标记
- 悬停预览：半透明棋子
- 获胜连线：高亮显示

---

## 11. 弹球对战 (Pong)

### 11.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `pong` |
| 分类 | action |
| 渲染方式 | Canvas 2D |
| 操作方式 | 鼠标移动 / 方向键上下 / 触摸滑动 |

### 11.2 游戏规则
- 左侧玩家挡板，右侧AI挡板
- 球在场地内弹跳，碰到挡板反弹
- 球越过对方挡板则己方得分
- 先到7分者获胜
- 球速随回合数逐渐增加

### 11.3 数据结构
```typescript
interface PongState {
  player: Paddle;
  ai: Paddle;
  ball: Ball;
  playerScore: number;
  aiScore: number;
  maxScore: number;          // 7
  gameState: 'ready' | 'playing' | 'over';
}

interface Paddle {
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
}

interface Ball {
  x: number;
  y: number;
  dx: number;
  dy: number;
  radius: number;
  speed: number;
}
```

### 11.4 AI算法
```
AI挡板追踪:
1. 球朝AI移动时：积极追踪球y坐标
2. 球远离AI时：缓慢回到中心
3. AI反应速度随难度微调
4. 追踪速度略低于球速，保持可击败性
```

### 11.5 视觉设计
- 玩家挡板：蓝色霓虹发光
- AI挡板：红色霓虹发光
- 球：紫色霓虹发光 + 粒子拖尾
- 中心虚线分隔
- 得分显示在顶部
- 碰撞粒子爆发效果

---

## 12. 打地鼠 (Whack-a-Mole)

### 12.1 基本信息
| 属性 | 值 |
|------|-----|
| 游戏ID | `whack` |
| 分类 | action |
| 渲染方式 | Canvas 2D |
| 操作方式 | 点击 / 触摸 |

### 12.2 游戏规则
- 3×3网格的地鼠洞
- 地鼠随机从洞中冒出，停留一段时间后缩回
- 点击地鼠得分，不同类型分值不同
- 60秒倒计时
- 连续命中获得连击加成

### 12.3 数据结构
```typescript
interface WhackState {
  holes: Hole[];              // 9个洞的状态
  score: number;
  timeLeft: number;           // 60秒
  combo: number;              // 连击数
  level: number;              // 难度等级
  isPlaying: boolean;
  isGameOver: boolean;
}

interface Hole {
  x: number;
  y: number;
  mole: Mole | null;          // 当前地鼠
}

interface Mole {
  type: 'normal' | 'golden' | 'bomb';
  progress: number;           // 冒出进度 0-1
  stayTime: number;           // 停留时间
  isHit: boolean;
}
```

### 12.4 地鼠类型
| 类型 | 分值 | 颜色 | 特征 |
|------|------|------|------|
| 普通 | +10 | 棕色 | 标准地鼠 |
| 金色 | +30 | 金色 | 带皇冠，出现概率低 |
| 炸弹 | -20 | 红色 | 带骷髅标记，击中扣分 |

### 12.5 连击系统
| 连击数 | 倍率 |
|--------|------|
| 1-2 | ×1 |
| 3-4 | ×2 |
| 5-6 | ×3 |
| 7+ | ×5 |

### 12.6 视觉设计
- 地鼠洞：深色椭圆
- 普通地鼠：棕色身体 + 眼睛 + 鼻子 + 腮红
- 金色地鼠：金色身体 + 皇冠
- 炸弹：红色 + 骷髅标记
- 命中效果：星星粒子爆发
- 错过效果：地鼠嘲笑动画
- 画布光标：锤子样式
