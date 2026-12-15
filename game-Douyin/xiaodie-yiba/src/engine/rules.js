"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.makePlacedCard = makePlacedCard;
exports.validatePlacement = validatePlacement;
exports.listLegalPlacements = listLegalPlacements;
exports.placementsForTarget = placementsForTarget;
exports.buildOrientationOptions = buildOrientationOptions;
exports.listCandidateTargets = listCandidateTargets;
exports.playerHasLegalMove = playerHasLegalMove;
exports.findFreeSpot = findFreeSpot;
exports.applyPlacement = applyPlacement;
exports.applyFreePlacement = applyFreePlacement;
exports.computeScores = computeScores;
exports.computeResult = computeResult;
exports.determineStarter = determineStarter;
exports.createMatch = createMatch;
exports.visibleDotsByPlayer = visibleDotsByPlayer;
exports.autoPlayStep = autoPlayStep;
exports.totalRemainingCards = totalRemainingCards;
exports.expectedTotalCards = expectedTotalCards;
exports.cardCountOnBoard = cardCountOnBoard;
exports.getCardSize = getCardSize;
exports.countCoveredDots = countCoveredDots;
exports.cloneMatch = cloneMatch;
const gameConfig_1 = require("../config/gameConfig");
const cards_1 = require("./cards");
const geometry_1 = require("./geometry");
const ROTATIONS = [0, 90, 180, 270];
const FACES = [0, 1];
function buildContext(state) {
    const rects = new Map();
    const sockets = new Map();
    const dots = new Map();
    const allSockets = [];
    state.board.forEach((card) => {
        rects.set(card.uid, (0, geometry_1.getCardRect)(card));
        const ss = (0, geometry_1.getWorldSockets)(card);
        sockets.set(card.uid, ss);
        dots.set(card.uid, (0, geometry_1.getWorldDots)(card));
        ss.forEach((socket) => allSockets.push({ uid: card.uid, socket }));
    });
    return { rects, sockets, dots, allSockets };
}
function makePlacedCard(card, face, rotation, x, y, z, pile) {
    return { uid: `${card.id}-${z}`, card, owner: card.owner, face, rotation, x, y, z, pile };
}
function socketDotWorldPositions(card, local) {
    return (0, geometry_1.getDotOffsets)(local.dots).map((off) => {
        const p = (0, geometry_1.transformLocal)(card.face, card.rotation, local.x + off.x, local.y + off.y);
        return { x: card.x + p.x, y: card.y + p.y };
    });
}
function validatePlacement(state, card, placement, context) {
    const ctx = context || buildContext(state);
    const target = state.board.find((c) => c.uid === placement.targetUid);
    if (!target)
        return false;
    const targetRect = ctx.rects.get(target.uid);
    const targetSockets = ctx.sockets.get(target.uid);
    const targetDots = ctx.dots.get(target.uid);
    if (!targetRect || !targetSockets || !targetDots)
        return false;
    const placed = makePlacedCard(card, placement.face, placement.rotation, placement.x, placement.y, target.z + 1, placement.pile);
    const newRect = (0, geometry_1.getCardRect)(placed);
    if (newRect.minX < -gameConfig_1.WORLD_LIMIT ||
        newRect.minY < -gameConfig_1.WORLD_LIMIT ||
        newRect.maxX > gameConfig_1.WORLD_LIMIT ||
        newRect.maxY > gameConfig_1.WORLD_LIMIT) {
        return false;
    }
    const overlap = (0, geometry_1.intersectionArea)(newRect, targetRect) / geometry_1.CARD_AREA;
    if (overlap < gameConfig_1.MIN_OVERLAP_RATIO || overlap > gameConfig_1.MAX_OVERLAP_RATIO)
        return false;
    for (let i = 0; i < state.board.length; i += 1) {
        const other = state.board[i];
        if (other.uid === target.uid)
            continue;
        const otherRect = ctx.rects.get(other.uid);
        if (!otherRect)
            continue;
        if ((0, geometry_1.intersectionArea)(newRect, otherRect) / geometry_1.CARD_AREA > gameConfig_1.OTHER_CARD_OVERLAP_RATIO)
            return false;
    }
    const newSockets = (0, geometry_1.getWorldSockets)(placed);
    const sourceSocket = newSockets.find((s) => s.index === placement.sourceSocket);
    const targetSocket = targetSockets.find((s) => s.index === placement.targetSocket);
    if (!sourceSocket || !targetSocket)
        return false;
    if (sourceSocket.kind !== targetSocket.kind)
        return false;
    if ((0, geometry_1.distance)(sourceSocket, targetSocket) > 0.02)
        return false;
    // 目标牌上除被对齐槽位外，其它槽位不能被压住
    for (let i = 0; i < targetSockets.length; i += 1) {
        const s = targetSockets[i];
        if (s.index === targetSocket.index)
            continue;
        if ((0, geometry_1.pointInRect)(newRect, s, gameConfig_1.SOCKET_SIZE * 0.45))
            return false;
    }
    // 目标牌上除被对齐槽位外，其它圆点不能被压住
    const localTargetSockets = (0, geometry_1.getCardSockets)(target);
    const localTargetSocket = localTargetSockets.find((s) => s.index === targetSocket.index);
    const allowedDotKeys = new Set();
    if (localTargetSocket) {
        socketDotWorldPositions(target, localTargetSocket).forEach((p) => {
            allowedDotKeys.add(`${p.x.toFixed(4)},${p.y.toFixed(4)}`);
        });
    }
    for (let i = 0; i < targetDots.length; i += 1) {
        const d = targetDots[i];
        if (allowedDotKeys.has(`${d.x.toFixed(4)},${d.y.toFixed(4)}`))
            continue;
        if ((0, geometry_1.pointInRect)(newRect, d, gameConfig_1.DOT_RADIUS * 0.7))
            return false;
    }
    // 新牌其它槽位不能与已有槽位重合（一次只能压一个图形）
    for (let i = 0; i < newSockets.length; i += 1) {
        const s = newSockets[i];
        if (s.index === sourceSocket.index)
            continue;
        for (let j = 0; j < ctx.allSockets.length; j += 1) {
            const b = ctx.allSockets[j];
            if ((0, geometry_1.distance)(s, b.socket) < gameConfig_1.SOCKET_SIZE * 0.85)
                return false;
        }
    }
    // 新牌圆点不能压到已有槽位或已有圆点（对齐槽位本身除外）
    const newDots = (0, geometry_1.getWorldDots)(placed);
    for (let i = 0; i < newDots.length; i += 1) {
        const d = newDots[i];
        for (let j = 0; j < ctx.allSockets.length; j += 1) {
            const b = ctx.allSockets[j];
            if (b.uid === target.uid && b.socket.index === targetSocket.index)
                continue;
            if ((0, geometry_1.distance)(d, b.socket) < gameConfig_1.DOT_RADIUS + gameConfig_1.SOCKET_SIZE * 0.35)
                return false;
        }
        for (let j = 0; j < state.board.length; j += 1) {
            const other = state.board[j];
            if (other.uid === target.uid)
                continue;
            const otherDots = ctx.dots.get(other.uid) || [];
            for (let k = 0; k < otherDots.length; k += 1) {
                if ((0, geometry_1.distance)(d, otherDots[k]) < gameConfig_1.DOT_RADIUS * 1.6)
                    return false;
            }
        }
    }
    // 新牌圆点不能压到目标牌上除目标槽位以外的圆点
    for (let i = 0; i < targetDots.length; i += 1) {
        const d = targetDots[i];
        if (allowedDotKeys.has(`${d.x.toFixed(4)},${d.y.toFixed(4)}`))
            continue;
        for (let j = 0; j < newDots.length; j += 1) {
            if ((0, geometry_1.distance)(d, newDots[j]) < gameConfig_1.DOT_RADIUS * 1.6)
                return false;
        }
    }
    return true;
}
function placementKey(p) {
    return [p.face, p.rotation, Math.round(p.x * 1000), Math.round(p.y * 1000), p.targetUid, p.targetSocket].join('|');
}
function listLegalPlacements(state, card, pile) {
    if (!card)
        return [];
    const results = [];
    const seen = new Set();
    const context = buildContext(state);
    const maxZ = state.board.reduce((m, c) => Math.max(m, c.z), 0);
    const socketsByKind = {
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
            const srcSockets = (0, geometry_1.getWorldSockets)(temp);
            for (let s = 0; s < srcSockets.length; s += 1) {
                const src = srcSockets[s];
                const targets = socketsByKind[src.kind];
                for (let t = 0; t < targets.length; t += 1) {
                    const target = targets[t];
                    const placement = {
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
                    if (seen.has(key))
                        continue;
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
function placementsForTarget(placements, targetUid, targetSocket) {
    return placements.filter((p) => p.targetUid === targetUid && p.targetSocket === targetSocket);
}
/**
 * 固定「目标槽位 + 来源槽位」，枚举 8 种朝向（4 旋转 × 2 面），
 * 供玩家在预览时自由旋转/翻面，并实时显示是否合法。
 */
function buildOrientationOptions(state, card, pile, targetUid, targetSocket, sourceSocket) {
    const target = state.board.find((c) => c.uid === targetUid);
    if (!target)
        return [];
    const targetSockets = (0, geometry_1.getWorldSockets)(target);
    const targetPos = targetSockets.find((s) => s.index === targetSocket);
    if (!targetPos)
        return [];
    const options = [];
    FACES.forEach((face) => {
        ROTATIONS.forEach((rotation) => {
            const temp = makePlacedCard(card, face, rotation, 0, 0, 0, pile);
            const src = (0, geometry_1.getWorldSockets)(temp).find((s) => s.index === sourceSocket);
            if (!src)
                return;
            const placement = {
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
function listCandidateTargets(state, placements) {
    const map = new Map();
    placements.forEach((p) => {
        const target = state.board.find((c) => c.uid === p.targetUid);
        if (!target)
            return;
        const socket = (0, geometry_1.getWorldSockets)(target).find((s) => s.index === p.targetSocket);
        if (!socket)
            return;
        const key = `${p.targetUid}-${p.targetSocket}`;
        const existing = map.get(key);
        if (existing) {
            existing.count += 1;
        }
        else {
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
function playerHasLegalMove(state, playerIndex) {
    const player = state.players[playerIndex];
    if (!player)
        return false;
    const piles = (0, cards_1.pileOptions)(player);
    for (let i = 0; i < piles.length; i += 1) {
        const card = (0, cards_1.getPileCard)(player, piles[i]);
        if (!card)
            continue;
        if (listLegalPlacements(state, card, piles[i]).length > 0)
            return true;
    }
    return false;
}
function freeSpotValid(state, rect) {
    if (rect.minX < -gameConfig_1.WORLD_LIMIT || rect.minY < -gameConfig_1.WORLD_LIMIT || rect.maxX > gameConfig_1.WORLD_LIMIT || rect.maxY > gameConfig_1.WORLD_LIMIT) {
        return false;
    }
    for (let i = 0; i < state.board.length; i += 1) {
        const other = (0, geometry_1.getCardRect)(state.board[i]);
        const expanded = {
            minX: other.minX - gameConfig_1.FREE_PLACE_GAP,
            minY: other.minY - gameConfig_1.FREE_PLACE_GAP,
            maxX: other.maxX + gameConfig_1.FREE_PLACE_GAP,
            maxY: other.maxY + gameConfig_1.FREE_PLACE_GAP,
        };
        if ((0, geometry_1.intersectionArea)(rect, expanded) > 0)
            return false;
    }
    return true;
}
function findFreeSpot(state, card, face = 0, rotation = 0) {
    const temp = makePlacedCard(card, face, rotation, 0, 0, 0, 'top');
    const rect = (0, geometry_1.getCardRect)(temp);
    const halfW = (rect.maxX - rect.minX) / 2;
    const halfH = (rect.maxY - rect.minY) / 2;
    const bounds = (0, geometry_1.getBoardBounds)(state.board);
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    const pad = gameConfig_1.FREE_PLACE_GAP + 0.05;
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
        const candidateRect = {
            minX: p.x - halfW,
            minY: p.y - halfH,
            maxX: p.x + halfW,
            maxY: p.y + halfH,
        };
        if (freeSpotValid(state, candidateRect))
            return p;
    }
    for (let ring = 1; ring <= 10; ring += 1) {
        const radius = ring * 1.8;
        for (let a = 0; a < 12; a += 1) {
            const angle = (a / 12) * Math.PI * 2;
            const x = centerX + Math.cos(angle) * radius;
            const y = centerY + Math.sin(angle) * radius;
            const candidateRect = {
                minX: x - halfW,
                minY: y - halfH,
                maxX: x + halfW,
                maxY: y + halfH,
            };
            if (freeSpotValid(state, candidateRect))
                return { x, y };
        }
    }
    return null;
}
function applyPlacement(state, placement) {
    const player = state.players[state.turn];
    if (!player)
        return false;
    const expected = (0, cards_1.getPileCard)(player, placement.pile);
    if (!expected || expected.id !== placement.cardId)
        return false;
    if (!validatePlacement(state, expected, placement))
        return false;
    const card = (0, cards_1.removePileCard)(player, placement.pile);
    if (!card)
        return false;
    const z = state.board.reduce((m, c) => Math.max(m, c.z), 0) + 1;
    state.board.push(makePlacedCard(card, placement.face, placement.rotation, placement.x, placement.y, z, placement.pile));
    state.turnCount += 1;
    state.log.push(`${player.name} 从${placement.pile === 'top' ? '顶' : '底'}出牌 ${card.id}，覆盖 ${placement.targetUid} 的${placement.kind}`);
    advanceTurn(state);
    return true;
}
function applyFreePlacement(state, pile, face = 0, rotation = 0) {
    const player = state.players[state.turn];
    if (!player)
        return false;
    const card = (0, cards_1.getPileCard)(player, pile);
    if (!card)
        return false;
    const spot = findFreeSpot(state, card, face, rotation);
    if (!spot)
        return false;
    (0, cards_1.removePileCard)(player, pile);
    const z = state.board.reduce((m, c) => Math.max(m, c.z), 0) + 1;
    state.board.push(makePlacedCard(card, face, rotation, spot.x, spot.y, z, pile));
    state.turnCount += 1;
    state.log.push(`${player.name} 无处可放，单独放置 ${card.id}`);
    advanceTurn(state);
    return true;
}
function advanceTurn(state) {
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
function computeScores(state) {
    return state.players.map((player) => {
        let dots = 0;
        let cards = 0;
        state.board.forEach((card) => {
            if (card.owner !== player.index)
                return;
            cards += 1;
            const cardDots = (0, geometry_1.getWorldDots)(card);
            cardDots.forEach((dot) => {
                let covered = false;
                for (let i = 0; i < state.board.length; i += 1) {
                    const above = state.board[i];
                    if (above.z <= card.z)
                        continue;
                    if ((0, geometry_1.pointInRect)((0, geometry_1.getCardRect)(above), dot)) {
                        covered = true;
                        break;
                    }
                }
                if (!covered)
                    dots += 1;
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
function computeResult(state) {
    const scores = computeScores(state);
    const ranking = scores.slice().sort((a, b) => {
        if (b.dots !== a.dots)
            return b.dots - a.dots;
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
function determineStarter(players) {
    const values = players.map((p) => {
        const top = p.deck.length > 0 ? p.deck[0].totalDots : 99;
        const bottom = p.deck.length > 0 ? p.deck[p.deck.length - 1].totalDots : 99;
        return { index: p.index, min: Math.min(top, bottom), sum: top + bottom };
    });
    values.sort((a, b) => {
        if (a.min !== b.min)
            return a.min - b.min;
        if (a.sum !== b.sum)
            return a.sum - b.sum;
        return a.index - b.index;
    });
    return values.length > 0 ? values[0].index : 0;
}
function createStarterCard() {
    const sockets = [
        (0, geometry_1.makeSocket)(0, 'triangle', 0, 'solid'),
        (0, geometry_1.makeSocket)(1, 'square', 0, 'hollow'),
        (0, geometry_1.makeSocket)(2, 'rect', 0, 'hollow'),
        (0, geometry_1.makeSocket)(3, 'square', 0, 'solid'),
    ];
    return {
        id: 'starter',
        owner: -1,
        sockets,
        backSockets: sockets.map((s) => ({ ...s, x: -s.x })),
        totalDots: 0,
    };
}
function createMatch(playerCount = gameConfig_1.DEFAULT_PLAYER_COUNT, seed = Date.now() >>> 0, options = {}) {
    const count = Math.max(gameConfig_1.MIN_PLAYER_COUNT, Math.min(gameConfig_1.MAX_PLAYER_COUNT, playerCount));
    const template = (0, cards_1.generateDeckTemplate)(seed);
    const deckSize = Math.max(6, Math.min(gameConfig_1.DECK_SIZE, Math.floor(options.deckSize || gameConfig_1.DECK_SIZE)));
    const players = [];
    for (let i = 0; i < count; i += 1) {
        const color = gameConfig_1.COLOR_ORDER[i % gameConfig_1.COLOR_ORDER.length];
        players.push({
            index: i,
            name: gameConfig_1.PLAYER_NAMES[i] || `玩家${i + 1}`,
            color,
            symbol: gameConfig_1.PLAYER_COLORS[color].symbol,
            isHuman: i === 0,
            deck: (0, cards_1.instantiateDeck)(template, i).slice(0, deckSize),
        });
    }
    const starter = {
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
        deckSize,
        log: [`牌局开始：${players[starterIndex].name} 先手`],
    };
}
function visibleDotsByPlayer(state) {
    const scores = computeScores(state);
    return state.players.map((p) => { var _a, _b; return (_b = (_a = scores.find((s) => s.playerIndex === p.index)) === null || _a === void 0 ? void 0 : _a.dots) !== null && _b !== void 0 ? _b : 0; });
}
function autoPlayStep(state, choose) {
    if (state.ended)
        return false;
    const playerIndex = state.turn;
    const placement = choose(state, playerIndex);
    if (placement)
        return applyPlacement(state, placement);
    const player = state.players[playerIndex];
    const piles = (0, cards_1.pileOptions)(player);
    if (piles.length === 0)
        return false;
    return applyFreePlacement(state, piles[0]);
}
function totalRemainingCards(state) {
    return state.players.reduce((sum, p) => sum + p.deck.length, 0);
}
function expectedTotalCards(playerCount, deckSize = gameConfig_1.DECK_SIZE) {
    return playerCount * deckSize;
}
function cardCountOnBoard(state) {
    return state.board.filter((c) => c.owner >= 0).length;
}
function getCardSize(rotation) {
    const swapped = rotation === 90 || rotation === 270;
    return { w: swapped ? gameConfig_1.CARD_H : gameConfig_1.CARD_W, h: swapped ? gameConfig_1.CARD_W : gameConfig_1.CARD_H };
}
/**
 * 计算某次放置会压制多少对手圆点（用于「叠击」连击反馈）。
 * 只统计放置前仍然可见的对手圆点，不含自己与起始牌。
 */
function countCoveredDots(state, card, placement, playerIndex) {
    const maxZ = state.board.reduce((m, c) => Math.max(m, c.z), 0);
    const placed = makePlacedCard(card, placement.face, placement.rotation, placement.x, placement.y, maxZ + 1, placement.pile);
    const rect = (0, geometry_1.getCardRect)(placed);
    let dots = 0;
    const owners = new Set();
    state.board.forEach((other) => {
        if (other.owner < 0 || other.owner === playerIndex)
            return;
        const otherDots = (0, geometry_1.getWorldDots)(other);
        const otherRect = (0, geometry_1.getCardRect)(other);
        for (let i = 0; i < otherDots.length; i += 1) {
            const dot = otherDots[i];
            if (!(0, geometry_1.pointInRect)(rect, dot))
                continue;
            const alreadyCovered = state.board.some((above) => above.z > other.z && (0, geometry_1.pointInRect)((0, geometry_1.getCardRect)(above), dot));
            if (alreadyCovered)
                continue;
            if (!(0, geometry_1.pointInRect)(otherRect, dot))
                continue;
            dots += 1;
            owners.add(other.owner);
        }
    });
    return { dots, owners: Array.from(owners) };
}
/** 深拷贝对局状态，用于回溯快照 */
function cloneMatch(state) {
    return JSON.parse(JSON.stringify(state));
}
