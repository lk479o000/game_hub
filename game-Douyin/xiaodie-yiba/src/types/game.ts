export type ShapeKind = 'triangle' | 'square' | 'rect';

export type ShapeStyle = 'solid' | 'hollow';

export type PileSide = 'top' | 'bottom';

export type CardFaceSide = 0 | 1;

export type Rotation = 0 | 90 | 180 | 270;

export type PlayerColorKey = 'blue' | 'red' | 'green' | 'orange' | 'purple' | 'pink';

/** 卡牌四个角槽位：0=左上，1=右上，2=左下，3=右下 */
export interface SocketDef {
  index: number;
  x: number;
  y: number;
  kind: ShapeKind;
  style: ShapeStyle;
  dots: number;
}

export interface CardDef {
  id: string;
  owner: number;
  sockets: SocketDef[];
  backSockets: SocketDef[];
  totalDots: number;
}

export interface PlacedCard {
  uid: string;
  card: CardDef;
  owner: number;
  face: CardFaceSide;
  rotation: Rotation;
  x: number;
  y: number;
  z: number;
  pile: PileSide | 'starter';
}

export interface PlayerState {
  index: number;
  name: string;
  color: PlayerColorKey;
  symbol: string;
  isHuman: boolean;
  /** 剩余牌堆：index 0 为顶牌，最后一项为底牌 */
  deck: CardDef[];
}

export interface Placement {
  pile: PileSide;
  cardId: string;
  face: CardFaceSide;
  rotation: Rotation;
  x: number;
  y: number;
  targetUid: string;
  targetSocket: number;
  sourceSocket: number;
  kind: ShapeKind;
}

export interface MatchState {
  players: PlayerState[];
  board: PlacedCard[];
  turn: number;
  starterIndex: number;
  ended: boolean;
  turnCount: number;
  seed: number;
  log: string[];
}

export interface ScoreEntry {
  playerIndex: number;
  name: string;
  color: PlayerColorKey;
  symbol: string;
  dots: number;
  cards: number;
  isHuman: boolean;
}

export interface MatchResult {
  scores: ScoreEntry[];
  ranking: ScoreEntry[];
  winnerIndexes: number[];
  humanRank: number;
  humanScore: number;
  isDraw: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface WorldSocket {
  index: number;
  kind: ShapeKind;
  style: ShapeStyle;
  dots: number;
  x: number;
  y: number;
}
