import { GAME_CONFIG } from '../../config/GameConfig'
import { EnemyData } from './EnemyManager'
import { PickupItem, PickupType } from '../effects/PickupItem'
import { ItemConfig, createItemWithRarity } from '../../config/ItemConfig'
import { eventBus, GameEvent } from '../utils/EventBus'
import { SaveManager } from '../systems/SaveManager'
import { HeroController } from '../systems/HeroController'
import { createRandomEquipment } from '../../config/EquipmentConfig'

export class DropManager {
  private chestSpawnTimer = 0

  constructor(
    private pickupItem: PickupItem,
    private heroController: HeroController,
  ) {
    eventBus.on(GameEvent.EnemyKilled, this.onEnemyKilled)
  }

  private onEnemyKilled = (enemy: EnemyData) => {
    this.handleEnemyDrop(enemy)
  }

  private handleEnemyDrop(enemy: EnemyData) {
    const pos = { x: enemy.node.position.x, y: enemy.node.position.y }

    if (Math.random() < GAME_CONFIG.CHEST_DROP_CHANCE) {
      this.pickupItem.spawn('chest', 1, pos)
      eventBus.emit(GameEvent.ChestSpawned, pos)
      return
    }

    if (Math.random() < 0.05) {
      this.pickupItem.spawn('equip', 1, pos)
      return
    }

    if (Math.random() < GAME_CONFIG.DROP_CHANCE) {
      const roll = Math.random()
      let type: PickupType
      let value: number
      if (roll < 0.05) {
        type = 'diamond'
        value = 1
      } else if (roll < 0.3) {
        type = 'heal'
        value = GAME_CONFIG.HEAL_DROP_AMOUNT
      } else {
        type = 'gold'
        value = GAME_CONFIG.GOLD_DROP_AMOUNT
      }
      this.pickupItem.spawn(type, value, pos)
    }

    if (Math.random() < 0.08 && !enemy.isBoss) {
      const buffs: PickupType[] = ['buff_atk_speed', 'buff_atk_up', 'buff_move_speed', 'buff_shield', 'buff_pierce']
      const buffType = buffs[Math.floor(Math.random() * buffs.length)]
      this.pickupItem.spawn(buffType, 1, pos)
    }
  }

  update(dt: number) {
    this.chestSpawnTimer += dt
    if (this.chestSpawnTimer >= GAME_CONFIG.CHEST_SPAWN_INTERVAL) {
      this.chestSpawnTimer = 0
      this.spawnChestWave()
    }
  }

  private spawnChestWave() {
    const halfW = GAME_CONFIG.DESIGN_WIDTH / 2 - 50
    const halfH = GAME_CONFIG.DESIGN_HEIGHT / 2
    const count = 1 + Math.floor(Math.random() * 2)
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * halfW * 2
      const y = halfH + 30 + Math.random() * 100
      this.pickupItem.spawn('chest', 1, { x, y })
      eventBus.emit(GameEvent.ChestSpawned, { x, y })
    }
  }

  onPickupCollected(type: PickupType, value: number, pos: { x: number; y: number }) {
    switch (type) {
      case 'gold': {
        const goldAmount = Math.round(value * this.heroController.state.goldMultiplier)
        this.heroController.state.runGold += goldAmount
        eventBus.emit(GameEvent.GoldChanged, this.heroController.state.runGold)
        eventBus.emit(GameEvent.DamageNumber, `+${goldAmount}`, pos)
        break
      }
      case 'heal': {
        this.heroController.heal(value * 100)
        const healAmount = Math.round(this.heroController.state.maxHp * value)
        eventBus.emit(GameEvent.HealEffect, healAmount, pos)
        eventBus.emit(GameEvent.DamageNumber, `+${healAmount}`, pos)
        break
      }
      case 'diamond': {
        const diamondAmount = Math.round(value * this.heroController.state.diamondMultiplier)
        SaveManager.updateDiamond(diamondAmount)
        eventBus.emit(GameEvent.DamageNumber, `⬦${diamondAmount}`, pos)
        break
      }
      case 'chest': {
        eventBus.emit(GameEvent.DamageNumber, '宝箱', pos)
        this.openChest(pos)
        break
      }
      case 'equip': {
        const eq = createRandomEquipment()
        const save = SaveManager.get()
        if (save) {
          save.equipmentInventory.push(eq)
          SaveManager.save()
        }
        eventBus.emit(GameEvent.DamageNumber, `装备: ${eq.label}`, pos)
        break
      }
      case 'buff_atk_speed':
      case 'buff_atk_up':
      case 'buff_move_speed':
      case 'buff_shield':
      case 'buff_pierce': {
        this.heroController.applyBuff(type)
        const labels: Record<string, string> = { buff_atk_speed: '攻速↑', buff_atk_up: '攻击↑', buff_move_speed: '移速↑', buff_shield: '护盾+1', buff_pierce: '穿透↑' }
        eventBus.emit(GameEvent.DamageNumber, labels[type] ?? 'BUFF', pos)
        break
      }
    }
  }

  private openChest(pos: { x: number; y: number }) {
    if (Math.random() < 0.5) {
      const eq = createRandomEquipment()
      const save = SaveManager.get()
      if (save) {
        save.equipmentInventory.push(eq)
        SaveManager.save()
      }
      eventBus.emit(GameEvent.ChestOpened, eq, pos)
      eventBus.emit(GameEvent.DamageNumber, `装备: ${eq.label}`, pos)
    } else {
      const types = Object.keys(ItemConfig.ITEMS) as import('../../config/GameConfig').ItemType[]
      const rType = types[Math.floor(Math.random() * types.length)]
      const item = createItemWithRarity(rType)
      this.heroController.applyItem(item)
      eventBus.emit(GameEvent.ItemUnlocked, item)
      eventBus.emit(GameEvent.ChestOpened, item, pos)
    }
  }

  destroy() {
    eventBus.off(GameEvent.EnemyKilled, this.onEnemyKilled)
    this.pickupItem.setCollectHandler(null)
  }

  reset() {
    this.chestSpawnTimer = 0
  }
}
