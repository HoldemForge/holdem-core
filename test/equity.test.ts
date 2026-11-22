import pokersolver from 'pokersolver';
import { describe, expect, it } from 'vitest';
import { HoldemError, calculateEquity, createSeededRandom, formatCard, parseCards } from '../src/index.js';

const { Hand } = pokersolver;

/** Brute-force reference using pokersolver on every runout. */
function reference(hands: number[][], board: number[]) {
  const used = new Set([...hands.flat(), ...board]);
  const stub = Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c));
  const missing = 5 - board.length;
  const wins = hands.map(() => 0);
  const ties = hands.map(() => 0);
  let runouts = 0;
  const walk = (start: number, picked: number[]) => {
    if (picked.length === missing) {
      const full = [...board, ...picked];
      const solved = hands.map((h) => Hand.solve([...h, ...full].map(formatCard)));
      const w = Hand.winners(solved);
      solved.forEach((s, i) => {
        if (!w.includes(s)) return;
        if (w.length === 1) wins[i]!++;
        else ties[i]!++;
      });
      runouts++;
      return;
    }
    for (let i = start; i < stub.length; i++) walk(i + 1, [...picked, stub[i]!]);
  };
  walk(0, []);
  return { wins, ties, runouts };
}

describe('calculateEquity', () => {
  it('enumerates the turn and river exactly and agrees with a pokersolver brute force', () => {
    const hands = [parseCards('Ah Kh'), parseCards('Qs Qd'), parseCards('7c 8c')];
    const board = parseCards('Qh 9h 6c');
    const r = calculateEquity(hands, { board });
    const ref = reference(hands, board);
    expect(r.exact).toBe(true);
    expect(r.runouts).toBe(ref.runouts);
    r.players.forEach((p, i) => {
      expect(Math.round(p.win * r.runouts)).toBe(ref.wins[i]);
      expect(Math.round(p.tie * r.runouts)).toBe(ref.ties[i]);
    });
    expect(r.players.reduce((s, p) => s + p.equity, 0)).toBeCloseTo(1, 12);
  });

  it('computes preflop all-ins exactly (AA vs KK)', () => {
    const r = calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')]);
    expect(r.exact).toBe(true);
    expect(r.runouts).toBe(1_712_304);
    expect(r.players[0]!.equity).toBeGreaterThan(0.81);
    expect(r.players[0]!.equity).toBeLessThan(0.83);
    expect(r.players[0]!.equity + r.players[1]!.equity).toBeCloseTo(1, 12);
  });

  it('splits identical hands evenly', () => {
    const r = calculateEquity([parseCards('Ad Kd'), parseCards('Ac Kc')], { board: parseCards('2h 7s 9h') });
    expect(r.players[0]!.equity).toBeCloseTo(r.players[1]!.equity, 10);
    expect(r.players[0]!.tie).toBeGreaterThan(0.9);
  });

  it('handles a complete board and dead cards', () => {
    const r = calculateEquity([parseCards('Ah Ad'), parseCards('Kh Kd')], { board: parseCards('2c 7s 9d Jc 3h') });
    expect(r.runouts).toBe(1);
    expect(r.players.map((p) => p.equity)).toEqual([1, 0]);
    const withDead = calculateEquity([parseCards('Ah Ad'), parseCards('Kh Kd')], {
      board: parseCards('2c 7s 9d Jc'),
      dead: parseCards('Ks'),
    });
    expect(withDead.runouts).toBe(43);
    expect(withDead.players[1]!.win).toBeCloseTo(1 / 43, 12);
  });

  it('simulates with a seeded source when enumeration is too large', () => {
    const hands = [parseCards('As Ah'), parseCards('Kd Kc')];
    const a = calculateEquity(hands, { exactLimit: 0, iterations: 50_000, random: createSeededRandom(1) });
    const b = calculateEquity(hands, { exactLimit: 0, iterations: 50_000, random: createSeededRandom(1) });
    const exact = calculateEquity(hands);
    expect(a.exact).toBe(false);
    expect(a.runouts).toBe(50_000);
    expect(a).toEqual(b);
    expect(Math.abs(a.players[0]!.equity - exact.players[0]!.equity)).toBeLessThan(0.01);
    const secure = calculateEquity(hands, { exactLimit: 0, iterations: 2_000 });
    expect(secure.players[0]!.equity).toBeGreaterThan(0.7);
  });

  it('supports up to ten players', () => {
    const hands = parseCards('As Ks Qs Js Ts 9s 8s 7s 6s 5s 4s 3s 2s Ah Kh Qh Jh Th 9h 8h');
    const pairs = Array.from({ length: 10 }, (_, i) => hands.slice(2 * i, 2 * i + 2));
    const r = calculateEquity(pairs);
    expect(r.exact).toBe(true);
    expect(r.runouts).toBe(201_376);
    expect(r.players.reduce((s, p) => s + p.equity, 0)).toBeCloseTo(1, 10);
  });

  it('validates input', () => {
    const aa = parseCards('As Ah');
    const kk = parseCards('Kd Kc');
    expect(() => calculateEquity([aa])).toThrow(HoldemError);
    expect(() => calculateEquity([aa, parseCards('Kd')])).toThrow(HoldemError);
    expect(() => calculateEquity([aa, kk], { board: parseCards('2c 3c 4c 5c 6c 7c') })).toThrow(HoldemError);
    expect(() => calculateEquity([aa, parseCards('As Kc')])).toThrowError(expect.objectContaining({ code: 'DUPLICATE_CARD' }));
    expect(() => calculateEquity([aa, kk], { iterations: 0 })).toThrow(HoldemError);
    const almostAll = Array.from({ length: 52 }, (_, i) => i).filter((c) => !aa.includes(c) && !kk.includes(c)).slice(0, 46);
    expect(() => calculateEquity([aa, kk], { dead: almostAll })).toThrowError(expect.objectContaining({ code: 'NOT_ENOUGH_CARDS' }));
  });
});
