import { describe, expect, it } from 'vitest';
import {
  type Card,
  type Combo,
  calculateEquity,
  calculateRangeEquity,
  comboClass,
  createSeededRandom,
  formatCards,
  parseCards,
  parseRange,
} from '../src/index.js';
import { naiveEquity } from './short-deck-reference.js';

const SD = { game: 'short-deck' } as const;
const code = (c: string) => expect.objectContaining({ code: c });

/** Exact counts must equal the naive brute force (every runout judged by the reference evaluator). */
function expectSameAsNaive(hands: Card[][], board: Card[] = []) {
  const r = calculateEquity(hands, { ...SD, board });
  const ref = naiveEquity(hands, board);
  expect(r.exact).toBe(true);
  expect(r.runouts).toBe(ref.runouts);
  r.players.forEach((p, i) => {
    expect(Math.round(p.win * r.runouts)).toBe(ref.wins[i]);
    expect(Math.round(p.tie * r.runouts)).toBe(ref.ties[i]);
    expect(p.equity).toBeCloseTo(ref.shares[i]! / ref.runouts, 12);
  });
  return r;
}

describe('calculateEquity in the short deck', () => {
  it('computes AA vs KK preflop exactly, equal to a naive brute force over all 201,376 runouts', () => {
    const r = expectSameAsNaive([parseCards('As Ah'), parseCards('Kd Kc')]);
    expect(r.runouts).toBe(201_376); // C(32, 5)
    expect(r.players[0]!.equity).toBeCloseTo(0.742576, 6);
    expect(r.players[0]!.equity + r.players[1]!.equity).toBeCloseTo(1, 12);
  });

  it('agrees with a hand count: a flush draw beats a set when the board pairs', () => {
    // Qh Jh vs 9s 9d on Ah 9h 6c Kd: 28 rivers. Qh Jh wins with the 5 hearts left (6h 7h 8h Th Kh —
    // a flush beats the full house that Kh or 6h gives the nines) and the 3 other tens (Broadway beats trips).
    const r = expectSameAsNaive([parseCards('Qh Jh'), parseCards('9s 9d')], parseCards('Ah 9h 6c Kd'));
    expect(r.runouts).toBe(28);
    expect(r.players[0]!.win).toBe(8 / 28);
    expect(r.players[1]!.win).toBe(20 / 28);
    expect(r.players[0]!.tie).toBe(0);
  });

  it('agrees with a hand count: A-6-7-8-9 is a straight, and the board can play', () => {
    // As Ks vs Qc Qd on 6h 7s 8d 9c: As Ks already holds the nine-high straight. Of 28 rivers the
    // 4 tens give both players 6-7-8-9-T and the 3 aces give both A-6-7-8-9 (7 splits); the other
    // 21 win for As Ks, the two queens included (a straight beats three of a kind).
    const r = expectSameAsNaive([parseCards('As Ks'), parseCards('Qc Qd')], parseCards('6h 7s 8d 9c'));
    expect(r.runouts).toBe(28);
    expect(r.players[0]!.win).toBe(21 / 28);
    expect(r.players[0]!.tie).toBe(7 / 28);
    expect(r.players[1]!.win).toBe(0);
    expect(r.players[0]!.equity).toBe(0.875);
  });

  it('matches the naive brute force three-way on the flop', () => {
    expectSameAsNaive([parseCards('Ah Kh'), parseCards('Qs Qd'), parseCards('7c 8c')], parseCards('Qh 9h 6c'));
  });

  it('defaults to Hold\'em and leaves Hold\'em results unchanged', () => {
    const hands = [parseCards('Ah Kh'), parseCards('Qs Qd')];
    const board = parseCards('Qh 9h 6c');
    const holdem = calculateEquity(hands, { board });
    expect(calculateEquity(hands, { board, game: 'holdem' })).toEqual(holdem);
    expect(holdem.runouts).toBe(990); // C(45, 2): the 2s–5s are still in the deck
    expect(calculateEquity(hands, { board, ...SD }).runouts).toBe(406); // C(29, 2)
  });

  it('simulates with a seeded source when enumeration is too large', () => {
    const hands = [parseCards('As Ah'), parseCards('Kd Kc')];
    const exact = calculateEquity(hands, SD);
    const a = calculateEquity(hands, { ...SD, exactLimit: 0, iterations: 50_000, random: createSeededRandom(1) });
    const b = calculateEquity(hands, { ...SD, exactLimit: 0, iterations: 50_000, random: createSeededRandom(1) });
    expect(a.exact).toBe(false);
    expect(a).toEqual(b);
    expect(Math.abs(a.players[0]!.equity - exact.players[0]!.equity)).toBeLessThan(0.01);
  });

  it('supports ten players from 36 cards', () => {
    const cards = parseCards('As Ks Qs Js Ts 9s 8s 7s 6s Ah Kh Qh Jh Th 9h 8h 7h 6h Ad Kd');
    const r = calculateEquity(Array.from({ length: 10 }, (_, i) => cards.slice(2 * i, 2 * i + 2)), SD);
    expect(r.exact).toBe(true);
    expect(r.runouts).toBe(4368); // C(16, 5)
    expect(r.players.reduce((s, p) => s + p.equity, 0)).toBeCloseTo(1, 10);
  });

  it('rejects cards the short deck does not have and unknown games', () => {
    const aa = parseCards('As Ah');
    const kk = parseCards('Kd Kc');
    expect(() => calculateEquity([aa, parseCards('Kd 5c')], SD)).toThrowError(code('CARD_NOT_IN_DECK'));
    expect(() => calculateEquity([aa, kk], { ...SD, board: parseCards('2c 7d 9h') })).toThrowError(code('CARD_NOT_IN_DECK'));
    expect(() => calculateEquity([aa, kk], { ...SD, dead: parseCards('4s') })).toThrowError(code('CARD_NOT_IN_DECK'));
    expect(() => calculateEquity([aa, parseCards('As Kc')], SD)).toThrowError(code('DUPLICATE_CARD'));
    // @ts-expect-error — JavaScript callers can pass anything
    expect(() => calculateEquity([aa, kk], { game: 'omaha' })).toThrowError(code('INVALID_ARGUMENT'));
    const all = Array.from({ length: 36 }, (_, i) => 16 + i);
    const dead = all.filter((c) => !aa.includes(c) && !kk.includes(c)).slice(0, 28); // 4 cards left, 5 needed
    expect(() => calculateEquity([aa, kk], { ...SD, dead })).toThrowError(code('NOT_ENOUGH_CARDS'));
  });
});

