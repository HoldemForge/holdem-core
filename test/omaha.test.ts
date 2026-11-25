import { describe, expect, it } from 'vitest';
import {
  Deck,
  HandCategory,
  categoryOf,
  compareOmahaHands,
  createSeededRandom,
  describeScore,
  evaluateHand,
  evaluateOmahaHand,
  formatCards,
  handName,
  parseCards,
  scoreHand,
  scoreOmahaHand,
  winners,
} from '../src/index.js';
import { scoreFiveMasks } from '../src/evaluate.js';
import { bestOmahaKey, classifyFive, compareKeys, compareOmahaNaive } from './omaha-reference.js';
import { OMAHA_SHOWDOWN_TRAPS, OMAHA_TRAPS } from './omaha-traps.js';

const P = parseCards;
const code = (c: string) => expect.objectContaining({ code: c });

describe('Omaha hands', () => {
  // hole, board, category, description, best five, hole cards used, board cards used
  const cases: Array<[string, string, HandCategory, string, string, string, string]> = [
    ['Ah Kh 7c 2d', 'Qh Jh Th 9s 3c', HandCategory.StraightFlush, 'Royal Flush', 'Ah Kh Qh Jh Th', 'Ah Kh', 'Qh Jh Th'],
    ['As 2s Kd Kc', '3s 4s 5s 9h Td', HandCategory.StraightFlush, 'Straight Flush, Five-high', '5s 4s 3s 2s As', '2s As', '5s 4s 3s'],
    ['Qc Qd 7h 2s', 'Qs Qh 9c 8d 3c', HandCategory.FourOfAKind, 'Four of a Kind, Queens', 'Qs Qh Qd Qc 9c', 'Qd Qc', 'Qs Qh 9c'],
    ['Kh Kd 3c 4c', 'Ks Tc Td 2h 7s', HandCategory.FullHouse, 'Full House, Kings full of Tens', 'Ks Kh Kd Td Tc', 'Kh Kd', 'Ks Td Tc'],
    ['Ah 5h Kc Kd', '9h 7h 2h Ks 3c', HandCategory.Flush, 'Flush, Ace-high', 'Ah 9h 7h 5h 2h', 'Ah 5h', '9h 7h 2h'],
    ['Jc Td 2s 2h', 'Qh 9c 8d Ac Ad', HandCategory.Straight, 'Straight, Queen-high', 'Qh Jc Td 9c 8d', 'Jc Td', 'Qh 9c 8d'],
    ['7c 7d As Ks', '7h Jc 4d 2s 9h', HandCategory.ThreeOfAKind, 'Three of a Kind, Sevens', '7h 7d 7c Jc 9h', '7d 7c', '7h Jc 9h'],
    ['Ac Jd 4s 3s', 'As Jh 9c 6d 2h', HandCategory.TwoPair, 'Two Pair, Aces and Jacks', 'As Ac Jh Jd 9c', 'Ac Jd', 'As Jh 9c'],
    ['Ac Kd 4s 3s', 'As Jh 9c 6d 2h', HandCategory.Pair, 'Pair of Aces', 'As Ac Kd Jh 9c', 'Ac Kd', 'As Jh 9c'],
    ['Ac Kd 4s 3s', 'Qs Jh 9c 6d 2h', HandCategory.HighCard, 'High Card, Ace', 'Ac Kd Qs Jh 9c', 'Ac Kd', 'Qs Jh 9c'],
  ];

  it.each(cases)('%s on %s → %s', (hole, board, category, description, best, holeUsed, boardUsed) => {
    const h = P(hole);
    const b = P(board);
    const r = evaluateOmahaHand(h, b);
    expect(r.category).toBe(category);
    expect(r.description).toBe(description);
    expect(r.name).toBe(handName(r.score));
    expect(formatCards(r.cards)).toBe(best);
    expect(formatCards(r.holeCards)).toBe(holeUsed);
    expect(formatCards(r.boardCards)).toBe(boardUsed);
    expect(scoreOmahaHand(h, b)).toBe(r.score);
    expect(describeScore(scoreOmahaHand(h, b))).toBe(description);
    // the same scale as Hold'em: the score of the five cards that play
    expect(scoreHand(r.cards)).toBe(r.score);
    expect(compareKeys(classifyFive(r.cards), bestOmahaKey(h, b))).toBe(0);
  });

  it.each(OMAHA_TRAPS)('%s on %s → %s (%s)', (hole, board, expected) => {
    const h = P(hole);
    const b = P(board);
    const r = evaluateOmahaHand(h, b);
    expect(r.description).toBe(expected);
    expect(r.holeCards).toHaveLength(2);
    expect(r.boardCards).toHaveLength(3);
    for (const c of r.holeCards) expect(h).toContain(c);
    for (const c of r.boardCards) expect(b).toContain(c);
    expect(compareKeys(classifyFive(r.cards), bestOmahaKey(h, b))).toBe(0);
  });

  it.each(OMAHA_SHOWDOWN_TRAPS)('%s vs %s on %s → %i', (a, b, board, expected) => {
    expect(compareOmahaHands(P(a), P(b), P(board))).toBe(expected);
    expect(compareOmahaNaive(P(a), P(b), P(board))).toBe(expected);
  });

  it('reads a board that Hold\'em would play differently', () => {
    // Hold'em: a royal flush. Omaha: one heart in the hand is not enough, the best is K-Q-J-T-9.
    expect(evaluateHand(P('Th 9s Ah Kh Qh Jh 2c')).description).toBe('Royal Flush');
    const r = evaluateOmahaHand(P('Th 9s 8d 7c'), P('Ah Kh Qh Jh 2c'));
    expect(r.description).toBe('Straight, King-high');
    expect(formatCards(r.cards)).toBe('Kh Qh Jh Th 9s');
    expect(formatCards(r.holeCards)).toBe('Th 9s');
    expect(formatCards(r.boardCards)).toBe('Kh Qh Jh');
  });

  it('works with 4, 5 and 6 hole cards on the flop, turn and river', () => {
    expect(categoryOf(scoreOmahaHand(P('Ah Kh 2c 3d'), P('Qh Jh 4h')))).toBe(HandCategory.Flush);
    expect(categoryOf(scoreOmahaHand(P('Ah Kh 2c 3d'), P('Qh Jh Th 4s')))).toBe(HandCategory.StraightFlush);
    expect(categoryOf(scoreOmahaHand(P('Ah Kh 2c 3d 9s'), P('9h 9d 4c')))).toBe(HandCategory.ThreeOfAKind);
    // A-2 or 2-3 with 4-5 and a third board card: no wheel without a 3 or an ace on the board
    expect(describeScore(scoreOmahaHand(P('Ah Kh 2c 3d 9s'), P('9h 9d 4c 5c 7s')))).toBe('Three of a Kind, Nines');
    expect(describeScore(scoreOmahaHand(P('Ah Kh 2c 3d 9s'), P('9h Td 4c 5c 3s')))).toBe('Straight, Five-high');
    expect(describeScore(scoreOmahaHand(P('Ah Kh 2c 3d 9s 9c'), P('9h 9d 4c')))).toBe('Four of a Kind, Nines');
    expect(describeScore(scoreOmahaHand(P('Ah Kh 2c 3d 9s 9c'), P('9h Td 4c 4d')))).toBe('Full House, Nines full of Fours');
    expect(evaluateOmahaHand(P('Ah Kh 2c 3d 9s 9c'), P('9h 9d 4c')).holeCards).toEqual(P('9s 9c'));
  });

  it('compares hands and picks winners on the shared scale', () => {
    const board = P('Kc 8d 7h 6s 2c');
    const nuts = scoreOmahaHand(P('9c 5d Ac As'), board); // 5-6-7-8-9
    const set = scoreOmahaHand(P('Kd Kh Qc Jc'), board);
    const two = scoreOmahaHand(P('Ah Kh 8c 7c'), board); // kings and eights beat the sevens
    expect(winners([set, nuts, two])).toEqual([1]);
    expect(compareOmahaHands(P('Kd Kh Qc Jc'), P('Ah Kh 8c 7c'), board)).toBe(1);
    expect(compareOmahaHands(P('Ah Kh 8c 7c'), P('9c 5d Ac As'), board)).toBe(-1);
    expect(compareOmahaHands(P('9c 5d Ac As'), P('9h 5h Ad 3c'), board)).toBe(0);
    // equal to Hold'em scores of the same five cards
    expect(nuts).toBe(scoreHand(P('9c 5d 8d 7h 6s')));
  });

  it('shows the first of several equal combinations', () => {
    // Four ace-king pairs make the same Broadway straight; the first pair in the hand is shown.
    const r = evaluateOmahaHand(P('Ac Kd Ad Kc'), P('Qs Jh Tc 7d 2h'));
    expect(r.description).toBe('Straight, Ace-high');
    expect(formatCards(r.cards)).toBe('Ac Kd Qs Jh Tc');
    expect(formatCards(r.holeCards)).toBe('Ac Kd');
  });

  it('rejects wrong sizes, invalid and duplicate cards', () => {
    const board = P('Qs Jh 9c 7d 2h');
    for (const hole of ['As Kd Qc', 'As Kd Qc Jd Td 9d 8d', '']) {
      expect(() => scoreOmahaHand(P(hole), board)).toThrowError(code('INVALID_HAND_SIZE'));
      expect(() => evaluateOmahaHand(P(hole), board)).toThrowError(code('INVALID_HAND_SIZE'));
      expect(() => compareOmahaHands(P(hole), P('2c 3c 4c 5c'), board)).toThrowError(code('INVALID_HAND_SIZE'));
    }
    for (const b of ['Qs Jh', 'Qs Jh 9c 7d 2h 3h', '']) {
      expect(() => scoreOmahaHand(P('As Kd Qc Jd'), P(b))).toThrowError(code('INVALID_HAND_SIZE'));
      expect(() => evaluateOmahaHand(P('As Kd Qc Jd'), P(b))).toThrowError(code('INVALID_HAND_SIZE'));
    }
    expect(() => scoreOmahaHand(P('As Kd Qc'), board)).toThrowError(/4 to 6 hole cards, got 3/);
    expect(() => scoreOmahaHand(P('As Kd Qc Jd'), P('Qs Jh'))).toThrowError(/3 to 5 board cards, got 2/);
    expect(() => compareOmahaHands(P('As Kd Qc Jd'), P('2c 3c 4c'), board)).toThrowError(code('INVALID_HAND_SIZE'));
    expect(() => evaluateOmahaHand([51, 50, 49, 60], board)).toThrowError(code('INVALID_CARD'));
    expect(() => evaluateOmahaHand(P('As Kd Qc Qs'), board)).toThrowError(code('DUPLICATE_CARD'));
    expect(() => evaluateOmahaHand(P('As Kd Qc Qc'), board)).toThrowError(code('DUPLICATE_CARD'));
  });
});

