import { Vec3 } from 'cc'
import { GAME_CONFIG } from '../../config/GameConfig'
import type { ArenaController } from './ArenaController'

const HALF_W = GAME_CONFIG.DESIGN_WIDTH / 2 - 60

export class ArenaAI {
  private shootTimer = 0
  private shootInterval = 1.2
  private moveDir = 1
  private moveTimer = 0
  private moveDuration = 1.5
  private shootSpread = 12

  update(
    dt: number,
    opponent: { node: { setPosition(x: number, y: number, z: number): void }; x: number; y: number },
    playerPos: Vec3,
    controller: ArenaController,
  ) {
    this.shootTimer += dt
    this.moveTimer += dt

    if (this.moveTimer >= this.moveDuration) {
      this.moveDir *= -1
      this.moveTimer = 0
      this.moveDuration = 1 + Math.random() * 1.5
    }

    const speed = 120
    opponent.x += this.moveDir * speed * dt
    opponent.x = Math.max(-HALF_W, Math.min(HALF_W, opponent.x))
    opponent.node.setPosition(opponent.x, opponent.y, 0)

    if (this.shootTimer >= this.shootInterval) {
      this.shootTimer = 0
      this.shootAt(opponent, playerPos, controller)
    }
  }

  private shootAt(
    opponent: { x: number; y: number },
    playerPos: Vec3,
    controller: ArenaController,
  ) {
    const dx = playerPos.x - opponent.x
    const dy = playerPos.y - opponent.y
    const spread = (Math.random() - 0.5) * this.shootSpread
    const angle = Math.atan2(dy, dx) * 180 / Math.PI + spread
    const rad = angle * Math.PI / 180
    controller.fireOpponentBullet(opponent.x, opponent.y, Math.cos(rad), Math.sin(rad))
  }
}
