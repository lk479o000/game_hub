import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text } from '@tarojs/components';
import { BOARD_CARD_MIN_SCALE, PLAYER_COLORS } from '../config/gameConfig';
import type { CardDef, MatchState, Placement } from '../types/game';
import type { CandidateTarget } from '../engine/rules';
import { getBoardBounds } from '../engine/geometry';
import { CardFaceView, PlacedCardView, px, shapeGlyph } from './CardView';
import styles from './BoardView.module.scss';

interface SelectedTarget {
  uid: string;
  socket: number;
}

export interface BoardViewProps {
  match: MatchState;
  width: number;
  height: number;
  candidates: CandidateTarget[];
  selectedTarget: SelectedTarget | null;
  hintTarget: SelectedTarget | null;
  previewPlacement: Placement | null;
  previewLegal: boolean;
  previewCard: CardDef | null;
  onSelectTarget: (uid: string, socket: number) => void;
}

export default function BoardView({
  match,
  width,
  height,
  candidates,
  selectedTarget,
  hintTarget,
  previewPlacement,
  previewLegal,
  previewCard,
  onSelectTarget,
}: BoardViewProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const touch = useRef({ x: 0, y: 0, panX: 0, panY: 0, moved: false });

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [match.seed]);

  const bounds = useMemo(() => {
    const b = getBoardBounds(match.board);
    const pad = 0.6;
    return {
      minX: b.minX - pad,
      minY: b.minY - pad,
      maxX: b.maxX + pad,
      maxY: b.maxY + pad,
    };
  }, [match.board.length, match.turnCount]);

  const worldW = Math.max(1, bounds.maxX - bounds.minX);
  const worldH = Math.max(1, bounds.maxY - bounds.minY);
  const fitScale = Math.min((width - 30) / worldW, (height - 30) / worldH);
  const scale = Math.max(BOARD_CARD_MIN_SCALE, fitScale * zoom);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const toScreen = (x: number, y: number) => ({
    x: width / 2 + pan.x + (x - cx) * scale,
    y: height / 2 + pan.y + (y - cy) * scale,
  });

  const ownerColors = useMemo(() => {
    const map: Record<number, (typeof PLAYER_COLORS)[keyof typeof PLAYER_COLORS] | undefined> = {};
    match.players.forEach((p) => {
      map[p.index] = PLAYER_COLORS[p.color];
    });
    return map;
  }, [match.players]);

  const lastUid = useMemo(() => {
    if (match.board.length <= 1) return '';
    return match.board[match.board.length - 1].uid;
  }, [match.board.length, match.turnCount]);

  const onTouchStart = (e: any) => {
    const t = e.touches && e.touches[0];
    if (!t) return;
    touch.current = { x: t.clientX, y: t.clientY, panX: pan.x, panY: pan.y, moved: false };
  };

  const onTouchMove = (e: any) => {
    const t = e.touches && e.touches[0];
    if (!t) return;
    const dx = t.clientX - touch.current.x;
    const dy = t.clientY - touch.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) touch.current.moved = true;
    if (touch.current.moved) {
      setPan({ x: touch.current.panX + dx, y: touch.current.panY + dy });
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <View
      className={styles.board}
      style={{ width: px(width), height: px(height) }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
    >
      <View className={styles.gridLayer} />
      <View className={styles.vignette} />

      <View className={styles.boardInner} style={{ width: px(width), height: px(height) }}>
        {match.board.map((card) => {
          const p = toScreen(card.x, card.y);
          return (
            <PlacedCardView
              key={card.uid}
              placed={card}
              ownerColor={ownerColors[card.owner]}
              screenX={p.x}
              screenY={p.y}
              widthPx={scale}
              heightPx={scale * 1.4}
              zIndex={10 + card.z}
              recent={card.uid === lastUid}
            />
          );
        })}

        {previewPlacement && previewCard && (
          <View
            style={{
              position: 'absolute',
              left: px(toScreen(previewPlacement.x, previewPlacement.y).x - scale / 2),
              top: px(toScreen(previewPlacement.x, previewPlacement.y).y - (scale * 1.4) / 2),
              width: px(scale),
              height: px(scale * 1.4),
              zIndex: 500,
              transform: `rotate(${previewPlacement.rotation}deg) scaleX(${previewPlacement.face === 1 ? -1 : 1})`,
              transformOrigin: 'center center',
              pointerEvents: 'none',
            }}
          >
            <CardFaceView
              card={previewCard}
              face={previewPlacement.face}
              widthPx={scale}
              heightPx={scale * 1.4}
              ownerColor={PLAYER_COLORS[match.players[0]?.color || 'blue']}
              ghost
              highlight
              style={{
                borderColor: previewLegal ? '#3ddc97' : '#ff5d6c',
                boxShadow: `0 0 ${px(scale * 0.2)} ${previewLegal ? 'rgba(61,220,151,.8)' : 'rgba(255,93,108,.8)'}`,
              }}
            />
          </View>
        )}

        {candidates.map((c) => {
          const p = toScreen(c.x, c.y);
          const isSelected =
            selectedTarget && selectedTarget.uid === c.targetUid && selectedTarget.socket === c.targetSocket;
          const isHint = hintTarget && hintTarget.uid === c.targetUid && hintTarget.socket === c.targetSocket;
          const size = Math.max(26, scale * 0.3);
          return (
            <View
              key={`${c.targetUid}-${c.targetSocket}`}
              id={`candidate-${c.targetUid}-${c.targetSocket}`}
              className={`${styles.candidate} ${isSelected ? styles.candidateSelected : ''} ${
                isHint ? styles.candidateHint : ''
              }`}
              style={{
                left: px(p.x),
                top: px(p.y),
                width: px(size),
                height: px(size),
              }}
              onClick={(e) => {
                if (e && e.stopPropagation) e.stopPropagation();
                onSelectTarget(c.targetUid, c.targetSocket);
              }}
            >
              <Text className={styles.candidateGlyph}>{shapeGlyph(c.kind, 'solid')}</Text>
            </View>
          );
        })}
      </View>

      {previewPlacement && (
        <View className={`${styles.previewBadge} ${previewLegal ? styles.previewOk : styles.previewBad}`}>
          <Text className={styles.previewBadgeText}>
            {previewLegal
              ? `可放置 · 旋转 ${previewPlacement.rotation}°${previewPlacement.face === 1 ? ' · 翻面' : ''}`
              : '该朝向不合法'}
          </Text>
        </View>
      )}

      <View className={styles.zoomBar}>
        <View
          className={styles.zoomBtn}
          onClick={(e) => {
            if (e && e.stopPropagation) e.stopPropagation();
            setZoom((z) => Math.max(0.7, Math.round((z - 0.25) * 100) / 100));
          }}
        >
          <Text className={styles.zoomText}>−</Text>
        </View>
        <View
          className={styles.zoomBtn}
          onClick={(e) => {
            if (e && e.stopPropagation) e.stopPropagation();
            setZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100));
          }}
        >
          <Text className={styles.zoomText}>＋</Text>
        </View>
        <View
          className={styles.zoomBtnWide}
          onClick={(e) => {
            if (e && e.stopPropagation) e.stopPropagation();
            resetView();
          }}
        >
          <Text className={styles.zoomText}>适配</Text>
        </View>
      </View>

      <View className={styles.legend}>
        <Text className={styles.legendText}>拖动查看 · 金色形状=可覆盖落点</Text>
      </View>
    </View>
  );
}
