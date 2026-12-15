import { View, Text } from '@tarojs/components';
import type { CSSProperties } from 'react';
import { CARD_H, type PlayerColorDef } from '../config/gameConfig';
import type { CardDef, CardFaceSide, PlacedCard, Rotation } from '../types/game';

export function px(n: number): string {
  return `${Math.round(n * 100) / 100}px`;
}

export function shapeGlyph(kind: string, style: string): string {
  if (kind === 'triangle') return style === 'solid' ? '▲' : '△';
  if (kind === 'square') return style === 'solid' ? '■' : '□';
  return style === 'solid' ? '▬' : '▭';
}

interface DotsProps {
  count: number;
  size: number;
  color: string;
}

function Dots({ count, size, color }: DotsProps) {
  if (count <= 0) return null;
  const dot = Math.max(2, size * 0.038);
  const node = (key: number) => (
    <View
      key={key}
      style={{
        width: px(dot),
        height: px(dot),
        borderRadius: '50%',
        backgroundColor: color,
        margin: px(size * 0.008),
      }}
    />
  );
  return (
    <View
      style={{
        display: 'flex',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        width: px(size * 0.105),
      }}
    >
      {Array.from({ length: count }).map((_, i) => node(i))}
    </View>
  );
}

export interface CardFaceViewProps {
  card: CardDef;
  face: CardFaceSide;
  widthPx: number;
  heightPx: number;
  ownerColor?: PlayerColorDef;
  ghost?: boolean;
  dim?: boolean;
  highlight?: boolean;
  recent?: boolean;
  showBadge?: boolean;
  style?: CSSProperties;
  className?: string;
}

export function CardFaceView({
  card,
  face,
  widthPx,
  heightPx,
  ownerColor,
  ghost,
  dim,
  highlight,
  recent,
  showBadge = true,
  style,
  className,
}: CardFaceViewProps) {
  const color: PlayerColorDef =
    ownerColor || { key: 'blue', name: '', hex: '#e8edf7', dark: '#232a3d', light: '#ffffff', symbol: '●' };
  const mirrored = face === 1;
  const sockets = card.sockets;
  const cardStyle: CSSProperties = {
    width: px(widthPx),
    height: px(heightPx),
    borderRadius: px(widthPx * 0.075),
    borderWidth: px(Math.max(1.5, widthPx * 0.014)),
    borderStyle: 'solid',
    borderColor: highlight ? '#f5c451' : color.hex,
    background: `linear-gradient(160deg, ${color.dark} 0%, #101525 72%, #0b1020 100%)`,
    position: 'relative',
    overflow: 'hidden',
    opacity: ghost ? 0.72 : dim ? 0.82 : 1,
    boxShadow: highlight
      ? `0 0 ${px(widthPx * 0.12)} ${color.hex}`
      : recent
        ? `0 0 ${px(widthPx * 0.1)} rgba(255, 255, 255, 0.55)`
        : undefined,
    ...style,
  };

  return (
    <View className={className} style={cardStyle}>
      {/* 内部标题带，增加层次 */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: px(heightPx * 0.16),
          background: `linear-gradient(180deg, ${color.hex}22, transparent)`,
        }}
      />
      {sockets.map((socket) => {
        const leftPercent = 50 + socket.x * 100;
        const topPercent = 50 + (socket.y / CARD_H) * 100;
        const box = widthPx * 0.255;
        return (
          <View
            key={socket.index}
            style={{
              position: 'absolute',
              left: `${leftPercent}%`,
              top: `${topPercent}%`,
              width: px(box),
              height: px(box),
              transform: 'translate(-50%, -50%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={{
                fontSize: px(widthPx * 0.155),
                lineHeight: px(widthPx * 0.17),
                color: color.hex,
                fontWeight: 700,
              }}
            >
              {shapeGlyph(socket.kind, socket.style)}
            </Text>
            <Dots count={socket.dots} size={widthPx} color="#f7fbff" />
          </View>
        );
      })}
      {showBadge && (
        <View
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: px(widthPx * 0.24),
            height: px(widthPx * 0.24),
            transform: `translate(-50%, -50%)${mirrored ? ' scaleX(-1)' : ''}`,
            borderRadius: px(widthPx * 0.06),
            borderWidth: px(Math.max(1, widthPx * 0.01)),
            borderStyle: 'solid',
            borderColor: `${color.hex}88`,
            backgroundColor: 'rgba(3, 7, 18, 0.62)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            style={{
              fontSize: px(widthPx * 0.115),
              color: color.light,
              fontWeight: 700,
            }}
          >
            {card.owner < 0 ? 'X' : card.totalDots}
          </Text>
        </View>
      )}
      {/* 玩家颜色符号，颜色无障碍标识 */}
      {card.owner >= 0 && (
        <Text
          style={{
            position: 'absolute',
            right: px(widthPx * 0.05),
            bottom: px(widthPx * 0.02),
            fontSize: px(widthPx * 0.055),
            color: color.hex,
            opacity: 0.9,
          }}
        >
          {color.symbol}
        </Text>
      )}
    </View>
  );
}

export interface PlacedCardViewProps {
  placed: PlacedCard;
  ownerColor?: PlayerColorDef;
  screenX: number;
  screenY: number;
  widthPx: number;
  heightPx: number;
  zIndex: number;
  ghost?: boolean;
  highlight?: boolean;
  recent?: boolean;
  dim?: boolean;
  onClick?: () => void;
}

export function PlacedCardView({
  placed,
  ownerColor,
  screenX,
  screenY,
  widthPx,
  heightPx,
  zIndex,
  ghost,
  highlight,
  recent,
  dim,
  onClick,
}: PlacedCardViewProps) {
  const color = ownerColor;
  const face = placed.face;
  const rotation: Rotation = placed.rotation;
  return (
    <View
      onClick={onClick}
      style={{
        position: 'absolute',
        left: px(screenX - widthPx / 2),
        top: px(screenY - heightPx / 2),
        width: px(widthPx),
        height: px(heightPx),
        zIndex,
        transform: `rotate(${rotation}deg) scaleX(${face === 1 ? -1 : 1})`,
        transformOrigin: 'center center',
        pointerEvents: ghost ? 'none' : 'auto',
      }}
    >
      <CardFaceView
        card={placed.card}
        face={face}
        widthPx={widthPx}
        heightPx={heightPx}
        ownerColor={color}
        ghost={ghost}
        highlight={highlight}
        recent={recent}
        dim={dim}
      />
    </View>
  );
}


