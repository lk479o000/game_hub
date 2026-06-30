export class ObjectPool<T> {
  private pool: T[] = [];
  constructor(
    private createFn: () => T,
    private resetFn: (obj: T) => void,
    initialSize = 20,
  ) {
    for (let i = 0; i < initialSize; i++) this.pool.push(this.createFn());
  }

  get(): T {
    return this.pool.pop() ?? this.createFn();
  }

  release(obj: T) {
    this.resetFn(obj);
    this.pool.push(obj);
  }
}
