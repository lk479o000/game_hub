import { DECK_SIZE } from '../config/gameConfig';
import type { CardDef, PlayerState, PileSide, ShapeKind, SocketDef } from '../types/game';
import { createRng, pickOne, shuffle } from '../utils/random';
import { makeSocket } from './geometry';

const KINDS: ShapeKind[] = ['triangle', 'square', 'rect'];

const DOT_WEIGHTS: Array<{ dots: number; weight: number }> = [
  { dots: 0, weight: 20 },
  { dots: 1, weight: 32 },
  { dots: 2, weight: 26 },
  { dots: 3, weight: 15 },
  { dots: 4, weight: 7 },
];

function rollDots(rng: () => number): number {
  let roll = rng() * 100;
  for (let i = 0; i < DOT_WEIGHTS.length; i += 1) {
    roll -= DOT_WEIGHTS[i].weight;
    if (roll <= 0) return DOT_WEIGHTS[i].dots;
  }
  return 1;
}

export interface DeckTemplateCard {
  sockets: SocketDef[];
  totalDots: number;
}

/** 生成所有玩家共用的 18 张牌面模板（公平：每人牌面布局相同，仅洗牌顺序不同） */
export function generateDeckTemplate(seed: number): DeckTemplateCard[] {
  const rng = createRng(seed);
  const cards: DeckTemplateCard[] = [];
  for (let i = 0; i < DECK_SIZE; i += 1) {
    const kinds = shuffle(rng, KINDS.concat([pickOne(rng, KINDS)]));
    const sockets: SocketDef[] = kinds.map((kind, index) => {
      const dots = rollDots(rng);
      const style = rng() < 0.5 ? 'solid' : 'hollow';
      return makeSocket(index, kind, dots, style);
    });
    cards.push({
      sockets,
      totalDots: sockets.reduce((sum, s) => sum + s.dots, 0),
    });
  }
  return cards;
}

function mirrorSockets(sockets: SocketDef[]): SocketDef[] {
  return sockets.map((s) => ({ ...s, x: -s.x }));
}

export function instantiateDeck(template: DeckTemplateCard[], owner: number): CardDef[] {
  const rng = createRng(9001 + owner * 131);
  const deck = template.map((tpl, index) => {
    const sockets = tpl.sockets.map((s) => ({ ...s }));
    return {
      id: `p${owner}-c${index}`,
      owner,
      sockets,
      backSockets: mirrorSockets(sockets),
      totalDots: tpl.totalDots,
    } satisfies CardDef;
  });
  return shuffle(rng, deck);
}

export function createStarterCard(): CardDef {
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
    backSockets: mirrorSockets(sockets),
    totalDots: 0,
  };
}

export function getPileCard(player: PlayerState, pile: PileSide): CardDef | null {
  if (player.deck.length === 0) return null;
  if (pile === 'top') return player.deck[0];
  return player.deck[player.deck.length - 1];
}

export function pileOptions(player: PlayerState): PileSide[] {
  if (player.deck.length === 0) return [];
  if (player.deck.length === 1) return ['top'];
  return ['top', 'bottom'];
}

export function removePileCard(player: PlayerState, pile: PileSide): CardDef | null {
  if (player.deck.length === 0) return null;
  if (pile === 'top') return player.deck.shift() ?? null;
  return player.deck.pop() ?? null;
}

export function isDeckEmpty(player: PlayerState): boolean {
  return player.deck.length === 0;
}
