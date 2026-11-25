import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  type Card,
  type Combo,
  calculateEquity,
  calculateRangeEquity,
  createSeededRandom,
  parseCards,
  parseRange,
} from '../src/index.js';

/**
 * Naive reference: every deal of one combo per player without a shared card, each solved with
 * calculateEquity (itself verified against pokersolver) and weighted equally.
 */
function reference(ranges: string[], board: Card[], dead: Card[] = []) {
  const blocked = new Set([...board, ...dead]);
  const lists = ranges.map((r) => parseRange(r).filter(([a, b]) => !blocked.has(a) && !blocked.has(b)));
  const totals = ranges.map(() => ({ equity: 0, win: 0, tie: 0 }));
  let deals = 0;
  let runouts = 0;
  const walk = (p: number, picked: Combo[]) => {
    if (p === lists.length) {
      const r = calculateEquity(picked, { board, dead });
      r.players.forEach((pl, i) => {
        totals[i]!.equity += pl.equity;
        totals[i]!.win += pl.win;
        totals[i]!.tie += pl.tie;
      });
      deals++;
      runouts += r.runouts;
      return;
    }
    for (const c of lists[p]!) {
      if (picked.some((q) => q.includes(c[0]) || q.includes(c[1]))) continue;
      walk(p + 1, [...picked, c]);
    }
  };
  walk(0, []);
  return { players: totals.map((t) => ({ equity: t.equity / deals, win: t.win / deals, tie: t.tie / deals })), deals, runouts };
}

function expectSame(actual: { equity: number; win: number; tie: number }[], expected: typeof actual) {
  actual.forEach((p, i) => {
    expect(p.equity).toBeCloseTo(expected[i]!.equity, 12);
    expect(p.win).toBeCloseTo(expected[i]!.win, 12);
    expect(p.tie).toBeCloseTo(expected[i]!.tie, 12);
  });
}

