import React, { useEffect } from 'react';
import Taro from '@tarojs/taro';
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

const px = (n: number) => Taro.pxTransform(n);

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
          width: px(size * CELL_SIZE),
          height: px(size * CELL_SIZE),
        }}
      >
        {/* 网格背景 */}
        {grid.map((row, r) =>
          row.map((_, c) => (
            <View
              key={`bg-${r}-${c}`}
              className={styles.gridCell}
              style={{
                width: px(CELL_SIZE),
                height: px(CELL_SIZE),
                left: px(c * CELL_SIZE),
                top: px(r * CELL_SIZE),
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
                  width: px(CELL_SIZE),
                  height: px(CELL_SIZE),
                  left: px(c * CELL_SIZE),
                  top: px(r * CELL_SIZE),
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
              width: px(CELL_SIZE),
              height: px(CELL_SIZE),
              left: px(lastFired.col * CELL_SIZE),
              top: px(lastFired.row * CELL_SIZE),
              ['--fly-dx' as string]: px(flyStyle.dx),
              ['--fly-dy' as string]: px(flyStyle.dy),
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
