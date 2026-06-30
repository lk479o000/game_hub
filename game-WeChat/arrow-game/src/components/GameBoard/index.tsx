import React, { useEffect } from 'react';
import { View, Text } from '@tarojs/components';
import { Grid, Direction, DIR_EMOJI, CELL_SIZE } from '../../utils/levelConfig';
import { canExit, getSlideDistance } from '../../utils/gameLogic';
import ArrowCell from '../ArrowCell';
import styles from './index.module.scss';

interface FiredArrow {
  row: number;
  col: number;
  dir: Direction;
}

interface GameBoardProps {
  grid: Grid;
  size: number;
  moves: number;
  lastFired: FiredArrow | null;
  onCellTap: (row: number, col: number) => void;
  onFiredAnimEnd: () => void;
}

const GameBoard: React.FC<GameBoardProps> = ({
  grid,
  size,
  moves,
  lastFired,
  onCellTap,
  onFiredAnimEnd,
}) => {
  // 动画结束后清除 lastFired
  useEffect(() => {
    if (lastFired) {
      const timer = setTimeout(() => {
        onFiredAnimEnd();
      }, 450);
      return () => clearTimeout(timer);
    }
  }, [lastFired, onFiredAnimEnd]);

  // 飞行箭头位移距离
  const flyStyle = lastFired
    ? getSlideDistance(size, lastFired.row, lastFired.col, lastFired.dir, CELL_SIZE)
    : { dx: 0, dy: 0 };

  return (
    <View className={styles.container}>
      <View
        className={styles.board}
        style={{
          width: `${size * CELL_SIZE}rpx`,
          height: `${size * CELL_SIZE}rpx`,
        }}
      >
        {/* 网格背景 */}
        {grid.map((row, r) =>
          row.map((_, c) => (
            <View
              key={`bg-${r}-${c}`}
              className={styles.gridCell}
              style={{
                width: `${CELL_SIZE}rpx`,
                height: `${CELL_SIZE}rpx`,
                left: `${c * CELL_SIZE}rpx`,
                top: `${r * CELL_SIZE}rpx`,
              }}
            />
          ))
        )}

        {/* 箭头 */}
        {grid.map((row, r) =>
          row.map((cell, c) => {
            if (!cell) return null;
            const movable = canExit(grid, r, c);
            return (
              <View
                key={`arrow-${r}-${c}`}
                className={styles.arrowWrapper}
                style={{
                  width: `${CELL_SIZE}rpx`,
                  height: `${CELL_SIZE}rpx`,
                  left: `${c * CELL_SIZE}rpx`,
                  top: `${r * CELL_SIZE}rpx`,
                }}
              >
                <ArrowCell
                  dir={cell.dir}
                  movable={movable}
                  onTap={() => onCellTap(r, c)}
                />
              </View>
            );
          })
        )}

        {/* 飞行箭头滑出动画 */}
        {lastFired && (
          <View
            key={`fly-${moves}`}
            className={styles.flyingArrow}
            style={{
              width: `${CELL_SIZE}rpx`,
              height: `${CELL_SIZE}rpx`,
              left: `${lastFired.col * CELL_SIZE}rpx`,
              top: `${lastFired.row * CELL_SIZE}rpx`,
              ['--fly-dx' as string]: `${flyStyle.dx}rpx`,
              ['--fly-dy' as string]: `${flyStyle.dy}rpx`,
            } as React.CSSProperties}
          >
            <View className={styles.flyingArrowInner}>
              <Text className={styles.flyingArrowIcon}>{DIR_EMOJI[lastFired.dir]}</Text>
            </View>
          </View>
        )}
      </View>
    </View>
  );
};

export default React.memo(GameBoard);
