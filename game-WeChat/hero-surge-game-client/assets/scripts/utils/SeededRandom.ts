export class SeededRandom {
  private state: number

  constructor(seed: number) {
    this.state = seed
  }

  static fromDate(): SeededRandom {
    const today = new Date()
    const seed = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate()
    return new SeededRandom(seed)
  }

  next(): number {
    this.state = (this.state * 1664525 + 1013904223) & 0xFFFFFFFF
    return (this.state >>> 0) / 0xFFFFFFFF
  }
}

let overrideRng: SeededRandom | null = null
let originalRandom: (() => number) | null = null

export function setDailySeed(seed: number) {
  overrideRng = new SeededRandom(seed)
  originalRandom = Math.random
  Math.random = () => overrideRng!.next()
}

export function clearDailySeed() {
  if (originalRandom) {
    Math.random = originalRandom
    originalRandom = null
  }
  overrideRng = null
}

export function isDailyRun(): boolean {
  return overrideRng !== null
}

export function getDailyScoreMultiplier(): number {
  return 1.2
}