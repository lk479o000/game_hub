import type { GameBase, GameState, GameResult } from './types';

// 难度预设：空白格数量范围
interface DifficultyRange {
  minBlanks: number;
  maxBlanks: number;
  label: string;
}

const DIFFICULTIES: Record<string, DifficultyRange> = {
  easy: { minBlanks: 35, maxBlanks: 40, label: '简单' },
  normal: { minBlanks: 41, maxBlanks: 50, label: '普通' },
  hard: { minBlanks: 51, maxBlanks: 55, label: '困难' },
  expert: { minBlanks: 56, maxBlanks: 60, label: '专家' },
};

export class SudokuGame implements GameBase {
  private container: HTMLElement | null = null;
  private puzzle: number[][] = [];       // 初始谜题（0 = 空白）
  private solution: number[][] = [];     // 完整解答
  private current: number[][] = [];      // 玩家当前状态
  private notes: boolean[][][] = [];     // [row][col][1-9] 笔记标记
  private selectedCell: [number, number] | null = null;
  private mistakes = 0;
  private maxMistakes = 3;
  private hints = 3;
  private isNotesMode = false;
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private score = 0;
  private timer = 0;
  private timerInterval: number | null = null;
  private gameOverCallback: ((score: number, result?: GameResult) => void) | null = null;
  private difficulty: string = 'easy';
  private highScore = 0;

  // DOM 引用
  private gridEl: HTMLDivElement | null = null;
  private cellEls: HTMLDivElement[][] = [];
  private noteEls: HTMLSpanElement[][][] = [];  // [row][col][1-9]
  private timerEl: HTMLSpanElement | null = null;
  private mistakeEl: HTMLSpanElement | null = null;
  private hintBtnEl: HTMLButtonElement | null = null;
  private notesToggleEl: HTMLButtonElement | null = null;

  init(container: HTMLElement): void {
    this.container = container;
    this.renderShell();
  }

  start(): void {
    this.newGame();
  }

  pause(): void {
    if (!this.isPlaying || this.isPaused) return;
    this.isPaused = true;
    this.stopTimer();
    if (this.gridEl) {
      this.gridEl.style.opacity = '0.3';
      this.gridEl.style.pointerEvents = 'none';
    }
  }

  resume(): void {
    if (!this.isPlaying || !this.isPaused) return;
    this.isPaused = false;
    this.startTimer();
    if (this.gridEl) {
      this.gridEl.style.opacity = '1';
      this.gridEl.style.pointerEvents = 'auto';
    }
  }

  destroy(): void {
    this.stopTimer();
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.gridEl = null;
    this.cellEls = [];
    this.noteEls = [];
    this.timerEl = null;
    this.mistakeEl = null;
    this.hintBtnEl = null;
    this.notesToggleEl = null;
  }

  getScore(): number {
    return this.score;
  }

  getState(): GameState {
    const levelMap: Record<string, number> = { easy: 1, normal: 2, hard: 3, expert: 4 };
    return {
      score: this.score,
      level: levelMap[this.difficulty] || 1,
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
      isGameOver: this.isGameOver,
      highScore: this.highScore,
    };
  }

  onGameOver(callback: (score: number) => void): void {
    this.gameOverCallback = callback;
  }

  // ========== 私有方法 ==========

