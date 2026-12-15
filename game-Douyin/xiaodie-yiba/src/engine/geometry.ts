import {
  CARD_H,
  CARD_W,
  DOT_RADIUS,
  SOCKET_INSET_X,
  SOCKET_INSET_Y,
} from '../config/gameConfig';
import type {
  CardFaceSide,
  PlacedCard,
  Point,
  Rect,
  Rotation,
  SocketDef,
  WorldSocket,
} from '../types/game';

export const CARD_AREA = CARD_W * CARD_H;

const DOT_OFFSETS: Point[][] = [
  [],
  [{ x: 0, y: 0 }],
  [
    { x: -0.038, y: 0 },
    { x: 0.038, y: 0 },
  ],
  [
    { x: 0, y: -0.04 },
    { x: -0.045, y: 0.03 },
    { x: 0.045, y: 0.03 },
  ],
  [
    { x: -0.038, y: -0.038 },
    { x: 0.038, y: -0.038 },
    { x: -0.038, y: 0.038 },
    { x: 0.038, y: 0.038 },
  ],
];

export function getDotOffsets(count: number): Point[] {
  const n = Math.max(0, Math.min(4, count));
  return DOT_OFFSETS[n];
}

/** 先水平镜像（翻面），再按 90° 步进旋转 */
export function transformLocal(face: CardFaceSide, rotation: Rotation, x: number, y: number): Point {
  const mx = face === 1 ? -x : x;
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: mx * cos - y * sin,
    y: mx * sin + y * cos,
  };
}

export function getCardSockets(card: PlacedCard): SocketDef[] {
  return card.face === 1 ? card.card.backSockets : card.card.sockets;
}

export function socketWorldPos(card: PlacedCard, socket: SocketDef): Point {
  const p = transformLocal(card.face, card.rotation, socket.x, socket.y);
  return { x: card.x + p.x, y: card.y + p.y };
}

export function getWorldSockets(card: PlacedCard): WorldSocket[] {
  return getCardSockets(card).map((s) => {
    const p = socketWorldPos(card, s);
    return {
      index: s.index,
      kind: s.kind,
      style: s.style,
      dots: s.dots,
      x: p.x,
      y: p.y,
    };
  });
}

export function getWorldDots(card: PlacedCard): Point[] {
  const result: Point[] = [];
  const sockets = getCardSockets(card);
  sockets.forEach((s) => {
    getDotOffsets(s.dots).forEach((off) => {
      const p = transformLocal(card.face, card.rotation, s.x + off.x, s.y + off.y);
      result.push({ x: card.x + p.x, y: card.y + p.y });
    });
  });
  return result;
}

export function getCardRect(card: PlacedCard): Rect {
  const swapped = card.rotation === 90 || card.rotation === 270;
  const halfW = (swapped ? CARD_H : CARD_W) / 2;
  const halfH = (swapped ? CARD_W : CARD_H) / 2;
  return {
    minX: card.x - halfW,
    minY: card.y - halfH,
    maxX: card.x + halfW,
    maxY: card.y + halfH,
  };
}

export function rectWidth(rect: Rect): number {
  return rect.maxX - rect.minX;
}

export function rectHeight(rect: Rect): number {
  return rect.maxY - rect.minY;
}

export function intersectionArea(a: Rect, b: Rect): number {
  const w = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const h = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  if (w <= 0 || h <= 0) return 0;
  return w * h;
}

export function pointInRect(rect: Rect, p: Point, margin = 0): boolean {
  return (
    p.x >= rect.minX - margin &&
    p.x <= rect.maxX + margin &&
    p.y >= rect.minY - margin &&
    p.y <= rect.maxY + margin
  );
}

export function distance(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function getBoardBounds(board: PlacedCard[]): Rect {
  if (board.length === 0) {
    return { minX: -1, minY: -1, maxX: 1, maxY: 1 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  board.forEach((card) => {
    const r = getCardRect(card);
    minX = Math.min(minX, r.minX);
    minY = Math.min(minY, r.minY);
    maxX = Math.max(maxX, r.maxX);
    maxY = Math.max(maxY, r.maxY);
  });
  return { minX, minY, maxX, maxY };
}

export function makeSocket(index: number, kind: SocketDef['kind'], dots: number, style: SocketDef['style']): SocketDef {
  return {
    index,
    x: index === 0 || index === 2 ? -SOCKET_INSET_X : SOCKET_INSET_X,
    y: index === 0 || index === 1 ? -SOCKET_INSET_Y : SOCKET_INSET_Y,
    kind,
    dots,
    style,
  };
}

export function dotRadiusWorld(): number {
  return DOT_RADIUS;
}
