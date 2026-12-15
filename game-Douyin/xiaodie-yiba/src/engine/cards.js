"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateDeckTemplate = generateDeckTemplate;
exports.instantiateDeck = instantiateDeck;
exports.createStarterCard = createStarterCard;
exports.getPileCard = getPileCard;
exports.pileOptions = pileOptions;
exports.removePileCard = removePileCard;
exports.isDeckEmpty = isDeckEmpty;
const gameConfig_1 = require("../config/gameConfig");
const random_1 = require("../utils/random");
const geometry_1 = require("./geometry");
const KINDS = ['triangle', 'square', 'rect'];
const DOT_WEIGHTS = [
    { dots: 0, weight: 20 },
    { dots: 1, weight: 32 },
    { dots: 2, weight: 26 },
    { dots: 3, weight: 15 },
    { dots: 4, weight: 7 },
];
function rollDots(rng) {
    let roll = rng() * 100;
    for (let i = 0; i < DOT_WEIGHTS.length; i += 1) {
        roll -= DOT_WEIGHTS[i].weight;
        if (roll <= 0)
            return DOT_WEIGHTS[i].dots;
    }
    return 1;
}
/** 生成所有玩家共用的 18 张牌面模板（公平：每人牌面布局相同，仅洗牌顺序不同） */
function generateDeckTemplate(seed) {
    const rng = (0, random_1.createRng)(seed);
    const cards = [];
    for (let i = 0; i < gameConfig_1.DECK_SIZE; i += 1) {
        const kinds = (0, random_1.shuffle)(rng, KINDS.concat([(0, random_1.pickOne)(rng, KINDS)]));
        const sockets = kinds.map((kind, index) => {
            const dots = rollDots(rng);
            const style = rng() < 0.5 ? 'solid' : 'hollow';
            return (0, geometry_1.makeSocket)(index, kind, dots, style);
        });
        cards.push({
            sockets,
            totalDots: sockets.reduce((sum, s) => sum + s.dots, 0),
        });
    }
    return cards;
}
function mirrorSockets(sockets) {
    return sockets.map((s) => ({ ...s, x: -s.x }));
}
function instantiateDeck(template, owner) {
    const rng = (0, random_1.createRng)(9001 + owner * 131);
    const deck = template.map((tpl, index) => {
        const sockets = tpl.sockets.map((s) => ({ ...s }));
        return {
            id: `p${owner}-c${index}`,
            owner,
            sockets,
            backSockets: mirrorSockets(sockets),
            totalDots: tpl.totalDots,
        };
    });
    return (0, random_1.shuffle)(rng, deck);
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
        backSockets: mirrorSockets(sockets),
        totalDots: 0,
    };
}
function getPileCard(player, pile) {
    if (player.deck.length === 0)
        return null;
    if (pile === 'top')
        return player.deck[0];
    return player.deck[player.deck.length - 1];
}
function pileOptions(player) {
    if (player.deck.length === 0)
        return [];
    if (player.deck.length === 1)
        return ['top'];
    return ['top', 'bottom'];
}
function removePileCard(player, pile) {
    var _a, _b;
    if (player.deck.length === 0)
        return null;
    if (pile === 'top')
        return (_a = player.deck.shift()) !== null && _a !== void 0 ? _a : null;
    return (_b = player.deck.pop()) !== null && _b !== void 0 ? _b : null;
}
function isDeckEmpty(player) {
    return player.deck.length === 0;
}
