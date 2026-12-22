import { hash128 } from './rng.ts';
import { smooth } from './dmath.ts';

/** Value noise on a hashed lattice. A field is a seed plus arithmetic, so any point can be asked for alone. */
export class NoiseField {
  private readonly k: number;
  constructor(seed: string, name: string) { this.k = hash128([seed, 'noise', name])[0]; }

  private at(x: number, y: number): number {
    let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ this.k;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  /** Smooth value in [0, 1). */
  value(x: number, y: number): number {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(x - x0), fy = smooth(y - y0);
    const a = this.at(x0, y0), b = this.at(x0 + 1, y0), c = this.at(x0, y0 + 1), d = this.at(x0 + 1, y0 + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  /** Fractal sum in about [0, 1). */
  fbm(x: number, y: number, octaves = 4): number {
    let amp = 0.5, total = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      total += this.value(x + i * 17.3, y - i * 9.1) * amp;
      norm += amp; amp *= 0.5; x *= 2; y *= 2;
    }
    return total / norm;
  }
  /** Sharp crests, for mountain spines. */
  ridge(x: number, y: number, octaves = 4): number {
    let amp = 0.5, total = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      const v = 1 - Math.abs(this.value(x + i * 5.7, y + i * 13.9) * 2 - 1);
      total += v * v * amp; norm += amp; amp *= 0.5; x *= 2; y *= 2;
    }
    return total / norm;
  }
}
