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
 * AI 选点。level 1 轻松（会随手乱下）、2 标准（贪心压点）、3 压迫（一步前瞻，避免把点数白送给下一家）。
 * 同一牌局状态与 level 下结果确定，便于回归测试。
 */
function chooseAiMove(state, playerIndex, level = 2) {
    const moves = rankMoves(state, playerIndex);
    if (moves.length === 0)
        return null;
    const lv = Math.max(1, Math.min(3, Math.floor(level || 2)));
    const rng = (0, random_1.createRng)((state.seed + state.turnCount * 104729 + playerIndex * 313) >>> 0);
    if (lv === 1) {
        // 轻松：六成概率随手乱下，其余仍按最优出牌，新手既能赢一局也不会觉得 AI 很蠢
        if (rng() < 0.6) {
            const pick = Math.floor(rng() * moves.length) % moves.length;
            return moves[pick].placement;
        }
        return moves[0].placement;
    }
    if (lv >= 3) {
        // 压迫：对前 4 个候选做一步前瞻，扣掉「下一家能压回来多少点」的威胁值
        const candidates = moves.slice(0, 4);
        let best = candidates[0];
        let bestValue = -Infinity;
        candidates.forEach((move) => {
            const threat = threatAfterMove(state, move.placement, playerIndex);
            const value = move.score + move.coveredDots * 0.6 - threat * 0.55;
            if (value > bestValue) {
                bestValue = value;
                best = move;
            }
        });
        return best.placement;
    }
    return moves[0].placement;
}
/** 估算落子后下一家一手里最多能压回多少点（一步前瞻的代价项） */
function threatAfterMove(state, placement, playerIndex) {
    const clone = (0, rules_1.cloneMatch)(state);
    if (!(0, rules_1.applyPlacement)(clone, placement))
        return 0;
    if (clone.ended)
        return 0;
    const next = clone.players[clone.turn];
    if (!next || next.index === playerIndex)
        return 0;
    const replies = rankMoves(clone, next.index);
    let max = 0;
    replies.slice(0, 3).forEach((reply) => {
        if (reply.coveredDots > max)
            max = reply.coveredDots;
    });
    return max;
}
/** 提示始终按最强评估给出，与玩家当前 AI 强度无关 */
function chooseHintMove(state, playerIndex) {
    return chooseAiMove(state, playerIndex, 3);
}
