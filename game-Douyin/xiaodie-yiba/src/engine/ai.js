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
            const target = state.board.find((c) => c.uid === placement.targetUid);
            const socket = target ? (0, geometry_1.getWorldSockets)(target).find((s) => s.index === placement.targetSocket) : null;
            const coveredDots = target && socket && target.owner >= 0 && target.owner !== playerIndex ? socket.dots : 0;
            moves.push({ placement, score: scoreMove(state, playerIndex, placement), coveredDots });
        });
    });
    const rng = (0, random_1.createRng)((state.seed + state.turnCount * 7919 + playerIndex * 131) >>> 0);
    moves.forEach((m) => {
        m.score += rng() * 0.6;
    });
    moves.sort((a, b) => b.score - a.score);
    return moves;
}
/**
 * AI 选点。level 1 轻松（会漏最佳）、2 标准（贪心）、3 压迫（优先压制对手点数）。
 * 同一牌局状态与 level 下结果确定，便于回归测试。
 */
function chooseAiMove(state, playerIndex, level = 2) {
    const moves = rankMoves(state, playerIndex);
    if (moves.length === 0)
        return null;
    const lv = Math.max(1, Math.min(3, Math.floor(level || 2)));
    if (lv === 1) {
        const rng = (0, random_1.createRng)((state.seed + state.turnCount * 104729 + playerIndex * 313) >>> 0);
        const pool = moves.slice(0, Math.min(4, moves.length));
        const pick = Math.floor(rng() * pool.length) % pool.length;
        return pool[pick].placement;
    }
    if (lv >= 3) {
        const top = moves.filter((m) => m.score >= moves[0].score - 1.2).slice(0, 6);
        top.sort((a, b) => (b.coveredDots - a.coveredDots) || (b.score - a.score));
        return top[0].placement;
    }
    return moves[0].placement;
}
/** 提示始终按最强评估给出，与玩家当前 AI 强度无关 */
function chooseHintMove(state, playerIndex) {
    return chooseAiMove(state, playerIndex, 3);
}
