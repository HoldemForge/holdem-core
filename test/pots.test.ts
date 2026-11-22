import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HoldemError, buildPots, settlePots, type Contribution } from '../src/index.js';

describe('buildPots', () => {
  it('makes a single pot when everyone matched', () => {
    expect(buildPots([{ id: 'a', amount: 100 }, { id: 'b', amount: 100 }])).toEqual([
      { amount: 200, eligible: ['a', 'b'] },
    ]);
  });

  it('builds side pots for all-ins of different sizes', () => {
    const pots = buildPots([
      { id: 'short', amount: 30 },
      { id: 'mid', amount: 80 },
      { id: 'big', amount: 200 },
      { id: 'big2', amount: 200 },
    ]);
    expect(pots).toEqual([
      { amount: 120, eligible: ['short', 'mid', 'big', 'big2'] },
      { amount: 150, eligible: ['mid', 'big', 'big2'] },
      { amount: 240, eligible: ['big', 'big2'] },
    ]);
  });

  it('keeps folded chips in the pot without making the folder eligible', () => {
    const pots = buildPots([
      { id: 'a', amount: 50, folded: true },
      { id: 'b', amount: 100 },
      { id: 'c', amount: 100 },
    ]);
    expect(pots).toEqual([{ amount: 250, eligible: ['b', 'c'] }]);
  });

  it('returns an uncalled bet as its own pot', () => {
    expect(buildPots([{ id: 'a', amount: 40 }, { id: 'b', amount: 100 }])).toEqual([
      { amount: 80, eligible: ['a', 'b'] },
      { amount: 60, eligible: ['b'] },
    ]);
  });

  it('rolls chips no live player matched into the highest live pot', () => {
    expect(buildPots([
      { id: 'live', amount: 20 },
      { id: 'folder', amount: 60, folded: true },
    ])).toEqual([{ amount: 80, eligible: ['live'] }]);
    expect(buildPots([{ id: 'live', amount: 0 }, { id: 'folder', amount: 10, folded: true }])).toEqual([
      { amount: 10, eligible: ['live'] },
    ]);
  });

  it('validates input', () => {
    expect(() => buildPots([{ id: 'a', amount: 10, folded: true }])).toThrow(HoldemError);
    expect(() => buildPots([{ id: 'a', amount: -1 }])).toThrow(HoldemError);
    expect(() => buildPots([{ id: 'a', amount: 1.5 }])).toThrow(HoldemError);
    expect(() => buildPots([{ id: 'a', amount: 1 }, { id: 'a', amount: 1 }])).toThrow(HoldemError);
    expect(() => buildPots([{ id: '', amount: 1 }])).toThrow(HoldemError);
  });
});

describe('settlePots', () => {
  it('pays the short all-in the main pot and the next best the side pot', () => {
    const s = settlePots(
      [{ id: 'a', amount: 50 }, { id: 'b', amount: 100 }, { id: 'c', amount: 100 }],
      { scores: { a: 900, b: 500, c: 700 } },
    );
    expect(s.payouts).toEqual({ a: 150, b: 0, c: 100 });
    expect(s.net).toEqual({ a: 100, b: -100, c: 0 });
    expect(s.pots.map((p) => p.winners)).toEqual([['a'], ['c']]);
  });

  it('splits ties and gives odd chips by seat order', () => {
    const s = settlePots(
      [{ id: 'a', amount: 7 }, { id: 'b', amount: 7 }, { id: 'c', amount: 7, folded: true }],
      { scores: new Map([['a', 10], ['b', 10]]), oddChipOrder: ['c', 'b', 'a'] },
    );
    expect(s.pots[0]!.shares).toEqual({ b: 11, a: 10 });
    expect(s.payouts).toEqual({ a: 10, b: 11, c: 0 });
  });

  it('needs no scores when everyone else folded', () => {
    const s = settlePots([{ id: 'a', amount: 3, folded: true }, { id: 'b', amount: 6 }]);
    expect(s.payouts).toEqual({ a: 0, b: 9 });
  });

  it('reports a missing score for a contested pot', () => {
    expect(() => settlePots([{ id: 'a', amount: 5 }, { id: 'b', amount: 5 }], { scores: { a: 1 } })).toThrowError(
      expect.objectContaining({ code: 'MISSING_SCORE' }),
    );
  });

  const table = fc
    .array(
      fc.record({ amount: fc.integer({ min: 0, max: 10_000 }), folded: fc.boolean(), score: fc.integer({ min: 0, max: 5 }) }),
      { minLength: 2, maxLength: 10 },
    )
    .filter((players) => players.some((p) => !p.folded));

  it('always conserves chips, never pays a folder, and pays only the best live hand of each pot', () => {
    fc.assert(
      fc.property(table, (players) => {
        const contributions: Contribution[] = players.map((p, i) => ({ id: `p${i}`, amount: p.amount, folded: p.folded }));
        const scores = Object.fromEntries(players.map((p, i) => [`p${i}`, p.score]));
        const s = settlePots(contributions, { scores });

        const total = players.reduce((sum, p) => sum + p.amount, 0);
        expect(s.pots.reduce((sum, p) => sum + p.amount, 0)).toBe(total);
        expect(Object.values(s.payouts).reduce((a, b) => a + b, 0)).toBe(total);
        expect(Object.values(s.net).reduce((a, b) => a + b, 0)).toBe(0);
        players.forEach((p, i) => {
          if (p.folded) expect(s.payouts[`p${i}`]).toBe(0);
        });
        for (const pot of s.pots) {
          const best = Math.max(...pot.eligible.map((id) => scores[id]!));
          for (const id of pot.winners) {
            if (pot.eligible.length > 1) expect(scores[id]).toBe(best);
          }
          const shares = Object.values(pot.shares);
          expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
        }
      }),
      { numRuns: 2_000 },
    );
  });
});
