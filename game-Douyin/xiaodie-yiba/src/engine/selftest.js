"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const ai_1 = require("./ai");
const cards_1 = require("./cards");
const rules_1 = require("./rules");
const geometry_1 = require("./geometry");
function simulate(seed, playerCount) {
    const state = (0, rules_1.createMatch)(playerCount, seed);
    if (state.players.some((p) => p.deck.length !== 18)) {
        throw new Error('deck size mismatch');
    }
    const initialMoves = state.players.reduce((sum, p) => {
        return (sum +
            (0, cards_1.pileOptions)(p).reduce((s, pile) => {
                const card = (0, cards_1.getPileCard)(p, pile);
                return s + (card ? (0, rules_1.listLegalPlacements)(state, card, pile).length : 0);
            }, 0));
    }, 0);
    if (initialMoves === 0) {
        throw new Error('no initial legal move');
    }
    let freePlacements = 0;
    let guard = 0;
    while (!state.ended && guard < 500) {
        guard += 1;
        const move = (0, ai_1.chooseAiMove)(state, state.turn);
        if (move) {
            const ok = (0, rules_1.applyPlacement)(state, move);
            if (!ok)
                throw new Error(`apply failed at turn ${state.turnCount}`);
        }
        else {
            const player = state.players[state.turn];
            const piles = (0, cards_1.pileOptions)(player);
            if (piles.length === 0)
                throw new Error('no piles');
            const ok = (0, rules_1.applyFreePlacement)(state, piles[0]);
            if (!ok)
                throw new Error('free placement failed');
            freePlacements += 1;
        }
    }
    if (!state.ended)
        throw new Error('match did not finish');
    const result = (0, rules_1.computeResult)(state);
    const totalCards = state.board.filter((c) => c.owner >= 0).length;
    const expected = playerCount * 18;
    if (totalCards !== expected)
        throw new Error(`board card count ${totalCards} != ${expected}`);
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
    const state = (0, rules_1.createMatch)(2, 7);
    state.turn = 0;
    const card = state.players[0].deck[0];
    const spot = (0, rules_1.findFreeSpot)(state, card);
    if (!spot)
        throw new Error('free spot not found');
    const beforeBoard = state.board.length;
    const beforeDeck = state.players[0].deck.length;
    const ok = (0, rules_1.applyFreePlacement)(state, 'top');
    if (!ok)
        throw new Error('free placement failed');
    if (state.board.length !== beforeBoard + 1)
        throw new Error('free placement board count wrong');
    if (state.players[0].deck.length !== beforeDeck - 1)
        throw new Error('free placement deck count wrong');
    const placed = state.board[state.board.length - 1];
    const rect = (0, geometry_1.getCardRect)(placed);
    let overlap = 0;
    state.board.slice(0, -1).forEach((other) => {
        overlap += (0, geometry_1.intersectionArea)(rect, (0, geometry_1.getCardRect)(other)) / geometry_1.CARD_AREA;
    });
    if (overlap > 0.0001)
        throw new Error('free placement overlaps another card');
    if ((0, geometry_1.getWorldSockets)(placed).length !== 4)
        throw new Error('placed card socket count wrong');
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
        console.log(`seed=${out.seed} players=${out.playerCount} turns=${out.turns} free=${out.freePlacements} cards=${out.totalCards} winners=${out.winners} scores=[${out.scores}] initialMoves=${out.initialMoves}`);
    });
});
console.log(`OK, ${seeds.length * configs.length} matches in ${Date.now() - started}ms`);