describe('the five-card scorer behind Omaha', () => {
  it('equals scoreHand on all 2,598,960 five-card hands', () => {
    const hand = [0, 0, 0, 0, 0];
    const masks = [0, 0, 0, 0];
    let mismatches = 0;
    for (let a = 0; a < 52; a++)
      for (let b = a + 1; b < 52; b++)
        for (let c = b + 1; c < 52; c++)
          for (let d = c + 1; d < 52; d++)
            for (let e = d + 1; e < 52; e++) {
              hand[0] = a; hand[1] = b; hand[2] = c; hand[3] = d; hand[4] = e;
              masks.fill(0);
              for (const card of hand) masks[card & 3]! |= 1 << (card >> 2);
              if (scoreFiveMasks(masks[0]!, masks[1]!, masks[2]!, masks[3]!) !== scoreHand(hand)) mismatches++;
            }
    expect(mismatches).toBe(0);
  });
});

/**
 * Cross-check against the independent naive reference in ./omaha-reference.ts (every two-plus-three
 * combination, classified from sorted ranks). `npm run verify:omaha` runs it on millions of showdowns.
 */
describe('agrees with the naive Omaha reference', () => {
  const random = createSeededRandom('omaha-unit');

  it.each([
    [4, 5, 10_000],
    [4, 3, 2_000],
    [4, 4, 2_000],
    [5, 5, 2_000],
    [6, 5, 2_000],
  ])('with %i hole cards and %i board cards on who wins %i random showdowns', (hole, boardCards, deals) => {
    for (let i = 0; i < deals; i++) {
      const cards = new Deck(random).deal(2 * hole + boardCards);
      const a = cards.slice(0, hole);
      const b = cards.slice(hole, 2 * hole);
      const board = cards.slice(2 * hole);
      const ours = compareOmahaHands(a, b, board);
      if (ours !== compareOmahaNaive(a, b, board)) throw new Error(`Mismatch: ${formatCards(a)} vs ${formatCards(b)} on ${formatCards(board)}`);
    }
  });

  it('on the five cards evaluateOmahaHand shows for 5,000 random hands', () => {
    for (let i = 0; i < 5_000; i++) {
      const cards = new Deck(random).deal(9);
      const hole = cards.slice(0, 4);
      const board = cards.slice(4);
      const r = evaluateOmahaHand(hole, board);
      expect([...r.holeCards, ...r.boardCards].sort((x, y) => x - y)).toEqual(r.cards.slice().sort((x, y) => x - y));
      expect(r.holeCards).toHaveLength(2);
      expect(r.holeCards.every((c) => hole.includes(c)) && r.boardCards.every((c) => board.includes(c))).toBe(true);
      expect(r.cards).toEqual(evaluateHand(r.cards).cards); // strongest first, like Hold'em
      expect(compareKeys(classifyFive(r.cards), bestOmahaKey(hole, board))).toBe(0);
    }
  });
});
