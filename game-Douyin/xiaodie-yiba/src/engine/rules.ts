import {
  CARD_H,
  CARD_W,
  COLOR_ORDER,
  DECK_SIZE,
  DEFAULT_PLAYER_COUNT,
  DOT_RADIUS,
  FREE_PLACE_GAP,
  MAX_OVERLAP_RATIO,
  MAX_PLAYER_COUNT,
  MIN_OVERLAP_RATIO,
  MIN_PLAYER_COUNT,
  OTHER_CARD_OVERLAP_RATIO,
  PLAYER_COLORS,
  PLAYER_NAMES,
  SOCKET_SIZE,
  WORLD_LIMIT,
} from '../config/gameConfig';
import type {
  CardDef,
  CardFaceSide,
  MatchResult,
  MatchState,
  Placement,
  PlayerState,
  PlacedCard,
  PileSide,
  Point,
  Rect,
  Rotation,
  ScoreEntry,
  SocketDef,
  WorldSocket,
} from '../types/game';
import { generateDeckTemplate, getPileCard, instantiateDeck, pileOptions, removePileCard } from './cards';
import {
  CARD_AREA,
  distance,
  getBoardBounds,
  getCardRect,
  getCardSockets,
  getDotOffsets,
  getWorldDots,
  getWorldSockets,
  intersectionArea,
  makeSocket,
  pointInRect,
  transformLocal,
} from './geometry';

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const FACES: CardFaceSide[] = [0, 1];

interface BoardContext {
  rects: Map<string, Rect>;
  sockets: Map<string, WorldSocket[]>;
  dots: Map<string, Point[]>;
  allSockets: Array<{ uid: string; socket: WorldSocket }>;
}

function buildContext(state: MatchState): BoardContext {
  const rects = new Map<string, Rect>();
  const sockets = new Map<string, WorldSocket[]>();
  const dots = new Map<string, Point[]>();
  const allSockets: Array<{ uid: string; socket: WorldSocket }> = [];
  state.board.forEach((card) => {
    rects.set(card.uid, getCardRect(card));
    const ss = getWorldSockets(card);
    sockets.set(card.uid, ss);
    dots.set(card.uid, getWorldDots(card));
    ss.forEach((socket) => allSockets.push({ uid: card.uid, socket }));
  });
  return { rects, sockets, dots, allSockets };
}

export function makePlacedCard(
  card: CardDef,
  face: CardFaceSide,
  rotation: Rotation,
  x: number,
  y: number,
  z: number,
  pile: PileSide | 'starter',
): PlacedCard {
  return { uid: `${card.id}-${z}`, card, owner: card.owner, face, rotation, x, y, z, pile };
}

function socketDotWorldPositions(card: PlacedCard, local: SocketDef): Point[] {
  return getDotOffsets(local.dots).map((off) => {
    const p = transformLocal(card.face, card.rotation, local.x + off.x, local.y + off.y);
    return { x: card.x + p.x, y: card.y + p.y };
  });
}

