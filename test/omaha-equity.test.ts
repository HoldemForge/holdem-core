import { describe, expect, it } from 'vitest';
import { type Card, calculateEquity, calculateRangeEquity, createSeededRandom, parseCards, parseRange } from '../src/index.js';
import { naiveOmahaEquity } from './omaha-reference.js';

const OMAHA = { game: 'omaha' } as const;
const P = parseCards;
const code = (c: string) => expect.objectContaining({ code: c });

/** Exact counts must equal the naive brute force (every runout judged by the reference evaluator). */
function expectSameAsNaive(hands: Card[][], board: Card[] = [], dead: Card[] = []) {
  const r = calculateEquity(hands, { ...OMAHA, board, dead });
  const ref = naiveOmahaEquity(hands, board, dead);
  expect(r.exact).toBe(true);
  expect(r.runouts).toBe(ref.runouts);
  r.players.forEach((p, i) => {
    expect(Math.round(p.win * r.runouts)).toBe(ref.wins[i]);
    expect(Math.round(p.tie * r.runouts)).toBe(ref.ties[i]);
    expect(p.equity).toBeCloseTo(ref.shares[i]! / ref.runouts, 12);
  });
  expect(r.players.reduce((s, p) => s + p.equity, 0)).toBeCloseTo(1, 12);
  return r;
}

describe('calculateEquity in Omaha', () => {
  it('matches the naive brute force heads-up on the flop', () => {
    const r = expectSameAsNaive([P('As Ah Kd Qd'), P('Jc Tc 9h 8h')], P('Ks 9c 2d'));
    expect(r.runouts).toBe(820); // C(41, 2)
  });

  it('matches the naive brute force three-way on the flop and with dead cards', () => {
    const r = expectSameAsNaive([P('Ah Kh Qc Jc'), P('Ts 9s 8d 7d'), P('2c 2d 3h 4h')], P('Qh 9h 6c'));
    expect(r.runouts).toBe(666); // C(37, 2)
    expectSameAsNaive([P('As Ah Kd Qd'), P('Jc Tc 9h 8h')], P('Ks 9c 2d'), P('Ad 7c'));
  });

  it('matches the naive brute force with five and six hole cards', () => {
    expectSameAsNaive([P('As Ah Kd Qd 7c'), P('Jc Tc 9h 8h 2s')], P('Ks 9c 2d'));
    expectSameAsNaive([P('As Ah Kd Qd 7c 6c'), P('Jc Tc 9h 8h 2s 3s')], P('Ks 9c 2d 5h'));
  });

  it('agrees with a hand count: a set needs the board to pair against a made flush', () => {
    // As Ad Kc Qc vs Kh Qh Js Ts on Ah 7h 2h 9c: Kh Qh already holds the ace-high flush (two hearts in
    // the hand). The set of aces wins only with a full house or quads: the 3 sevens, 3 deuces and
    // 3 nines left, and the last ace — 10 of 40 rivers.
    const r = expectSameAsNaive([P('As Ad Kc Qc'), P('Kh Qh Js Ts')], P('Ah 7h 2h 9c'));
    expect(r.runouts).toBe(40);
    expect(r.players[0]!.win).toBe(10 / 40);
    expect(r.players[1]!.win).toBe(30 / 40);
    expect(r.players[0]!.tie).toBe(0);
  });

  it('computes heads-up preflop exactly and samples reproducibly beyond exactLimit', () => {
    const hands = [P('As Ah Kd Qd'), P('Jc Tc 9h 8h')];
    const exact = calculateEquity(hands, OMAHA);
    expect(exact.exact).toBe(true);
    expect(exact.runouts).toBe(1_086_008); // C(44, 5)
    expect(exact.players[0]!.equity + exact.players[1]!.equity).toBeCloseTo(1, 12);
    const a = calculateEquity(hands, { ...OMAHA, exactLimit: 0, iterations: 50_000, random: createSeededRandom(1) });
    const b = calculateEquity(hands, { ...OMAHA, exactLimit: 0, iterations: 50_000, random: createSeededRandom(1) });
    expect(a.exact).toBe(false);
    expect(a.runouts).toBe(50_000);
    expect(a).toEqual(b);
    expect(Math.abs(a.players[0]!.equity - exact.players[0]!.equity)).toBeLessThan(0.01);
  });

  it('supports ten players and a complete board', () => {
    const cards = P('As Ks Qs Js Ts 9s 8s 7s 6s 5s 4s 3s 2s Ah Kh Qh Jh Th 9h 8h 7h 6h 5h 4h 3h 2h Ad Kd Qd Jd Td 9d 8d 7d 6d 5d 4d 3d 2d Ac');
    const r = calculateEquity(Array.from({ length: 10 }, (_, i) => cards.slice(4 * i, 4 * i + 4)), OMAHA);
    expect(r.exact).toBe(true);
    expect(r.runouts).toBe(792); // C(12, 5)
    expect(r.players.reduce((s, p) => s + p.equity, 0)).toBeCloseTo(1, 10);
    const river = calculateEquity([P('As Ah Kd Qd'), P('Jc Tc 9h 8h')], { ...OMAHA, board: P('Ks 9c 2d Qh 3c') });
    expect(river.runouts).toBe(1);
    expect(river.players.map((p) => p.equity)).toEqual([0, 1]); // Jc Tc + Ks Qh 9c, a straight, beats kings and queens
  });

  it('rejects hands of the wrong size, clashing cards and ranges', () => {
    const a = P('As Ah Kd Qd');
    const b = P('Jc Tc 9h 8h');
    expect(() => calculateEquity([P('As Ah'), P('Kd Kc')], OMAHA)).toThrowError(code('INVALID_ARGUMENT'));
    expect(() => calculateEquity([P('As Ah'), P('Kd Kc')], OMAHA)).toThrowError(/4 to 6 hole cards; hand 0 has 2/);
    expect(() => calculateEquity([P('As Ah Kd Qd Jd Td 9d'), b], OMAHA)).toThrowError(code('INVALID_ARGUMENT'));
    expect(() => calculateEquity([a, P('Jc Tc 9h 8h 7h')], OMAHA)).toThrowError(/Hand 1 must have exactly 4 cards, got 5/);
    expect(() => calculateEquity([a, P('Jc Tc 9h As')], OMAHA)).toThrowError(code('DUPLICATE_CARD'));
    expect(() => calculateEquity([a, b], { ...OMAHA, board: P('Jc 2c 3c') })).toThrowError(code('DUPLICATE_CARD'));
    expect(() => calculateEquity([a, [3, 7, 11, 60]], OMAHA)).toThrowError(code('INVALID_CARD'));
    const all = Array.from({ length: 48 }, (_, i) => i);
    const eight = Array.from({ length: 8 }, (_, i) => all.slice(6 * i, 6 * i + 6)); // 48 hole cards, 4 left
    expect(() => calculateEquity(eight, OMAHA)).toThrowError(code('NOT_ENOUGH_CARDS'));
    expect(() => calculateRangeEquity(['AA', 'KK'], OMAHA)).toThrowError(code('INVALID_ARGUMENT'));
    expect(() => calculateRangeEquity([[a], [b]], OMAHA)).toThrowError(/does not support Omaha/);
    expect(() => parseRange('AA', OMAHA)).toThrowError(code('INVALID_ARGUMENT'));
    expect(() => parseRange('AA', OMAHA)).toThrowError(/not available for Omaha/);
    // Hold'em is still the default, with two cards per hand
    expect(() => calculateEquity([a, b])).toThrowError(/Hand 0 must have exactly 2 cards, got 4/);
  });
});
