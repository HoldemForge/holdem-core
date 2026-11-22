import { HoldemError } from './errors.js';

/** A source of uniformly distributed integers. */
export interface RandomSource {
  /** Returns a uniformly random integer in `[0, maxExclusive)`; `maxExclusive` must be an integer in `1..2^32`. */
  int(maxExclusive: number): number;
}

const TWO_32 = 0x1_0000_0000;

function checkBound(maxExclusive: number): void {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > TWO_32) {
    throw new HoldemError('INVALID_ARGUMENT', `maxExclusive must be an integer in 1..2^32, got ${maxExclusive}`);
  }
}

/** Unbiased integer in [0, n) from a uint32 generator, by rejection sampling (no modulo bias). */
function uniform(nextUint32: () => number, n: number): number {
  if (n === TWO_32) return nextUint32();
  const limit = TWO_32 - (TWO_32 % n);
  let x = nextUint32();
  while (x >= limit) x = nextUint32();
  return x % n;
}

/**
 * Creates an independent cryptographically secure source backed by `crypto.getRandomValues`
 * (Node ≥ 20 and modern browsers). Values are fetched in batches of 256 for speed.
 */
export function createSecureRandom(): RandomSource {
  const buffer = new Uint32Array(256);
  let index = buffer.length;
  const next = (): number => {
    if (index === buffer.length) {
      const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } }).crypto;
      if (!c?.getRandomValues) {
        throw new HoldemError('NO_SECURE_RANDOM', 'crypto.getRandomValues is not available in this environment');
      }
      c.getRandomValues(buffer);
      index = 0;
    }
    return buffer[index++]!;
  };
  return {
    int(maxExclusive: number): number {
      checkBound(maxExclusive);
      return uniform(next, maxExclusive);
    },
  };
}

/** Shared secure source; the default for every shuffle and simulation in this library. */
export const secureRandom: RandomSource = createSecureRandom();

function hashSeed(seed: number | string): [number, number, number, number] {
  // cyrb128: spreads any string / number into four 32-bit words
  const str = typeof seed === 'number' ? `n:${seed}` : `s:${seed}`;
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/**
 * Deterministic generator (xoshiro128**) for tests, simulations and replays.
 * The same seed always produces the same sequence.
 *
 * **Not for dealing real games** — anyone who learns the seed can predict every card. Use {@link secureRandom}.
 */
export function createSeededRandom(seed: number | string): RandomSource {
  let [a, b, c, d] = hashSeed(seed);
  if ((a | b | c | d) === 0) a = 1;
  const next = (): number => {
    const result = Math.imul(rotl(Math.imul(b, 5), 7), 9) >>> 0;
    const t = b << 9;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = rotl(d, 11);
    return result;
  };
  return {
    int(maxExclusive: number): number {
      checkBound(maxExclusive);
      return uniform(next, maxExclusive);
    },
  };
}

function rotl(x: number, k: number): number {
  return (x << k) | (x >>> (32 - k));
}
