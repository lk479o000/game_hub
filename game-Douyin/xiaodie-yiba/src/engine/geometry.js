"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CARD_AREA = void 0;
exports.getDotOffsets = getDotOffsets;
exports.transformLocal = transformLocal;
exports.getCardSockets = getCardSockets;
exports.socketWorldPos = socketWorldPos;
exports.getWorldSockets = getWorldSockets;
exports.getWorldDots = getWorldDots;
exports.getCardRect = getCardRect;
exports.rectWidth = rectWidth;
exports.rectHeight = rectHeight;
exports.intersectionArea = intersectionArea;
exports.pointInRect = pointInRect;
exports.distance = distance;
exports.getBoardBounds = getBoardBounds;
exports.makeSocket = makeSocket;
exports.dotRadiusWorld = dotRadiusWorld;
const gameConfig_1 = require("../config/gameConfig");
exports.CARD_AREA = gameConfig_1.CARD_W * gameConfig_1.CARD_H;
const DOT_OFFSETS = [
    [],
    [{ x: 0, y: 0 }],
    [
        { x: -0.038, y: 0 },
        { x: 0.038, y: 0 },
    ],
    [
        { x: 0, y: -0.04 },
        { x: -0.045, y: 0.03 },
        { x: 0.045, y: 0.03 },
    ],
    [
        { x: -0.038, y: -0.038 },
        { x: 0.038, y: -0.038 },
        { x: -0.038, y: 0.038 },
        { x: 0.038, y: 0.038 },
    ],
];
function getDotOffsets(count) {
    const n = Math.max(0, Math.min(4, count));
    return DOT_OFFSETS[n];
}
/** 先水平镜像（翻面），再按 90° 步进旋转 */
function transformLocal(face, rotation, x, y) {
    const mx = face === 1 ? -x : x;
    const rad = (rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
        x: mx * cos - y * sin,
        y: mx * sin + y * cos,
    };
}
function getCardSockets(card) {
    return card.face === 1 ? card.card.backSockets : card.card.sockets;
}
function socketWorldPos(card, socket) {
    const p = transformLocal(card.face, card.rotation, socket.x, socket.y);
    return { x: card.x + p.x, y: card.y + p.y };
}
function getWorldSockets(card) {
    return getCardSockets(card).map((s) => {
        const p = socketWorldPos(card, s);
        return {
            index: s.index,
            kind: s.kind,
            style: s.style,
            dots: s.dots,
            x: p.x,
            y: p.y,
        };
    });
}
function getWorldDots(card) {
    const result = [];
    const sockets = getCardSockets(card);
    sockets.forEach((s) => {
        getDotOffsets(s.dots).forEach((off) => {
            const p = transformLocal(card.face, card.rotation, s.x + off.x, s.y + off.y);
            result.push({ x: card.x + p.x, y: card.y + p.y });
        });
    });
    return result;
}
function getCardRect(card) {
    const swapped = card.rotation === 90 || card.rotation === 270;
    const halfW = (swapped ? gameConfig_1.CARD_H : gameConfig_1.CARD_W) / 2;
    const halfH = (swapped ? gameConfig_1.CARD_W : gameConfig_1.CARD_H) / 2;
    return {
        minX: card.x - halfW,
        minY: card.y - halfH,
        maxX: card.x + halfW,
        maxY: card.y + halfH,
    };
}
function rectWidth(rect) {
    return rect.maxX - rect.minX;
}
function rectHeight(rect) {
    return rect.maxY - rect.minY;
}
function intersectionArea(a, b) {
    const w = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
    const h = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
    if (w <= 0 || h <= 0)
        return 0;
    return w * h;
}
function pointInRect(rect, p, margin = 0) {
    return (p.x >= rect.minX - margin &&
        p.x <= rect.maxX + margin &&
        p.y >= rect.minY - margin &&
        p.y <= rect.maxY + margin);
}
function distance(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
}
function getBoardBounds(board) {
    if (board.length === 0) {
        return { minX: -1, minY: -1, maxX: 1, maxY: 1 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    board.forEach((card) => {
        const r = getCardRect(card);
        minX = Math.min(minX, r.minX);
        minY = Math.min(minY, r.minY);
        maxX = Math.max(maxX, r.maxX);
        maxY = Math.max(maxY, r.maxY);
    });
    return { minX, minY, maxX, maxY };
}
function makeSocket(index, kind, dots, style) {
    return {
        index,
        x: index === 0 || index === 2 ? -gameConfig_1.SOCKET_INSET_X : gameConfig_1.SOCKET_INSET_X,
        y: index === 0 || index === 1 ? -gameConfig_1.SOCKET_INSET_Y : gameConfig_1.SOCKET_INSET_Y,
        kind,
        dots,
        style,
    };
}
function dotRadiusWorld() {
    return gameConfig_1.DOT_RADIUS;
}