export function validatePlacement(
  state: MatchState,
  card: CardDef,
  placement: Placement,
  context?: BoardContext,
): boolean {
  const ctx = context || buildContext(state);
  const target = state.board.find((c) => c.uid === placement.targetUid);
  if (!target) return false;
  const targetRect = ctx.rects.get(target.uid);
  const targetSockets = ctx.sockets.get(target.uid);
  const targetDots = ctx.dots.get(target.uid);
  if (!targetRect || !targetSockets || !targetDots) return false;

  const placed = makePlacedCard(
    card,
    placement.face,
    placement.rotation,
    placement.x,
    placement.y,
    target.z + 1,
    placement.pile,
  );
  const newRect = getCardRect(placed);
  if (
    newRect.minX < -WORLD_LIMIT ||
    newRect.minY < -WORLD_LIMIT ||
    newRect.maxX > WORLD_LIMIT ||
    newRect.maxY > WORLD_LIMIT
  ) {
    return false;
  }

  const overlap = intersectionArea(newRect, targetRect) / CARD_AREA;
  if (overlap < MIN_OVERLAP_RATIO || overlap > MAX_OVERLAP_RATIO) return false;

  for (let i = 0; i < state.board.length; i += 1) {
    const other = state.board[i];
    if (other.uid === target.uid) continue;
    const otherRect = ctx.rects.get(other.uid);
    if (!otherRect) continue;
    if (intersectionArea(newRect, otherRect) / CARD_AREA > OTHER_CARD_OVERLAP_RATIO) return false;
  }

  const newSockets = getWorldSockets(placed);
  const sourceSocket = newSockets.find((s) => s.index === placement.sourceSocket);
  const targetSocket = targetSockets.find((s) => s.index === placement.targetSocket);
  if (!sourceSocket || !targetSocket) return false;
  if (sourceSocket.kind !== targetSocket.kind) return false;
  if (distance(sourceSocket, targetSocket) > 0.02) return false;

  // 目标牌上除被对齐槽位外，其它槽位不能被压住
  for (let i = 0; i < targetSockets.length; i += 1) {
    const s = targetSockets[i];
    if (s.index === targetSocket.index) continue;
    if (pointInRect(newRect, s, SOCKET_SIZE * 0.45)) return false;
  }

  // 目标牌上除被对齐槽位外，其它圆点不能被压住
  const localTargetSockets = getCardSockets(target);
  const localTargetSocket = localTargetSockets.find((s) => s.index === targetSocket.index);
  const allowedDotKeys = new Set<string>();
  if (localTargetSocket) {
    socketDotWorldPositions(target, localTargetSocket).forEach((p) => {
      allowedDotKeys.add(`${p.x.toFixed(4)},${p.y.toFixed(4)}`);
    });
  }
  for (let i = 0; i < targetDots.length; i += 1) {
    const d = targetDots[i];
    if (allowedDotKeys.has(`${d.x.toFixed(4)},${d.y.toFixed(4)}`)) continue;
    if (pointInRect(newRect, d, DOT_RADIUS * 0.7)) return false;
  }

  // 新牌其它槽位不能与已有槽位重合（一次只能压一个图形）
  for (let i = 0; i < newSockets.length; i += 1) {
    const s = newSockets[i];
    if (s.index === sourceSocket.index) continue;
    for (let j = 0; j < ctx.allSockets.length; j += 1) {
      const b = ctx.allSockets[j];
      if (distance(s, b.socket) < SOCKET_SIZE * 0.85) return false;
    }
  }

  // 新牌圆点不能压到已有槽位或已有圆点（对齐槽位本身除外）
  const newDots = getWorldDots(placed);
  for (let i = 0; i < newDots.length; i += 1) {
    const d = newDots[i];
    for (let j = 0; j < ctx.allSockets.length; j += 1) {
      const b = ctx.allSockets[j];
      if (b.uid === target.uid && b.socket.index === targetSocket.index) continue;
      if (distance(d, b.socket) < DOT_RADIUS + SOCKET_SIZE * 0.35) return false;
    }
    for (let j = 0; j < state.board.length; j += 1) {
      const other = state.board[j];
      if (other.uid === target.uid) continue;
      const otherDots = ctx.dots.get(other.uid) || [];
      for (let k = 0; k < otherDots.length; k += 1) {
        if (distance(d, otherDots[k]) < DOT_RADIUS * 1.6) return false;
      }
    }
  }

  // 新牌圆点不能压到目标牌上除目标槽位以外的圆点
  for (let i = 0; i < targetDots.length; i += 1) {
    const d = targetDots[i];
    if (allowedDotKeys.has(`${d.x.toFixed(4)},${d.y.toFixed(4)}`)) continue;
    for (let j = 0; j < newDots.length; j += 1) {
      if (distance(d, newDots[j]) < DOT_RADIUS * 1.6) return false;
    }
  }

  return true;
}

function placementKey(p: Placement): string {
  return [p.face, p.rotation, Math.round(p.x * 1000), Math.round(p.y * 1000), p.targetUid, p.targetSocket].join('|');
}

