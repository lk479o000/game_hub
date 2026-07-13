export class InputSystem {
  private touchStartX: number = 0
  private isTouching: boolean = false
  private moveDelta: number = 0

  handle(dt: number) {
    this.moveDelta = 0
  }

  onTouchStart(x: number) {
    this.touchStartX = x
    this.isTouching = true
  }

  onTouchMove(x: number) {
    if (!this.isTouching) return
    this.moveDelta = x - this.touchStartX
    this.touchStartX = x
  }

  onTouchEnd() {
    this.isTouching = false
    this.moveDelta = 0
  }

  getMoveDelta(): number {
    return this.moveDelta
  }

  getIsTouching(): boolean {
    return this.isTouching
  }

  reset() {
    this.isTouching = false
    this.moveDelta = 0
  }
}