describe('parseRange in the short deck', () => {
  const keys = (text: string) => new Set(parseRange(text, SD).map((c) => formatCards(c)));

  it.each([
    ['random', 630],
    ['any', 630],
    ['66+', 54],
    ['AKs', 4],
    ['AK', 16],
    ['A6s+', 32],
    ['99-66', 24],
    ['KTs-K8s', 12],
    ['T9s-76s', 16],
    ['AsKs', 1],
  ])('%s covers %i combos', (text, count) => {
    expect(parseRange(text, SD)).toHaveLength(count);
  });

  it('keeps only sixes and higher in random, and reads other ranges as in Hold\'em', () => {
    const holdemRandom = parseRange('random').filter(([, b]) => b >> 2 >= 4);
    expect(parseRange('random', SD)).toEqual(holdemRandom);
    expect(parseRange('random', SD).every(([a, b]) => a >= 16 && b >= 16)).toBe(true);
    expect(keys('QQ+, AKs, T9s-76s')).toEqual(new Set(parseRange('QQ+, AKs, T9s-76s').map((c) => formatCards(c))));
    expect(parseRange('random', { game: 'holdem' })).toHaveLength(1326);
    expect(new Set(parseRange('random', SD).map(comboClass)).size).toBe(81); // 9 pairs + 36 suited + 36 offsuit
  });

  it.each([['22+'], ['55'], ['A5s'], ['A2s+'], ['T9s-65s'], ['65s-T9s'], ['99-55'], ['5s4s'], ['Ah5h']])(
    'rejects %j, which needs a 2–5',
    (text) => {
      expect(() => parseRange(text, SD)).toThrowError(code('INVALID_RANGE'));
      expect(() => parseRange(text, SD)).toThrowError(/short deck/);
    },
  );

  it('rejects unknown games', () => {
    // @ts-expect-error — JavaScript callers can pass anything
    expect(() => parseRange('AA', { game: 'six-plus' })).toThrowError(code('INVALID_ARGUMENT'));
  });
});

