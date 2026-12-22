/** Binary min-heap with insertion order as the tie-break, so equal costs never depend on the engine. */
export class Heap<T> {
  private readonly items: { cost: number; n: number; v: T }[] = [];
  private n = 0;
  get size(): number { return this.items.length; }
  push(cost: number, v: T): void {
    const a = this.items;
    a.push({ cost, n: this.n++, v });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.before(i, p)) { this.swap(i, p); i = p; } else break;
    }
  }
  pop(): { cost: number; v: T } | undefined {
    const a = this.items;
    const top = a[0];
    if (!top) return undefined;
    const last = a.pop();
    if (a.length && last) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && this.before(l, m)) m = l;
        if (r < a.length && this.before(r, m)) m = r;
        if (m === i) break;
        this.swap(i, m); i = m;
      }
    }
    return top;
  }
  private before(i: number, j: number): boolean {
    const x = this.items[i], y = this.items[j];
    if (!x || !y) return false;
    return x.cost < y.cost || (x.cost === y.cost && x.n < y.n);
  }
  private swap(i: number, j: number): void {
    const x = this.items[i], y = this.items[j];
    if (x && y) { this.items[i] = y; this.items[j] = x; }
  }
}
