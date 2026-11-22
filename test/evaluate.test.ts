import { describe, expect, it } from 'vitest';
import {
  HandCategory,
  HoldemError,
  categoryOf,
  compareHands,
  compareScores,
  describeScore,
  evaluateHand,
  formatCards,
  handName,
  parseCards,
  scoreHand,
  winners,
} from '../src/index.js';

const score = (s: string) => scoreHand(parseCards(s));
const evaluate = (s: string) => evaluateHand(parseCards(s));

describe('categories', () => {
  const cases: Array<[string, HandCategory, string, string]> = [
    ['As Ks Qs Js Ts 2d 3c', HandCategory.StraightFlush, 'Royal Flush', 'As Ks Qs Js Ts'],
    ['9s 8s 7s 6s 5s 2d 3c', HandCategory.StraightFlush, 'Straight Flush, Nine-high', '9s 8s 7s 6s 5s'],
    ['As 2s 3s 4s 5s Kd Qc', HandCategory.StraightFlush, 'Straight Flush, Five-high', '5s 4s 3s 2s As'],
    ['Ah Ad Ac As Kd 2d 3c', HandCategory.FourOfAKind, 'Four of a Kind, Aces', 'As Ah Ad Ac Kd'],
    ['Kh Kd Ks Tc Td 2s 3h', HandCategory.FullHouse, 'Full House, Kings full of Tens', 'Ks Kh Kd Td Tc'],
    ['Kh Kd Ks Tc Td Th 3h', HandCategory.FullHouse, 'Full House, Kings full of Tens', 'Ks Kh Kd Th Td'],
    ['2h 5h 7h 9h Jh 3c 4d', HandCategory.Flush, 'Flush, Jack-high', 'Jh 9h 7h 5h 2h'],
    ['2h 5h 7h 9h Jh Ah Kd', HandCategory.Flush, 'Flush, Ace-high', 'Ah Jh 9h 7h 5h'],
    ['Ah 2d 3c 4s 5h 9c Td', HandCategory.Straight, 'Straight, Five-high', '5h 4s 3c 2d Ah'],
    ['Ah Kd Qc Js Th 9c 2d', HandCategory.Straight, 'Straight, Ace-high', 'Ah Kd Qc Js Th'],
    ['Qh Qd Qs 2c 4d 6s 8h', HandCategory.ThreeOfAKind, 'Three of a Kind, Queens', 'Qs Qh Qd 8h 6s'],
    ['Jh Jd 4s 4c 8d 9s Ah', HandCategory.TwoPair, 'Two Pair, Jacks and Fours', 'Jh Jd 4s 4c Ah'],
    ['Jh Jd 4s 4c 8d 8s 2h', HandCategory.TwoPair, 'Two Pair, Jacks and Eights', 'Jh Jd 8s 8d 4s'],
    ['7h 7d 2s 4c 8d 9s Ah', HandCategory.Pair, 'Pair of Sevens', '7h 7d Ah 9s 8d'],
    ['2h 4d 6s 8c Td Qs Ah', HandCategory.HighCard, 'High Card, Ace', 'Ah Qs Td 8c 6s'],
  ];

  it.each(cases)('%s → %s', (hand, category, description, best) => {
    const r = evaluate(hand);
    expect(r.category).toBe(category);
    expect(categoryOf(r.score)).toBe(category);
    expect(r.description).toBe(description);
    expect(describeScore(r.score)).toBe(description);
    expect(formatCards(r.cards)).toBe(best);
    expect(r.cards).toHaveLength(5);
    expect(scoreHand(r.cards)).toBe(r.score);
  });

  it('names categories', () => {
    expect(handName(score('As Ks Qs Js Ts'))).toBe('Royal Flush');
    expect(handName(score('Ks Qs Js Ts 9s'))).toBe('Straight Flush');
    expect(handName(score('2c 2d 5h 9s Kd'))).toBe('Pair');
  });
});

