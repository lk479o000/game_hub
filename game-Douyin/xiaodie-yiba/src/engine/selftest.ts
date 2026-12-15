import { chooseAiMove } from './ai';
import { pileOptions, getPileCard } from './cards';
import {
  createMatch,
  applyPlacement,
  applyFreePlacement,
  computeResult,
  listLegalPlacements,
  findFreeSpot,
} from './rules';
import { CARD_AREA, getCardRect, getWorldSockets, intersectionArea } from './geometry';

function simulate(seed: number, playerCount: number) {
  const state = createMatch(playerCount, seed);
  if (state.players.some((p) => p.deck.length !== 18)) {
    throw new Error('deck size mismatch');
  }
  const initialMoves = state.players.reduce((sum, p) => {
    return (
      sum +
      pileOptions(p).reduce((s, pile) => {
        const card = getPileCard(p, pile);
        return s + (card ? listLegalPlacements(state, card, pile).length : 0);
      }, 0)
    );
  }, 0);
  if (initialMoves === 0) {
    throw new Error('no initial legal move');
  }

  let freePlacements = 0;
  let guard = 0;
  while (!state.ended && guard < 500) {
    guard += 1;
    const move = chooseAiMove(state, state.turn);
    if (move) {
      const ok = applyPlacement(state, move);
      if (!ok) throw new Error(`apply failed at turn ${state.turnCount}`);
    } else {
      const player = state.players[state.turn];
      const piles = pileOptions(player);
      if (piles.length === 0) throw new Error('no piles');
      const ok = applyFreePlacement(state, piles[0]);
      if (!ok) throw new Error('free placement failed');
      freePlacements += 1;
    }
  }
  if (!state.ended) throw new Error('match did not finish');
  const result = computeResult(state);
  const totalCards = state.board.filter((c) => c.owner >= 0).length;
  const expected = playerCount * 18;
  if (totalCards !== expected) throw new Error(`board card count ${totalCards} != ${expected}`);
  return {
    seed,
    playerCount,
    turns: state.turnCount,
    freePlacements,
    totalCards,
    scores: result.scores.map((s) => `${s.name}:${s.dots}`).join(' '),
    winners: result.winnerIndexes.join(','),
    initialMoves,
  };
}

function testFreePlacement() {
  const state = createMatch(2, 7);
  state.turn = 0;
  const card = state.players[0].deck[0];
  const spot = findFreeSpot(state, card);
  if (!spot) throw new Error('free spot not found');
  const beforeBoard = state.board.length;
  const beforeDeck = state.players[0].deck.length;
  const ok = applyFreePlacement(state, 'top');
  if (!ok) throw new Error('free placement failed');
  if (state.board.length !== beforeBoard + 1) throw new Error('free placement board count wrong');
  if (state.players[0].deck.length !== beforeDeck - 1) throw new Error('free placement deck count wrong');
  const placed = state.board[state.board.length - 1];
  const rect = getCardRect(placed);
  let overlap = 0;
  state.board.slice(0, -1).forEach((other) => {
    overlap += intersectionArea(rect, getCardRect(other)) / CARD_AREA;
  });
  if (overlap > 0.0001) throw new Error('free placement overlaps another card');
  if (getWorldSockets(placed).length !== 4) throw new Error('placed card socket count wrong');
  return 'free placement OK';
}

console.log(testFreePlacement());

const seeds = [1, 2, 3, 42, 20261206];
const configs = [
  [2, 2],
  [3, 3],
  [4, 4],
];
const started = Date.now();
seeds.forEach((seed) => {
  configs.forEach((cfg) => {
    const out = simulate(seed, cfg[0]);
    console.log(
      `seed=${out.seed} players=${out.playerCount} turns=${out.turns} free=${out.freePlacements} cards=${out.totalCards} winners=${out.winners} scores=[${out.scores}] initialMoves=${out.initialMoves}`,
    );
  });
});
console.log(`OK, ${seeds.length * configs.length} matches in ${Date.now() - started}ms`);
