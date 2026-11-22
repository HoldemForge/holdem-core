import { describe, expect, it } from 'vitest';
import {
  Deck,
  HoldemError,
  createDeck,
  createSecureRandom,
  createSeededRandom,
  secureRandom,
  shuffle,
  shuffled,
} from '../src/index.js';

/** Pearson chi-square statistic of observed counts against a uniform expectation. */
function chiSquare(counts: number[]): number {
  const total = counts.reduce((a, b) => a + b, 0);
  const expected = total / counts.length;
  return counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
}

describe('random sources', () => {
  it('seeded sources are reproducible and seed-dependent', () => {
    const a = createSeededRandom(42);
    const b = createSeededRandom(42);
    const c = createSeededRandom('42');
    const seqA = Array.from({ length: 20 }, () => a.int(1000));
    expect(Array.from({ length: 20 }, () => b.int(1000))).toEqual(seqA);
    expect(Array.from({ length: 20 }, () => c.int(1000))).not.toEqual(seqA);
  });

  it('stays within bounds, including the full 32-bit range', () => {
    for (const source of [secureRandom, createSeededRandom(7)]) {
      for (const n of [1, 2, 3, 52, 1000, 2 ** 31 + 1, 2 ** 32]) {
        for (let i = 0; i < 200; i++) {
          const x = source.int(n);
          expect(Number.isInteger(x) && x >= 0 && x < n).toBe(true);
        }
      }
    }
  });

  it('rejects invalid bounds', () => {
    for (const bad of [0, -1, 1.5, 2 ** 32 + 1, Number.NaN]) {
      expect(() => secureRandom.int(bad)).toThrow(HoldemError);
      expect(() => createSeededRandom(1).int(bad)).toThrow(HoldemError);
    }
  });

  it('is uniform for a non-power-of-two range (no modulo bias)', () => {
    const counts = [0, 0, 0, 0, 0, 0];
    const r = createSeededRandom('uniform');
    for (let i = 0; i < 60_000; i++) counts[r.int(6)]!++;
    // 5 degrees of freedom: p = 0.001 critical value is 20.52
    expect(chiSquare(counts)).toBeLessThan(20.52);
  });

  it('secure source is uniform too', () => {
    const counts = new Array<number>(10).fill(0);
    for (let i = 0; i < 50_000; i++) counts[secureRandom.int(10)]!++;
    // 9 degrees of freedom: p = 0.0001 critical value is 33.72
    expect(chiSquare(counts)).toBeLessThan(33.72);
  });

  it('reports a missing crypto implementation', () => {
    const original = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      expect(() => createSecureRandom().int(10)).toThrowError(expect.objectContaining({ code: 'NO_SECURE_RANDOM' }));
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true });
    }
  });
});

describe('shuffling and dealing', () => {
  it('every permutation of 3 items is equally likely', () => {
    const r = createSeededRandom('perm');
    const counts = new Map<string, number>();
    for (let i = 0; i < 60_000; i++) {
      const key = shuffle(['a', 'b', 'c'], r).join('');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    expect(chiSquare([...counts.values()])).toBeLessThan(20.52);
  });

  it('each card is equally likely in each position', () => {
    const r = createSeededRandom('positions');
    const top = new Array<number>(52).fill(0);
    for (let i = 0; i < 52_000; i++) top[shuffle(createDeck(), r)[0]!]!++;
    // 51 degrees of freedom: p = 0.0001 critical value is 98.34
    expect(chiSquare(top)).toBeLessThan(98.34);
  });

  it('shuffle keeps the same cards; shuffled copies', () => {
    const deck = createDeck();
    expect(deck).toEqual(Array.from({ length: 52 }, (_, i) => i));
    const copy = shuffled(deck);
    expect(deck).toEqual(Array.from({ length: 52 }, (_, i) => i));
    expect(copy.slice().sort((a, b) => a - b)).toEqual(deck);
    expect(shuffle(deck)).toBe(deck);
  });

  it('deals without repeats and honours exclusions', () => {
    const excluded = [0, 1, 2, 51];
    const deck = new Deck(createSeededRandom(1), excluded);
    expect(deck.remaining).toBe(48);
    const dealt = deck.deal(48);
    expect(new Set(dealt).size).toBe(48);
    expect(dealt.some((c) => excluded.includes(c))).toBe(false);
    expect(deck.remaining).toBe(0);
    expect(deck.deal(0)).toEqual([]);
    expect(() => deck.deal(1)).toThrowError(expect.objectContaining({ code: 'NOT_ENOUGH_CARDS' }));
    expect(() => new Deck().deal(-1)).toThrow(HoldemError);
    expect(() => new Deck(secureRandom, [5, 5])).toThrow(HoldemError);
  });

  it('a seeded deck deals the same cards every time', () => {
    expect(new Deck(createSeededRandom('replay')).deal(9)).toEqual(new Deck(createSeededRandom('replay')).deal(9));
    expect(new Deck().deal()).toHaveLength(1);
  });
});