  private renderShell(): void {
    if (!this.container) return;
    this.container.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px;height:100%;overflow:auto;';

    // 难度按钮
    const diffBar = document.createElement('div');
    diffBar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;justify-content:center;';
    for (const key of ['easy', 'normal', 'hard', 'expert'] as const) {
      const btn = document.createElement('button');
      btn.textContent = DIFFICULTIES[key].label;
      btn.dataset.diff = key;
      btn.style.cssText = `padding:4px 12px;border-radius:6px;font-size:13px;cursor:pointer;border:2px solid transparent;transition:all 0.15s;background:${key === this.difficulty ? '#6366f1' : '#374151'};color:${key === this.difficulty ? '#fff' : '#94a3b8'};border-color:${key === this.difficulty ? '#818cf8' : 'transparent'};`;
      btn.addEventListener('click', () => {
        this.difficulty = key;
        this.updateDiffButtons();
        this.newGame();
      });
      diffBar.appendChild(btn);
    }
    wrapper.appendChild(diffBar);

    // 信息栏：错误数 | 重新开始 | 计时器
    const infoBar = document.createElement('div');
    infoBar.style.cssText = 'display:flex;align-items:center;gap:16px;font-size:14px;color:#e2e8f0;';

    const mistakeSpan = document.createElement('span');
    mistakeSpan.textContent = `❌ 0/${this.maxMistakes}`;
    this.mistakeEl = mistakeSpan;
    infoBar.appendChild(mistakeSpan);

    const restartBtn = document.createElement('button');
    restartBtn.textContent = '🔄 新游戏';
    restartBtn.style.cssText = 'padding:4px 12px;border-radius:6px;font-size:13px;cursor:pointer;background:#374151;color:#e2e8f0;border:1px solid #4a5568;';
    restartBtn.addEventListener('click', () => this.newGame());
    infoBar.appendChild(restartBtn);

    const timerSpan = document.createElement('span');
    timerSpan.textContent = '⏱ 0:00';
    this.timerEl = timerSpan;
    infoBar.appendChild(timerSpan);

    wrapper.appendChild(infoBar);

    // 9×9 网格
    const grid = document.createElement('div');
    grid.style.cssText = 'display:inline-grid;grid-template-columns:repeat(9,1fr);border:3px solid #6366f1;border-radius:4px;overflow:hidden;';
    this.gridEl = grid;
    wrapper.appendChild(grid);

    // 控制栏：笔记模式 | 擦除 | 提示
    const controlBar = document.createElement('div');
    controlBar.style.cssText = 'display:flex;gap:8px;align-items:center;';

    const notesBtn = document.createElement('button');
    notesBtn.textContent = '✏️ 笔记';
    notesBtn.style.cssText = 'padding:6px 14px;border-radius:6px;font-size:13px;cursor:pointer;background:#374151;color:#94a3b8;border:2px solid transparent;';
    notesBtn.addEventListener('click', () => {
      this.isNotesMode = !this.isNotesMode;
      this.updateNotesButton();
    });
    this.notesToggleEl = notesBtn;
    controlBar.appendChild(notesBtn);

    const eraseBtn = document.createElement('button');
    eraseBtn.textContent = '🧹 擦除';
    eraseBtn.style.cssText = 'padding:6px 14px;border-radius:6px;font-size:13px;cursor:pointer;background:#374151;color:#94a3b8;border:1px solid #4a5568;';
    eraseBtn.addEventListener('click', () => this.eraseCell());
    controlBar.appendChild(eraseBtn);

    const hintBtn = document.createElement('button');
    hintBtn.textContent = `💡 提示(${this.hints})`;
    hintBtn.style.cssText = 'padding:6px 14px;border-radius:6px;font-size:13px;cursor:pointer;background:#374151;color:#94a3b8;border:1px solid #4a5568;';
    hintBtn.addEventListener('click', () => this.useHint());
    this.hintBtnEl = hintBtn;
    controlBar.appendChild(hintBtn);

    wrapper.appendChild(controlBar);

    // 数字面板 1-9
    const numPad = document.createElement('div');
    numPad.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;justify-content:center;';
    for (let n = 1; n <= 9; n++) {
      const btn = document.createElement('button');
      btn.textContent = String(n);
      btn.style.cssText = 'width:40px;height:40px;border-radius:6px;font-size:18px;font-weight:bold;cursor:pointer;background:#374151;color:#e2e8f0;border:1px solid #4a5568;transition:background 0.1s;';
      btn.addEventListener('click', () => this.inputNumber(n));
      btn.addEventListener('mouseenter', () => { btn.style.background = '#4a5568'; });
      btn.addEventListener('mouseleave', () => { btn.style.background = '#374151'; });
      numPad.appendChild(btn);
    }
    wrapper.appendChild(numPad);

    this.container.appendChild(wrapper);
  }