describe('ordering', () => {
  it('ranks categories in poker order', () => {
    const ladder = [
      '2h 4d 6s 8c Td', '2h 2d 6s 8c Td', '2h 2d 6s 6c Td', '2h 2d 2s 8c Td', '2h 3d 4s 5c 6d',
      '2h 4h 6h 8h Th', '2h 2d 2s Tc Td', '2h 2d 2s 2c Td', '2h 3h 4h 5h 6h',
    ];
    const scores = ladder.map(score);
    for (let i = 1; i < scores.length; i++) expect(scores[i]!).toBeGreaterThan(scores[i - 1]!);
  });

  it('handles kickers, wheels and splits', () => {
    expect(compareHands(parseCards('Ah Ad Kc 7s 3d'), parseCards('As Ac Qc 7d 3h'))).toBe(1);
    expect(compareHands(parseCards('Ah 2d 3c 4s 5h'), parseCards('2d 3c 4s 5h 6c'))).toBe(-1);
    expect(compareHands(parseCards('Ah Kh 2c 3d 5s 8c 9d'), parseCards('As Ks 2c 3d 5s 8c 9d'))).toBe(0);
    // the board plays: both hands use the same five cards
    expect(compareHands(parseCards('2c 3d Ah Kh Qh Jh Th'), parseCards('4c 5d Ah Kh Qh Jh Th'))).toBe(0);
    // two pair: third pair kicker counts as the fifth card
    expect(score('Ah Ad Kc Kd Qc Qd 2s')).toBe(score('Ah Ad Kc Kd Qc 3s 2s'));
    expect(compareScores(score('Ah Ad Kc Kd 7c'), score('Ah Ad Kc Kd 6c'))).toBeGreaterThan(0);
  });

  it('picks winners', () => {
    expect(winners([5, 9, 3])).toEqual([1]);
    expect(winners([9, 5, 9])).toEqual([0, 2]);
    expect(winners([])).toEqual([]);
  });

  it('works with 5, 6 and 7 cards', () => {
    expect(categoryOf(score('Ah Ad Ac Kd Ks'))).toBe(HandCategory.FullHouse);
    expect(categoryOf(score('Ah Ad Ac Kd Ks 2c'))).toBe(HandCategory.FullHouse);
    expect(categoryOf(score('2s 3s 4s 5s 9s 6s'))).toBe(HandCategory.StraightFlush);
  });
});

describe('validation', () => {
  it('rejects wrong sizes, invalid and duplicate cards', () => {
    expect(() => scoreHand(parseCards('As Ks Qs Js'))).toThrowError(expect.objectContaining({ code: 'INVALID_HAND_SIZE' }));
    expect(() => scoreHand(parseCards('As Ks Qs Js Ts 9s 8s 7s'))).toThrow(HoldemError);
    expect(() => evaluateHand([51, 50, 49, 48, 60])).toThrowError(expect.objectContaining({ code: 'INVALID_CARD' }));
    expect(() => evaluateHand(parseCards('As As Qs Js Ts'))).toThrowError(expect.objectContaining({ code: 'DUPLICATE_CARD' }));
  });
});

describe('exhaustive: all 2,598,960 five-card hands', () => {
  it('matches the known category counts and has exactly 7,462 distinct strengths', () => {
    const counts = new Array<number>(9).fill(0);
    const distinct = new Set<number>();
    const hand = [0, 0, 0, 0, 0];
    for (let a = 0; a < 52; a++)
      for (let b = a + 1; b < 52; b++)
        for (let c = b + 1; c < 52; c++)
          for (let d = c + 1; d < 52; d++)
            for (let e = d + 1; e < 52; e++) {
              hand[0] = a; hand[1] = b; hand[2] = c; hand[3] = d; hand[4] = e;
              const s = scoreHand(hand);
              counts[s >> 20]!++;
              distinct.add(s);
            }
    expect(counts).toEqual([1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
    expect(distinct.size).toBe(7462);
  });
});