export function listLegalPlacements(state: MatchState, card: CardDef, pile: PileSide): Placement[] {
  if (!card) return [];
  const results: Placement[] = [];
  const seen = new Set<string>();
  const context = buildContext(state);
  const maxZ = state.board.reduce((m, c) => Math.max(m, c.z), 0);

  const socketsByKind: Record<string, Array<{ uid: string; socket: WorldSocket }>> = {
    triangle: [],
    square: [],
    rect: [],
  };
  context.allSockets.forEach((item) => {
    socketsByKind[item.socket.kind].push(item);
  });

  for (let f = 0; f < FACES.length; f += 1) {
    const face = FACES[f];
    for (let r = 0; r < ROTATIONS.length; r += 1) {
      const rotation = ROTATIONS[r];
      const temp = makePlacedCard(card, face, rotation, 0, 0, maxZ + 1, pile);
      const srcSockets = getWorldSockets(temp);
      for (let s = 0; s < srcSockets.length; s += 1) {
        const src = srcSockets[s];
        const targets = socketsByKind[src.kind];
        for (let t = 0; t < targets.length; t += 1) {
          const target = targets[t];
          const placement: Placement = {
            pile,
            cardId: card.id,
            face,
            rotation,
            x: target.socket.x - src.x,
            y: target.socket.y - src.y,
            targetUid: target.uid,
            targetSocket: target.socket.index,
            sourceSocket: src.index,
            kind: src.kind,
          };
          const key = placementKey(placement);
          if (seen.has(key)) continue;
          if (validatePlacement(state, card, placement, context)) {
            seen.add(key);
            results.push(placement);
          }
        }
      }
    }
  }
  return results;
}

export function placementsForTarget(placements: Placement[], targetUid: string, targetSocket: number): Placement[] {
  return placements.filter((p) => p.targetUid === targetUid && p.targetSocket === targetSocket);
}

export interface OrientationOption {
  placement: Placement;
  legal: boolean;
}

/**
 * 固定「目标槽位 + 来源槽位」，枚举 8 种朝向（4 旋转 × 2 面），
 * 供玩家在预览时自由旋转/翻面，并实时显示是否合法。
 */
export function buildOrientationOptions(
  state: MatchState,
  card: CardDef,
  pile: PileSide,
  targetUid: string,
  targetSocket: number,
  sourceSocket: number,
): OrientationOption[] {
  const target = state.board.find((c) => c.uid === targetUid);
  if (!target) return [];
  const targetSockets = getWorldSockets(target);
  const targetPos = targetSockets.find((s) => s.index === targetSocket);
  if (!targetPos) return [];
  const options: OrientationOption[] = [];
  FACES.forEach((face) => {
    ROTATIONS.forEach((rotation) => {
      const temp = makePlacedCard(card, face, rotation, 0, 0, 0, pile);
      const src = getWorldSockets(temp).find((s) => s.index === sourceSocket);
      if (!src) return;
      const placement: Placement = {
        pile,
        cardId: card.id,
        face,
        rotation,
        x: targetPos.x - src.x,
        y: targetPos.y - src.y,
        targetUid,
        targetSocket,
        sourceSocket,
        kind: src.kind,
      };
      options.push({ placement, legal: validatePlacement(state, card, placement) });
    });
  });
  return options;
}

export interface CandidateTarget {
  targetUid: string;
  targetSocket: number;
  kind: string;
  x: number;
  y: number;
  count: number;
}