describe('calculateRangeEquity in the short deck', () => {
  /** Every deal of one combo per player without a shared card, each judged by the naive brute force. */
  function reference(ranges: string[], board: Card[]) {
    const blocked = new Set(board);
    const lists = ranges.map((r) => parseRange(r, SD).filter(([a, b]) => !blocked.has(a) && !blocked.has(b)));
    const shares = ranges.map(() => 0);
    let deals = 0;
    let runouts = 0;
    const walk = (p: number, picked: Combo[]) => {
      if (p === lists.length) {
        const r = naiveEquity(picked.map((c) => [...c]), board);
        r.shares.forEach((s, i) => (shares[i]! += s / r.runouts));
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
    return { equity: shares.map((s) => s / deals), deals, runouts };
  }

  it('matches a deal-by-deal naive brute force on the turn', () => {
    const ranges = ['AA, KK, AKs', 'QJs, T9s, 99, A9'];
    const board = parseCards('Ah 9h 8c 7d');
    const r = calculateRangeEquity(ranges, { ...SD, board });
    const ref = reference(ranges, board);
    expect(r.exact).toBe(true);
    expect(r.runouts).toBe(ref.runouts);
    r.players.forEach((p, i) => expect(p.equity).toBeCloseTo(ref.equity[i]!, 12));
  });

  it('gives exactly the same numbers as calculateEquity for single hands', () => {
    const r = calculateRangeEquity(['AsAh', 'KdKc'], SD);
    const e = calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')], SD);
    expect(r.players).toEqual(e.players);
    expect(r.runouts).toBe(201_376);
  });

  it('removes blocked combos and samples reproducibly', () => {
    const board = parseCards('As 7d 6c');
    const exact = calculateRangeEquity(['AA, KK', 'random'], { ...SD, board });
    expect(exact.combos).toEqual([9, 528]); // 3 AA + 6 KK; C(33, 2) random hands
    const a = calculateRangeEquity(['AA, KK', 'random'], { ...SD, board, exactLimit: 0, iterations: 20_000, random: createSeededRandom(5) });
    const b = calculateRangeEquity(['AA, KK', 'random'], { ...SD, board, exactLimit: 0, iterations: 20_000, random: createSeededRandom(5) });
    expect(a.exact).toBe(false);
    expect(a).toEqual(b);
    expect(Math.abs(a.players[0]!.equity - exact.players[0]!.equity)).toBeLessThan(0.015);
  });

  it('rejects 2–5 in ranges, hand lists, the board and dead cards', () => {
    expect(() => calculateRangeEquity(['AA', '22+'], SD)).toThrowError(code('INVALID_RANGE'));
    expect(() => calculateRangeEquity(['AA', [parseCards('Kd 5c')]], SD)).toThrowError(code('CARD_NOT_IN_DECK'));
    expect(() => calculateRangeEquity(['AA', 'KK'], { ...SD, board: parseCards('3c 7d 9h') })).toThrowError(code('CARD_NOT_IN_DECK'));
    expect(() => calculateRangeEquity(['AA', 'KK'], { ...SD, dead: parseCards('2d') })).toThrowError(code('CARD_NOT_IN_DECK'));
    // the same lists are fine in Hold'em
    expect(calculateRangeEquity(['AA', [parseCards('Kd 5c')]], { board: parseCards('3c 7d 9h') }).combos).toEqual([6, 1]);
  });
});
