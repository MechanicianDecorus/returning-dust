/** Addressed randomness: a path of strings and numbers names a stream. Nothing is stored. */

export type Address = readonly (string | number)[];

function mix(h: number, k: number): number {
  h = Math.imul(h ^ k, 0x9e3779b1);
  h ^= h >>> 15;
  return h;
}

/** 128-bit hash of an address, as four 32-bit words. */
export function hash128(path: Address): [number, number, number, number] {
  let a = 0x243f6a88, b = 0x85a308d3, c = 0x13198a2e, d = 0x03707344;
  for (const part of path) {
    const s = typeof part === 'number' ? `#${part}` : part;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      a = mix(a, ch); b = mix(b, ch + a); c = mix(c, ch ^ b); d = mix(d, ch + c);
    }
    a = mix(a, 0x2f); b = mix(b, a); c = mix(c, b); d = mix(d, c);
  }
  a = mix(a, d); b = mix(b, a); c = mix(c, b); d = mix(d, c);
  return [a >>> 0, b >>> 0, c >>> 0, d >>> 0];
}

export function hashText(s: string): string {
  const [a, b] = hash128([s]);
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

export class Rng {
  private a: number; private b: number; private c: number; private d: number;

  constructor(seed: readonly [number, number, number, number]) {
    [this.a, this.b, this.c, this.d] = seed;
    for (let i = 0; i < 8; i++) this.next();
  }

  /** Uniform in [0, 1). sfc32. */
  next(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return (t >>> 0) / 4294967296;
  }
  /** Integer in [0, n). */
  int(n: number): number { return Math.floor(this.next() * n); }
  /** Integer in [lo, hi]. */
  range(lo: number, hi: number): number { return lo + this.int(hi - lo + 1); }
  float(lo: number, hi: number): number { return lo + this.next() * (hi - lo); }
  chance(p: number): boolean { return this.next() < p; }
  /** Bell-shaped in roughly [-1, 1]. Sum of uniforms, so it is identical on every engine. */
  bell(): number { return (this.next() + this.next() + this.next() + this.next() - 2) / 2; }
  pick<T>(xs: readonly T[]): T {
    if (xs.length === 0) throw new Error('pick from empty list');
    return xs[this.int(xs.length)] as T;
  }
  weighted<T>(xs: readonly T[], weight: (x: T) => number): T | undefined {
    let total = 0;
    for (const x of xs) total += Math.max(0, weight(x));
    if (total <= 0) return undefined;
    let r = this.next() * total;
    for (const x of xs) {
      r -= Math.max(0, weight(x));
      if (r < 0) return x;
    }
    return xs[xs.length - 1];
  }
  shuffle<T>(xs: readonly T[]): T[] {
    const out = xs.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const t = out[i] as T; out[i] = out[j] as T; out[j] = t;
    }
    return out;
  }
  sample<T>(xs: readonly T[], n: number): T[] { return this.shuffle(xs).slice(0, n); }
}

export function rngOf(...path: Address): Rng { return new Rng(hash128(path)); }
/** One uniform draw at an address. */
export function rollOf(...path: Address): number { return rngOf(...path).next(); }