export function listCandidateTargets(state: MatchState, placements: Placement[]): CandidateTarget[] {
  const map = new Map<string, CandidateTarget>();
  placements.forEach((p) => {
    const target = state.board.find((c) => c.uid === p.targetUid);
    if (!target) return;
    const socket = getWorldSockets(target).find((s) => s.index === p.targetSocket);
    if (!socket) return;
    const key = `${p.targetUid}-${p.targetSocket}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, {
        targetUid: p.targetUid,
        targetSocket: p.targetSocket,
        kind: socket.kind,
        x: socket.x,
        y: socket.y,
        count: 1,
      });
    }
  });
  return Array.from(map.values());
}

export function playerHasLegalMove(state: MatchState, playerIndex: number): boolean {
  const player = state.players[playerIndex];
  if (!player) return false;
  const piles = pileOptions(player);
  for (let i = 0; i < piles.length; i += 1) {
    const card = getPileCard(player, piles[i]);
    if (!card) continue;
    if (listLegalPlacements(state, card, piles[i]).length > 0) return true;
  }
  return false;
}

function freeSpotValid(state: MatchState, rect: Rect): boolean {
  if (rect.minX < -WORLD_LIMIT || rect.minY < -WORLD_LIMIT || rect.maxX > WORLD_LIMIT || rect.maxY > WORLD_LIMIT) {
    return false;
  }
  for (let i = 0; i < state.board.length; i += 1) {
    const other = getCardRect(state.board[i]);
    const expanded: Rect = {
      minX: other.minX - FREE_PLACE_GAP,
      minY: other.minY - FREE_PLACE_GAP,
      maxX: other.maxX + FREE_PLACE_GAP,
      maxY: other.maxY + FREE_PLACE_GAP,
    };
    if (intersectionArea(rect, expanded) > 0) return false;
  }
  return true;
}

export function findFreeSpot(
  state: MatchState,
  card: CardDef,
  face: CardFaceSide = 0,
  rotation: Rotation = 0,
): { x: number; y: number } | null {
  const temp = makePlacedCard(card, face, rotation, 0, 0, 0, 'top');
  const rect = getCardRect(temp);
  const halfW = (rect.maxX - rect.minX) / 2;
  const halfH = (rect.maxY - rect.minY) / 2;
  const bounds = getBoardBounds(state.board);
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  const pad = FREE_PLACE_GAP + 0.05;

  const direct = [
    { x: bounds.maxX + halfW + pad, y: centerY },
    { x: bounds.minX - halfW - pad, y: centerY },
    { x: centerX, y: bounds.maxY + halfH + pad },
    { x: centerX, y: bounds.minY - halfH - pad },
    { x: bounds.maxX + halfW + pad, y: bounds.maxY + halfH + pad },
    { x: bounds.minX - halfW - pad, y: bounds.maxY + halfH + pad },
    { x: bounds.maxX + halfW + pad, y: bounds.minY - halfH - pad },
    { x: bounds.minX - halfW - pad, y: bounds.minY - halfH - pad },
  ];
  for (let i = 0; i < direct.length; i += 1) {
    const p = direct[i];
    const candidateRect: Rect = {
      minX: p.x - halfW,
      minY: p.y - halfH,
      maxX: p.x + halfW,
      maxY: p.y + halfH,
    };
    if (freeSpotValid(state, candidateRect)) return p;
  }

  for (let ring = 1; ring <= 10; ring += 1) {
    const radius = ring * 1.8;
    for (let a = 0; a < 12; a += 1) {
      const angle = (a / 12) * Math.PI * 2;
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      const candidateRect: Rect = {
        minX: x - halfW,
        minY: y - halfH,
        maxX: x + halfW,
        maxY: y + halfH,
      };
      if (freeSpotValid(state, candidateRect)) return { x, y };
    }
  }
  return null;
}

export function applyPlacement(state: MatchState, placement: Placement): boolean {
  const player = state.players[state.turn];
  if (!player) return false;
  const expected = getPileCard(player, placement.pile);
  if (!expected || expected.id !== placement.cardId) return false;
  if (!validatePlacement(state, expected, placement)) return false;
  const card = removePileCard(player, placement.pile);
  if (!card) return false;
  const z = state.board.reduce((m, c) => Math.max(m, c.z), 0) + 1;
  state.board.push(makePlacedCard(card, placement.face, placement.rotation, placement.x, placement.y, z, placement.pile));
  state.turnCount += 1;
  state.log.push(
    `${player.name} 从${placement.pile === 'top' ? '顶' : '底'}出牌 ${card.id}，覆盖 ${placement.targetUid} 的${placement.kind}`,
  );
  advanceTurn(state);
  return true;
}

export function applyFreePlacement(
  state: MatchState,
  pile: PileSide,
  face: CardFaceSide = 0,
  rotation: Rotation = 0,
): boolean {
  const player = state.players[state.turn];
  if (!player) return false;
  const card = getPileCard(player, pile);
  if (!card) return false;
  const spot = findFreeSpot(state, card, face, rotation);
  if (!spot) return false;
  removePileCard(player, pile);
  const z = state.board.reduce((m, c) => Math.max(m, c.z), 0) + 1;
  state.board.push(makePlacedCard(card, face, rotation, spot.x, spot.y, z, pile));
  state.turnCount += 1;
  state.log.push(`${player.name} 无处可放，单独放置 ${card.id}`);
  advanceTurn(state);
  return true;
}

function advanceTurn(state: MatchState) {
  if (state.players.every((p) => p.deck.length === 0)) {
    state.ended = true;
    return;
  }
  let next = state.turn;
  for (let i = 0; i < state.players.length; i += 1) {
    next = (next + 1) % state.players.length;
    if (state.players[next].deck.length > 0) {
      state.turn = next;
      return;
    }
  }
  state.ended = true;
}

export function computeScores(state: MatchState): ScoreEntry[] {
  return state.players.map((player) => {
    let dots = 0;
    let cards = 0;
    state.board.forEach((card) => {
      if (card.owner !== player.index) return;
      cards += 1;
      const cardDots = getWorldDots(card);
      cardDots.forEach((dot) => {
        let covered = false;
        for (let i = 0; i < state.board.length; i += 1) {
          const above = state.board[i];
          if (above.z <= card.z) continue;
          if (pointInRect(getCardRect(above), dot)) {
            covered = true;
            break;
          }
        }
        if (!covered) dots += 1;
      });
    });
    return {
      playerIndex: player.index,
      name: player.name,
      color: player.color,
      symbol: player.symbol,
      dots,
      cards,
      isHuman: player.isHuman,
    };
  });
}

export function computeResult(state: MatchState): MatchResult {
  const scores = computeScores(state);
  const ranking = scores.slice().sort((a, b) => {
    if (b.dots !== a.dots) return b.dots - a.dots;
    return a.playerIndex - b.playerIndex;
  });
  const max = ranking.length > 0 ? ranking[0].dots : 0;
  const winnerIndexes = scores.filter((s) => s.dots === max).map((s) => s.playerIndex);
  const human = scores.find((s) => s.isHuman);
  return {
    scores,
    ranking,
    winnerIndexes,
    humanRank: human ? ranking.findIndex((r) => r.playerIndex === human.playerIndex) + 1 : 0,
    humanScore: human ? human.dots : 0,
    isDraw: winnerIndexes.length > 1,
  };
}

export function determineStarter(players: PlayerState[]): number {
  const values = players.map((p) => {
    const top = p.deck.length > 0 ? p.deck[0].totalDots : 99;
    const bottom = p.deck.length > 0 ? p.deck[p.deck.length - 1].totalDots : 99;
    return { index: p.index, min: Math.min(top, bottom), sum: top + bottom };
  });
  values.sort((a, b) => {
    if (a.min !== b.min) return a.min - b.min;
    if (a.sum !== b.sum) return a.sum - b.sum;
    return a.index - b.index;
  });
  return values.length > 0 ? values[0].index : 0;
}

function createStarterCard(): CardDef {
  const sockets = [
    makeSocket(0, 'triangle', 0, 'solid'),
    makeSocket(1, 'square', 0, 'hollow'),
    makeSocket(2, 'rect', 0, 'hollow'),
    makeSocket(3, 'square', 0, 'solid'),
  ];
  return {
    id: 'starter',
    owner: -1,
    sockets,
    backSockets: sockets.map((s) => ({ ...s, x: -s.x })),
    totalDots: 0,
  };
}

export function createMatch(playerCount = DEFAULT_PLAYER_COUNT, seed = Date.now() >>> 0): MatchState {
  const count = Math.max(MIN_PLAYER_COUNT, Math.min(MAX_PLAYER_COUNT, playerCount));
  const template = generateDeckTemplate(seed);
  const players: PlayerState[] = [];
  for (let i = 0; i < count; i += 1) {
    const color = COLOR_ORDER[i % COLOR_ORDER.length];
    players.push({
      index: i,
      name: PLAYER_NAMES[i] || `玩家${i + 1}`,
      color,
      symbol: PLAYER_COLORS[color].symbol,
      isHuman: i === 0,
      deck: instantiateDeck(template, i),
    });
  }
  const starter: PlacedCard = {
    uid: 'starter-0',
    card: createStarterCard(),
    owner: -1,
    face: 0,
    rotation: 0,
    x: 0,
    y: 0,
    z: 0,
    pile: 'starter',
  };
  const starterIndex = determineStarter(players);
  return {
    players,
    board: [starter],
    turn: starterIndex,
    starterIndex,
    ended: false,
    turnCount: 0,
    seed,
    log: [`牌局开始：${players[starterIndex].name} 先手`],
  };
}

export function visibleDotsByPlayer(state: MatchState): number[] {
  const scores = computeScores(state);
  return state.players.map((p) => scores.find((s) => s.playerIndex === p.index)?.dots ?? 0);
}

export function autoPlayStep(
  state: MatchState,
  choose: (s: MatchState, playerIndex: number) => Placement | null,
): boolean {
  if (state.ended) return false;
  const playerIndex = state.turn;
  const placement = choose(state, playerIndex);
  if (placement) return applyPlacement(state, placement);
  const player = state.players[playerIndex];
  const piles = pileOptions(player);
  if (piles.length === 0) return false;
  return applyFreePlacement(state, piles[0]);
}

export function totalRemainingCards(state: MatchState): number {
  return state.players.reduce((sum, p) => sum + p.deck.length, 0);
}

export function expectedTotalCards(playerCount: number): number {
  return playerCount * DECK_SIZE;
}

export function cardCountOnBoard(state: MatchState): number {
  return state.board.filter((c) => c.owner >= 0).length;
}

export function getCardSize(rotation: Rotation): { w: number; h: number } {
  const swapped = rotation === 90 || rotation === 270;
  return { w: swapped ? CARD_H : CARD_W, h: swapped ? CARD_W : CARD_H };
}

export interface CoverResult {
  /** 新牌覆盖的、此前仍可见的对手圆点数 */
  dots: number;
  /** 被压制的对手座位号 */
  owners: number[];
}

/**
 * 计算某次放置会压制多少对手圆点（用于「叠击」连击反馈）。
 * 只统计放置前仍然可见的对手圆点，不含自己与起始牌。
 */
export function countCoveredDots(
  state: MatchState,
  card: CardDef,
  placement: Placement,
  playerIndex: number,
): CoverResult {
  const maxZ = state.board.reduce((m, c) => Math.max(m, c.z), 0);
  const placed = makePlacedCard(
    card,
    placement.face,
    placement.rotation,
    placement.x,
    placement.y,
    maxZ + 1,
    placement.pile,
  );
  const rect = getCardRect(placed);
  let dots = 0;
  const owners = new Set<number>();
  state.board.forEach((other) => {
    if (other.owner < 0 || other.owner === playerIndex) return;
    const otherDots = getWorldDots(other);
    const otherRect = getCardRect(other);
    for (let i = 0; i < otherDots.length; i += 1) {
      const dot = otherDots[i];
      if (!pointInRect(rect, dot)) continue;
      const alreadyCovered = state.board.some(
        (above) => above.z > other.z && pointInRect(getCardRect(above), dot),
      );
      if (alreadyCovered) continue;
      if (!pointInRect(otherRect, dot)) continue;
      dots += 1;
      owners.add(other.owner);
    }
  });
  return { dots, owners: Array.from(owners) };
}

/** 深拷贝对局状态，用于回溯快照 */
export function cloneMatch(state: MatchState): MatchState {
  return JSON.parse(JSON.stringify(state)) as MatchState;
}
