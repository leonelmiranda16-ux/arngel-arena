/**
 * Generador pseudoaleatorio determinista (Mulberry32).
 * Con la misma semilla y configuración, el combate produce exactamente el mismo resultado.
 */
export class RandomGenerator {
  private state: number;

  constructor(seed: number) {
    this.state = (Math.floor(seed) >>> 0) || 1337;
  }

  /** Devuelve un número en [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Devuelve un número en [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Devuelve true con probabilidad p ∈ [0, 1]. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /** Elige un elemento aleatorio del array. */
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }
}
