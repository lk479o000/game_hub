import type { MatchState, Placement } from '../types/game';
import { getPileCard, pileOptions } from './cards';
import { getWorldSockets } from './geometry';
import { listLegalPlacements } from './rules';
import { createRng } from '../utils/random';

export interface ScoredMove {
  placement: Placement;
  score: number;
}

function scoreMove(state: MatchState, playerIndex: number, placement: Placement): number {
  const target = state.board.find((c) => c.uid === placement.targetUid);
  if (!target) return -999;
  const socket = getWorldSockets(target).find((s) => s.index === placement.targetSocket);
  const dots = socket ? socket.dots : 0;
  const player = state.players[playerIndex];
  const card = getPileCard(player, placement.pile);

  let score = 0;
  if (target.owner === playerIndex) {
    // 盖住自己的点非常亏
    score -= dots * 2.4;
  } else if (target.owner >= 0) {
    // 盖住对手的点是主要收益
    score += dots * 2.6;
    // 优先压制当前领先的对手
    const opponent = state.players[target.owner];
    if (opponent) score += 0.15;
  } else {
    // 起始牌没有点，尽早离开起始牌
    score += 0.2;
  }

  if (card) {
    // 新牌自身的点数带来潜在收益
    score += card.totalDots * 0.22;
    // 若新牌的某个槽位会紧贴目标牌其他槽位，略微降低评分（未来容易被压）
    score += 0.1;
  }
  return score;
}

export function rankMoves(state: MatchState, playerIndex: number): ScoredMove[] {
  const player = state.players[playerIndex];
  if (!player) return [];
  const moves: ScoredMove[] = [];
  const piles = pileOptions(player);
  piles.forEach((pile) => {
    const card = getPileCard(player, pile);
    if (!card) return;
    const placements = listLegalPlacements(state, card, pile);
    placements.forEach((placement) => {
      moves.push({ placement, score: scoreMove(state, playerIndex, placement) });
    });
  });
  const rng = createRng((state.seed + state.turnCount * 7919 + playerIndex * 131) >>> 0);
  moves.forEach((m) => {
    m.score += rng() * 0.6;
  });
  moves.sort((a, b) => b.score - a.score);
  return moves;
}

export function chooseAiMove(state: MatchState, playerIndex: number): Placement | null {
  const moves = rankMoves(state, playerIndex);
  return moves.length > 0 ? moves[0].placement : null;
}

export function chooseHintMove(state: MatchState, playerIndex: number): Placement | null {
  const moves = rankMoves(state, playerIndex);
  return moves.length > 0 ? moves[0].placement : null;
}
