import { Node, instantiate, Prefab } from 'cc';

export class ObjectPool {
    private _pool: Node[] = [];
    private _prefab: Prefab;
    private _parentNode: Node;
    private _name: string;

    constructor(prefab: Prefab, parentNode: Node, name: string, initialSize: number = 0) {
        this._prefab = prefab;
        this._parentNode = parentNode;
        this._name = name;

        // 预热对象池
        for (let i = 0; i < initialSize; i++) {
            const node = instantiate(this._prefab);
            node.active = false;
            node.setParent(this._parentNode);
            this._pool.push(node);
        }
    }

    /** 从池中获取一个节点 */
    get(): Node {
        let node: Node;
        if (this._pool.length > 0) {
            node = this._pool.pop()!;
        } else {
            node = instantiate(this._prefab);
            node.setParent(this._parentNode);
        }
        node.active = true;
        return node;
    }

    /** 归还节点到池中 */
    put(node: Node): void {
        if (!node || !node.isValid) return;
        node.active = false;
        node.setPosition(9999, 9999, 0); // 移到屏幕外
        this._pool.push(node);
    }

    /** 清空对象池 */
    clear(): void {
        this._pool.forEach(node => {
            if (node.isValid) node.destroy();
        });
        this._pool = [];
    }

    /** 当前池中空闲数量 */
    get freeCount(): number {
        return this._pool.length;
    }
}
