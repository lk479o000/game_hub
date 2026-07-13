import { NodePool, Prefab, Node, instantiate } from 'cc'

export class PoolManager {
  private static instance: PoolManager
  private pools: Map<string, NodePool> = new Map()
  private prefabs: Map<string, Prefab> = new Map()
  private factories: Map<string, () => Node> = new Map()

  static getInstance(): PoolManager {
    if (!PoolManager.instance) {
      PoolManager.instance = new PoolManager()
    }
    return PoolManager.instance
  }

  register(key: string, prefab: Prefab, preloadCount: number = 0) {
    this.prefabs.set(key, prefab)
    const pool = new NodePool()
    this.pools.set(key, pool)
    for (let i = 0; i < preloadCount; i++) {
      pool.put(instantiate(prefab))
    }
  }

  registerFactory(key: string, factory: () => Node, preloadCount: number = 0) {
    this.factories.set(key, factory)
    const pool = new NodePool()
    this.pools.set(key, pool)
    for (let i = 0; i < preloadCount; i++) {
      pool.put(factory())
    }
  }

  get(key: string): Node | null {
    const pool = this.pools.get(key)
    if (!pool) return null
    if (pool.size() > 0) {
      const node = pool.get()
      if (node) return node
    }
    const prefab = this.prefabs.get(key)
    if (prefab) {
      return instantiate(prefab)
    }
    const factory = this.factories.get(key)
    if (factory) {
      return factory()
    }
    return null
  }

  put(key: string, node: Node) {
    const pool = this.pools.get(key)
    if (pool) {
      pool.put(node)
    } else {
      node.destroy()
    }
  }

  warm(key: string, count: number) {
    const pool = this.pools.get(key)
    if (!pool) return
    const prefab = this.prefabs.get(key)
    const factory = this.factories.get(key)
    while (pool.size() < count) {
      if (prefab) {
        pool.put(instantiate(prefab))
      } else if (factory) {
        pool.put(factory())
      } else {
        break
      }
    }
  }

  clear() {
    for (const [, pool] of this.pools) {
      pool.clear()
    }
    this.pools.clear()
    this.prefabs.clear()
    this.factories.clear()
  }

  destroy() {
    this.clear()
  }
}