describe('calculateRangeEquity', () => {
  it('gives exactly the same numbers as calculateEquity for single hands', () => {
    const r = calculateRangeEquity(['AsAh', 'KdKc']);
    const e = calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')]);
    expect(r.exact).toBe(true);
    expect(r.runouts).toBe(e.runouts);
    expect(r.players).toEqual(e.players);
    expect(r.combos).toEqual([1, 1]);
  });

  it('matches a deal-by-deal brute force on the flop', () => {
    const ranges = ['QQ+, AKs', 'JJ-99, AQs, KQs'];
    const board = parseCards('Kh 7d 2c');
    const r = calculateRangeEquity(ranges, { board });
    const ref = reference(ranges, board);
    expect(r.exact).toBe(true);
    expect(r.runouts).toBe(ref.runouts);
    expect(r.runouts).toBe(ref.deals * 990);
    expectSame(r.players, ref.players);
    expect(r.players.reduce((s, p) => s + p.equity, 0)).toBeCloseTo(1, 12);
  });

  it('matches the brute force three-way on the turn, with dead cards', () => {
    const ranges = ['AA, KK', 'AKs, AQs, T9s-87s', 'random'];
    const board = parseCards('Ah 9h 8c 2d');
    const dead = parseCards('Ks');
    const r = calculateRangeEquity(ranges, { board, dead, exactLimit: 10_000_000 });
    const ref = reference(ranges, board, dead);
    expect(r.exact).toBe(true);
    expect(r.runouts).toBe(ref.runouts);
    expectSame(r.players, ref.players);
  });

  it('matches the brute force on random small ranges and boards', () => {
    const classes = ['AA', 'KK', 'QQ', '77', '22', 'AKs', 'AQo', 'KJs', 'T9s', '76s', 'A5s', 'K9o', 'Q8o', '54o'];
    fc.assert(
      fc.property(
        fc.array(fc.subarray(classes, { minLength: 1, maxLength: 3 }), { minLength: 2, maxLength: 3 }),
        fc.shuffledSubarray(Array.from({ length: 52 }, (_, i) => i), { minLength: 4, maxLength: 5 }),
        (picks, board) => {
          const ranges = picks.map((p) => p.join(','));
          const blocked = new Set(board);
          const alive = ranges.map((r) => parseRange(r).filter(([a, b]) => !blocked.has(a) && !blocked.has(b)));
          if (alive.some((l) => l.length === 0)) return;
          const ref = reference(ranges, board);
          if (ref.deals === 0) return;
          const r = calculateRangeEquity(ranges, { board });
          expect(r.exact).toBe(true);
          expect(r.runouts).toBe(ref.runouts);
          expectSame(r.players, ref.players);
        },
      ),
      { numRuns: 40, seed: 20261125 },
    );
  });

  it('agrees with the published AA vs a random hand (85.2%)', () => {
    const r = calculateRangeEquity(['AA', 'random'], { iterations: 400_000, random: createSeededRandom('aa-random') });
    expect(r.exact).toBe(false);
    expect(r.runouts).toBe(400_000);
    expect(r.combos).toEqual([6, 1326]);
    expect(r.players[0]!.equity).toBeGreaterThan(0.849);
    expect(r.players[0]!.equity).toBeLessThan(0.855);
  });

  it('samples close to the exact answer and is reproducible with a seed', () => {
    const ranges = ['QQ+, AKs', 'JJ-99, AQs, KQs'];
    const board = parseCards('Kh 7d 2c 5s');
    const exact = calculateRangeEquity(ranges, { board });
    const a = calculateRangeEquity(ranges, { board, exactLimit: 0, iterations: 60_000, random: createSeededRandom(3) });
    const b = calculateRangeEquity(ranges, { board, exactLimit: 0, iterations: 60_000, random: createSeededRandom(3) });
    expect(exact.exact).toBe(true);
    expect(a.exact).toBe(false);
    expect(a).toEqual(b);
    expect(Math.abs(a.players[0]!.equity - exact.players[0]!.equity)).toBeLessThan(0.01);
    const secure = calculateRangeEquity(ranges, { board, exactLimit: 0, iterations: 2_000 });
    expect(secure.players[0]!.equity + secure.players[1]!.equity).toBeCloseTo(1, 10);
  });

  it('enumerates a whole river exactly, range against range', () => {
    const r = calculateRangeEquity(['random', 'random'], { board: parseCards('Kh 7d 2c 9s 3h') });
    expect(r.exact).toBe(true);
    expect(r.runouts).toBe(1081 * 990);
    expect(r.players[0]!.equity).toBeCloseTo(0.5, 12);
  });

  it('removes combos blocked by the board and dead cards', () => {
    const r = calculateRangeEquity(['AA', 'AK'], { board: parseCards('As 7d 2c'), dead: parseCards('Kc') });
    expect(r.combos).toEqual([3, 9]);
  });

  it('accepts arrays of hands and counts each distinct hand once', () => {
    const aces = parseRange('AA');
    const r = calculateRangeEquity([aces, [parseCards('Kd Kc'), parseCards('Kc Kd')]], { board: parseCards('2c 7s 9d') });
    expect(r.combos).toEqual([6, 1]);
    const same = calculateRangeEquity(['AA', 'KdKc'], { board: parseCards('2c 7s 9d') });
    expect(r.players).toEqual(same.players);
  });

  it('supports up to ten ranges', () => {
    const r = calculateRangeEquity(Array(10).fill('random'), { iterations: 5_000, random: createSeededRandom(10) });
    expect(r.players).toHaveLength(10);
    expect(r.players.reduce((s, p) => s + p.equity, 0)).toBeCloseTo(1, 10);
  });

  it('validates input', () => {
    const code = (c: string) => expect.objectContaining({ code: c });
    expect(() => calculateRangeEquity(['AA'])).toThrowError(code('INVALID_ARGUMENT'));
    expect(() => calculateRangeEquity(Array(11).fill('random'))).toThrowError(code('INVALID_ARGUMENT'));
    expect(() => calculateRangeEquity(['AA', 'KK'], { iterations: 0 })).toThrowError(code('INVALID_ARGUMENT'));
    expect(() => calculateRangeEquity(['AA', 'KK'], { board: parseCards('2c 3c 4c 5c 6c 7c') })).toThrowError(code('INVALID_ARGUMENT'));
    expect(() => calculateRangeEquity(['AA', 'KQx'])).toThrowError(code('INVALID_RANGE'));
    expect(() => calculateRangeEquity(['AsAh', 'KK'], { board: parseCards('As 7d 2c') })).toThrowError(code('INVALID_RANGE'));
    expect(() => calculateRangeEquity(['AA', 'KK'], { board: parseCards('As 7d'), dead: parseCards('As') })).toThrowError(
      code('DUPLICATE_CARD'),
    );
    expect(() => calculateRangeEquity([[parseCards('As Kd Qc')], 'KK'])).toThrowError(code('INVALID_HAND_SIZE'));
    expect(() => calculateRangeEquity([[parseCards('As As')], 'KK'])).toThrowError(code('DUPLICATE_CARD'));
    // 18 cards left: 8 hands take 16, so the board cannot be completed.
    const dead = Array.from({ length: 34 }, (_, i) => i);
    expect(() => calculateRangeEquity(Array(8).fill('random'), { dead })).toThrowError(code('NOT_ENOUGH_CARDS'));
  });

  it('reports ranges that can never be dealt together', () => {
    const code = expect.objectContaining({ code: 'INVALID_RANGE' });
    expect(() => calculateRangeEquity(['AsAh', 'AsAd'])).toThrowError(code); // preflop: existence check
    expect(() => calculateRangeEquity(['AA', 'AA', 'AA'], { board: parseCards('2c 7s 9d 4h') })).toThrowError(code); // counted
  });

  it('gives up on ranges that almost never fit together instead of spinning', () => {
    // Ten players all holding TT+ can be dealt (two of each pair), but a random deal almost never fits.
    expect(() =>
      calculateRangeEquity(Array(10).fill('TT+'), { exactLimit: 0, iterations: 1, random: createSeededRandom(1) }),
    ).toThrowError(expect.objectContaining({ code: 'INVALID_RANGE' }));
  });
});