  private newGame(): void {
    this.stopTimer();
    this.mistakes = 0;
    this.hints = 3;
    this.isNotesMode = false;
    this.isPlaying = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.score = 0;
    this.timer = 0;
    this.selectedCell = null;

    // 生成谜题
    this.generatePuzzle(this.difficulty);

    // 初始化笔记
    this.notes = [];
    for (let r = 0; r < 9; r++) {
      this.notes[r] = [];
      for (let c = 0; c < 9; c++) {
        this.notes[r][c] = new Array(10).fill(false); // 索引0不使用
      }
    }

    this.buildGrid();
    this.render();
    this.updateInfo();
    this.updateNotesButton();
    if (this.hintBtnEl) {
      this.hintBtnEl.textContent = `💡 提示(${this.hints})`;
    }
  }

  private buildGrid(): void {
    if (!this.gridEl) return;
    this.gridEl.innerHTML = '';
    this.cellEls = [];
    this.noteEls = [];

    const maxGridWidth = Math.min(window.innerWidth - 48, 420);
    const cellSize = Math.floor(maxGridWidth / 9);

    for (let r = 0; r < 9; r++) {
      this.cellEls[r] = [];
      this.noteEls[r] = [];
      for (let c = 0; c < 9; c++) {
        const cell = document.createElement('div');
        cell.style.cssText = `width:${cellSize}px;height:${cellSize}px;display:flex;align-items:center;justify-content:center;font-size:${Math.max(14, cellSize * 0.45)}px;cursor:pointer;user-select:none;position:relative;background:#1e293b;transition:background 0.1s;`;

        // 宫格边框：3×3边界加粗
        const borderRight = (c + 1) % 3 === 0 && c < 8 ? '2px solid #6366f1' : '1px solid #334155';
        const borderBottom = (r + 1) % 3 === 0 && r < 8 ? '2px solid #6366f1' : '1px solid #334155';
        cell.style.borderRight = borderRight;
        cell.style.borderBottom = borderBottom;
        if (c === 0) cell.style.borderLeft = '1px solid #334155';
        if (r === 0) cell.style.borderTop = '1px solid #334155';

        // 笔记容器（3×3 小格）
        const notesContainer = document.createElement('div');
        notesContainer.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);width:100%;height:100%;position:absolute;top:0;left:0;pointer-events:none;';
        this.noteEls[r][c] = [];
        for (let n = 1; n <= 9; n++) {
          const noteSpan = document.createElement('span');
          noteSpan.style.cssText = `display:flex;align-items:center;justify-content:center;font-size:${Math.max(7, cellSize * 0.17)}px;color:#6b7280;`;
          notesContainer.appendChild(noteSpan);
          this.noteEls[r][c][n] = noteSpan;
        }
        cell.appendChild(notesContainer);

        // 数值显示
        const valueSpan = document.createElement('span');
        valueSpan.style.cssText = 'position:relative;z-index:1;font-weight:bold;';
        // 标记在 span 自身上：render() 用 cell.querySelector('[data-value-span]') 查找后代节点
        valueSpan.dataset.valueSpan = 'true';
        cell.appendChild(valueSpan);

        // 点击选择
        cell.addEventListener('click', () => this.selectCell(r, c));

        this.gridEl!.appendChild(cell);
        this.cellEls[r][c] = cell;
      }
    }
  }

  private generatePuzzle(difficulty: string): void {
    // 生成完整棋盘
    const complete = this.generateCompleteBoard();
    this.solution = complete.map(row => [...row]);

    // 根据难度移除格子
    const range = DIFFICULTIES[difficulty] || DIFFICULTIES.easy;
    const blanks = range.minBlanks + Math.floor(Math.random() * (range.maxBlanks - range.minBlanks + 1));

    this.puzzle = complete.map(row => [...row]);
    const positions: [number, number][] = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        positions.push([r, c]);
      }
    }

    // 随机打乱位置
    for (let i = positions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [positions[i], positions[j]] = [positions[j], positions[i]];
    }

    let removed = 0;
    for (const [r, c] of positions) {
      if (removed >= blanks) break;
      const backup = this.puzzle[r][c];
      this.puzzle[r][c] = 0;
      if (this.countSolutions(this.puzzle) === 1) {
        removed++;
      } else {
        this.puzzle[r][c] = backup;
      }
    }

    this.current = this.puzzle.map(row => [...row]);
  }

  private countSolutions(board: number[][]): number {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (board[r][c] === 0) {
          let total = 0;
          for (let num = 1; num <= 9; num++) {
            if (this.isValid(board, r, c, num)) {
              board[r][c] = num;
              total += this.countSolutions(board);
              board[r][c] = 0;
              if (total >= 2) return total;
            }
          }
          return total;
        }
      }
    }
    return 1;
  }

  private generateCompleteBoard(): number[][] {
    const board: number[][] = Array.from({ length: 9 }, () => Array(9).fill(0));
    this.fillBoard(board);
    return board;
  }

  private fillBoard(board: number[][]): boolean {
    // 找到第一个空格
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (board[r][c] === 0) {
          // 随机顺序尝试数字
          const nums = this.shuffledNumbers();
          for (const num of nums) {
            if (this.isValid(board, r, c, num)) {
              board[r][c] = num;
              if (this.fillBoard(board)) return true;
              board[r][c] = 0;
            }
          }
          return false;
        }
      }
    }
    return true;
  }

  private shuffledNumbers(): number[] {
    const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = nums.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [nums[i], nums[j]] = [nums[j], nums[i]];
    }
    return nums;
  }

  private isValid(board: number[][], row: number, col: number, num: number): boolean {
    // 检查行
    for (let c = 0; c < 9; c++) {
      if (board[row][c] === num) return false;
    }
    // 检查列
    for (let r = 0; r < 9; r++) {
      if (board[r][col] === num) return false;
    }
    // 检查3×3宫
    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;
    for (let r = boxRow; r < boxRow + 3; r++) {
      for (let c = boxCol; c < boxCol + 3; c++) {
        if (board[r][c] === num) return false;
      }
    }
    return true;
  }

  private selectCell(row: number, col: number): void {
    if (this.isGameOver || this.isPaused) return;

    // 首次交互开始计时
    if (!this.isPlaying) {
      this.isPlaying = true;
      this.startTimer();
    }

    this.selectedCell = [row, col];
    this.render();
  }

  private inputNumber(num: number): void {
    if (this.isGameOver || this.isPaused) return;
    if (!this.selectedCell) return;

    const [r, c] = this.selectedCell;
    // 不能修改给定数字
    if (this.puzzle[r][c] !== 0) return;

    if (this.isNotesMode) {
      // 笔记模式：切换笔记标记
      this.notes[r][c][num] = !this.notes[r][c][num];
      // 如果输入了数字，清除该格的值
      if (this.current[r][c] !== 0) {
        this.current[r][c] = 0;
      }
    } else {
      // 正常模式：填入数字
      this.current[r][c] = num;
      // 清除该格笔记
      for (let n = 1; n <= 9; n++) {
        this.notes[r][c][n] = false;
      }

      // 检查是否正确
      if (num !== this.solution[r][c]) {
        this.mistakes++;
        if (this.mistakes >= this.maxMistakes) {
          this.handleGameOver();
          return;
        }
      } else {
        // 正确填入时，清除同行/列/宫中该数字的笔记
        this.clearRelatedNotes(r, c, num);
      }

      // 检查是否完成
      if (this.checkComplete()) {
        this.handleWin();
        return;
      }
    }

    this.render();
    this.updateInfo();
  }

  private eraseCell(): void {
    if (this.isGameOver || this.isPaused) return;
    if (!this.selectedCell) return;

    const [r, c] = this.selectedCell;
    if (this.puzzle[r][c] !== 0) return;

    this.current[r][c] = 0;
    for (let n = 1; n <= 9; n++) {
      this.notes[r][c][n] = false;
    }

    this.render();
  }

  private useHint(): void {
    if (this.isGameOver || this.isPaused) return;
    if (this.hints <= 0) return;
    if (!this.selectedCell) return;

    const [r, c] = this.selectedCell;
    if (this.puzzle[r][c] !== 0) return;
    if (this.current[r][c] === this.solution[r][c]) return;

    this.hints--;
    this.current[r][c] = this.solution[r][c];
    // 清除笔记
    for (let n = 1; n <= 9; n++) {
      this.notes[r][c][n] = false;
    }
    // 清除相关笔记
    this.clearRelatedNotes(r, c, this.solution[r][c]);

    if (this.hintBtnEl) {
      this.hintBtnEl.textContent = `💡 提示(${this.hints})`;
    }

    if (this.checkComplete()) {
      this.handleWin();
      return;
    }

    this.render();
  }

  private clearRelatedNotes(row: number, col: number, num: number): void {
    // 清除同行笔记
    for (let c = 0; c < 9; c++) {
      this.notes[row][c][num] = false;
    }
    // 清除同列笔记
    for (let r = 0; r < 9; r++) {
      this.notes[r][col][num] = false;
    }
    // 清除同宫笔记
    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;
    for (let r = boxRow; r < boxRow + 3; r++) {
      for (let c = boxCol; c < boxCol + 3; c++) {
        this.notes[r][c][num] = false;
      }
    }
  }

  private checkComplete(): boolean {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (this.current[r][c] !== this.solution[r][c]) return false;
      }
    }
    return true;
  }

  private handleWin(): void {
    this.isGameOver = true;
    this.isPlaying = false;
    this.stopTimer();

    // 计算分数：基础1000 - 错误*100 - 时间*0.5，最低0
    this.score = Math.max(0, Math.round(1000 - this.mistakes * 100 - this.timer * 0.5));
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }

    this.render();
    this.updateInfo();
    this.showGameOverMessage(true);

    if (this.gameOverCallback) {
      this.gameOverCallback(this.score, { win: true });
    }
  }

  private handleGameOver(): void {
    this.isGameOver = true;
    this.isPlaying = false;
    this.stopTimer();

    this.score = 0;

    this.render();
    this.updateInfo();
    this.showGameOverMessage(false);

    if (this.gameOverCallback) {
      this.gameOverCallback(this.score, { win: false });
    }
  }

  private showGameOverMessage(isWin: boolean): void {
    if (!this.gridEl || !this.gridEl.parentElement) return;

    const oldMsg = this.gridEl.parentElement.querySelector('.sudoku-msg');
    if (oldMsg) oldMsg.remove();

    const msg = document.createElement('div');
    msg.className = 'sudoku-msg';
    msg.style.cssText = 'text-align:center;padding:12px;font-size:18px;font-weight:bold;';
    msg.style.color = isWin ? '#22c55e' : '#ef4444';
    msg.textContent = isWin ? `🎉 恭喜完成！得分: ${this.score}` : `😞 错误过多！游戏结束`;
    this.gridEl.parentElement.appendChild(msg);
  }

  private render(): void {
    const selectedR = this.selectedCell?.[0] ?? -1;
    const selectedC = this.selectedCell?.[1] ?? -1;
    const selectedNum = this.selectedCell ? this.current[selectedR][selectedC] : 0;

    // 获取冲突位置
    const conflicts = this.getConflicts();

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cell = this.cellEls[r]?.[c];
        if (!cell) continue;

        const valueSpan = cell.querySelector('[data-value-span]') as HTMLSpanElement;
        const isGiven = this.puzzle[r][c] !== 0;
        const value = this.current[r][c];
        const isSelected = r === selectedR && c === selectedC;
        const isSameRowColBox = this.selectedCell !== null && (
          r === selectedR || c === selectedC ||
          (Math.floor(r / 3) === Math.floor(selectedR / 3) && Math.floor(c / 3) === Math.floor(selectedC / 3))
        );
        const isSameNumber = selectedNum !== 0 && value === selectedNum;
        const isConflict = conflicts.has(`${r},${c}`);

        // 背景色
        let bg = '#1e293b';
        if (isSelected) {
          bg = '#312e81'; // primary-500/50 类似
        } else if (isSameNumber) {
          bg = 'rgba(99,102,241,0.2)'; // primary-500/20
        } else if (isSameRowColBox) {
          bg = 'rgba(55,65,81,0.5)'; // dark-700/50
        }
        cell.style.background = bg;

        // 选中格边框
        if (isSelected) {
          cell.style.outline = '2px solid #6366f1';
          cell.style.outlineOffset = '-2px';
        } else {
          cell.style.outline = 'none';
        }

        // 值显示
        if (value !== 0) {
          valueSpan.textContent = String(value);
          valueSpan.style.display = '';
          // 隐藏笔记
          const notesContainer = cell.querySelector('div');
          if (notesContainer) notesContainer.style.display = 'none';

          // 颜色
          if (isGiven) {
            valueSpan.style.color = '#e2e8f0'; // dark-200
            valueSpan.style.fontWeight = 'bold';
          } else if (isConflict) {
            valueSpan.style.color = '#f87171'; // red-400
            valueSpan.style.fontWeight = 'bold';
          } else {
            valueSpan.style.color = '#818cf8'; // primary-400
            valueSpan.style.fontWeight = 'normal';
          }
        } else {
          valueSpan.textContent = '';
          valueSpan.style.display = 'none';

          // 显示笔记
          const notesContainer = cell.querySelector('div');
          if (notesContainer) {
            const hasNotes = this.notes[r][c].some((v, i) => i > 0 && v);
            notesContainer.style.display = hasNotes ? 'grid' : 'none';
            for (let n = 1; n <= 9; n++) {
              const noteEl = this.noteEls[r]?.[c]?.[n];
              if (noteEl) {
                noteEl.textContent = this.notes[r][c][n] ? String(n) : '';
              }
            }
          }
        }
      }
    }
  }

  private getConflicts(): Set<string> {
    const conflicts = new Set<string>();

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const val = this.current[r][c];
        if (val === 0) continue;
        if (this.puzzle[r][c] !== 0) continue; // 给定数字不检查

        // 检查行冲突
        for (let cc = 0; cc < 9; cc++) {
          if (cc !== c && this.current[r][cc] === val) {
            conflicts.add(`${r},${c}`);
          }
        }
        // 检查列冲突
        for (let rr = 0; rr < 9; rr++) {
          if (rr !== r && this.current[rr][c] === val) {
            conflicts.add(`${r},${c}`);
          }
        }
        // 检查宫冲突
        const boxRow = Math.floor(r / 3) * 3;
        const boxCol = Math.floor(c / 3) * 3;
        for (let rr = boxRow; rr < boxRow + 3; rr++) {
          for (let cc = boxCol; cc < boxCol + 3; cc++) {
            if (rr !== r || cc !== c) {
              if (this.current[rr][cc] === val) {
                conflicts.add(`${r},${c}`);
              }
            }
          }
        }
      }
    }

    return conflicts;
  }

  private updateInfo(): void {
    if (this.mistakeEl) {
      this.mistakeEl.textContent = `❌ ${this.mistakes}/${this.maxMistakes}`;
    }
    if (this.timerEl) {
      const min = Math.floor(this.timer / 60);
      const sec = this.timer % 60;
      this.timerEl.textContent = `⏱ ${min}:${sec.toString().padStart(2, '0')}`;
    }
  }

  private updateDiffButtons(): void {
    if (!this.container) return;
    const buttons = this.container.querySelectorAll('button[data-diff]');
    buttons.forEach((btn) => {
      const el = btn as HTMLButtonElement;
      const isActive = el.dataset.diff === this.difficulty;
      el.style.background = isActive ? '#6366f1' : '#374151';
      el.style.color = isActive ? '#fff' : '#94a3b8';
      el.style.borderColor = isActive ? '#818cf8' : 'transparent';
    });
  }

  private updateNotesButton(): void {
    if (!this.notesToggleEl) return;
    if (this.isNotesMode) {
      this.notesToggleEl.style.background = '#6366f1';
      this.notesToggleEl.style.color = '#fff';
      this.notesToggleEl.style.borderColor = '#818cf8';
    } else {
      this.notesToggleEl.style.background = '#374151';
      this.notesToggleEl.style.color = '#94a3b8';
      this.notesToggleEl.style.borderColor = 'transparent';
    }
  }

  private startTimer(): void {
    this.stopTimer();
    this.timerInterval = window.setInterval(() => {
      this.timer++;
      if (this.timerEl) {
        const min = Math.floor(this.timer / 60);
        const sec = this.timer % 60;
        this.timerEl.textContent = `⏱ ${min}:${sec.toString().padStart(2, '0')}`;
      }
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerInterval !== null) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }
}
