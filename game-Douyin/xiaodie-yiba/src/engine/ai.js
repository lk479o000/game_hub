"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rankMoves = rankMoves;
exports.chooseAiMove = chooseAiMove;
exports.chooseHintMove = chooseHintMove;
const cards_1 = require("./cards");
const geometry_1 = require("./geometry");
const rules_1 = require("./rules");
const random_1 = require("../utils/random");
function scoreMove(state, playerIndex, placement) {
    const target = state.board.find((c) => c.uid === placement.targetUid);
    if (!target)
        return -999;
    const socket = (0, geometry_1.getWorldSockets)(target).find((s) => s.index === placement.targetSocket);
    const dots = socket ? socket.dots : 0;
    const player = state.players[playerIndex];
    const card = (0, cards_1.getPileCard)(player, placement.pile);
    let score = 0;
    if (target.owner === playerIndex) {
        // 盖住自己的点非常亏
        score -= dots * 2.4;
    }
    else if (target.owner >= 0) {
        // 盖住对手的点是主要收益
        score += dots * 2.6;
        // 优先压制当前领先的对手
        const opponent = state.players[target.owner];
        if (opponent)
            score += 0.15;
    }
    else {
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
function rankMoves(state, playerIndex) {
    const player = state.players[playerIndex];
    if (!player)
        return [];
    const moves = [];
    const piles = (0, cards_1.pileOptions)(player);
    piles.forEach((pile) => {
        const card = (0, cards_1.getPileCard)(player, pile);
        if (!card)
            return;
        const placements = (0, rules_1.listLegalPlacements)(state, card, pile);
        placements.forEach((placement) => {
            moves.push({ placement, score: scoreMove(state, playerIndex, placement) });
        });
    });
    const rng = (0, random_1.createRng)((state.seed + state.turnCount * 7919 + playerIndex * 131) >>> 0);
    moves.forEach((m) => {
        m.score += rng() * 0.6;
    });
    moves.sort((a, b) => b.score - a.score);
    return moves;
}
function chooseAiMove(state, playerIndex) {
    const moves = rankMoves(state, playerIndex);
    return moves.length > 0 ? moves[0].placement : null;
}
function chooseHintMove(state, playerIndex) {
    const moves = rankMoves(state, playerIndex);
    return moves.length > 0 ? moves[0].placement : null;
}
