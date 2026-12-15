"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRng = createRng;
exports.randInt = randInt;
exports.pickOne = pickOne;
exports.shuffle = shuffle;
/** 可复现的伪随机数生成器（mulberry32） */
function createRng(seed) {
    let a = seed >>> 0;
    return function rng() {
        a += 0x6d2b79f5;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function randInt(rng, maxExclusive) {
    return Math.floor(rng() * maxExclusive);
}
function pickOne(rng, list) {
    return list[randInt(rng, list.length)];
}
function shuffle(rng, list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = randInt(rng, i + 1);
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}
