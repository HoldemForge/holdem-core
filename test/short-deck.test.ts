import { describe, expect, it } from 'vitest';
import {
  Deck,
  HandCategory,
  HoldemError,
  ShortDeck,
  categoryOf,
  compareShortDeckHands,
  createSeededRandom,
  createShortDeck,
  describeScore,
  evaluateShortDeckHand,
  formatCards,
  handName,
  parseCards,
  scoreHand,
  scoreShortDeckHand,
  shuffle,
  winners,
} from '../src/index.js';
import { STRENGTH_TO_CATEGORY, bestKey, compareNaive } from './short-deck-reference.js';

const score = (s: string) => scoreShortDeckHand(parseCards(s));
const evaluate = (s: string) => evaluateShortDeckHand(parseCards(s));
const code = (c: string) => expect.objectContaining({ code: c });

describe('short-deck categories', () => {
  const cases: Array<[string, HandCategory, string, string]> = [
    ['As Ks Qs Js Ts 6d 7c', HandCategory.StraightFlush, 'Royal Flush', 'As Ks Qs Js Ts'],
    ['Ts 9s 8s 7s 6s Ad Kc', HandCategory.StraightFlush, 'Straight Flush, Ten-high', 'Ts 9s 8s 7s 6s'],
    ['As 6s 7s 8s 9s Kd Qc', HandCategory.StraightFlush, 'Straight Flush, Nine-high', '9s 8s 7s 6s As'],
    ['Ah Ad Ac As Kd 6d 7c', HandCategory.FourOfAKind, 'Four of a Kind, Aces', 'As Ah Ad Ac Kd'],
    ['Kh Qh 9h 7h 6h Kd Ks', HandCategory.Flush, 'Flush, King-high', 'Kh Qh 9h 7h 6h'],
    ['6h 8h 9h Jh Qh Ah Kd', HandCategory.Flush, 'Flush, Ace-high', 'Ah Qh Jh 9h 8h'],
    ['Kh Kd Ks Tc Td 6s 7h', HandCategory.FullHouse, 'Full House, Kings full of Tens', 'Ks Kh Kd Td Tc'],
    ['Kh Kd Ks Tc Td Th 7h', HandCategory.FullHouse, 'Full House, Kings full of Tens', 'Ks Kh Kd Th Td'],
    ['Ah 6d 7c 8s 9h Kd Kc', HandCategory.Straight, 'Straight, Nine-high', '9h 8s 7c 6d Ah'],
    ['Ah 6d 7c 8s 9h Td Kc', HandCategory.Straight, 'Straight, Ten-high', 'Td 9h 8s 7c 6d'],
    ['Ah Kd Qc Js Th 9c 6d', HandCategory.Straight, 'Straight, Ace-high', 'Ah Kd Qc Js Th'],
    ['Qh Qd Qs 6c 7d 9s Th', HandCategory.ThreeOfAKind, 'Three of a Kind, Queens', 'Qs Qh Qd Th 9s'],
    ['Jh Jd 7s 7c 8d 9s Ah', HandCategory.TwoPair, 'Two Pair, Jacks and Sevens', 'Jh Jd 7s 7c Ah'],
    ['Jh Jd 7s 7c 8d 8s 6h', HandCategory.TwoPair, 'Two Pair, Jacks and Eights', 'Jh Jd 8s 8d 7s'],
    ['7h 7d 6s Tc Jd 9s Ah', HandCategory.Pair, 'Pair of Sevens', '7h 7d Ah Jd Tc'],
    ['6h 7d 9s Tc Jd Ks Ah', HandCategory.HighCard, 'High Card, Ace', 'Ah Ks Jd Tc 9s'],
  ];

  it.each(cases)('%s → %s', (hand, category, description, best) => {
    const r = evaluate(hand);
    expect(r.category).toBe(category);
    expect(categoryOf(r.score)).toBe(category);
    expect(r.description).toBe(description);
    expect(describeScore(r.score)).toBe(description);
    expect(formatCards(r.cards)).toBe(best);
    expect(scoreShortDeckHand(r.cards)).toBe(r.score);
    expect(STRENGTH_TO_CATEGORY[bestKey(parseCards(hand))[0]!]).toBe(category);
  });

  it('names categories', () => {
    expect(handName(score('As Ks Qs Js Ts'))).toBe('Royal Flush');
    expect(handName(score('As 6s 7s 8s 9s'))).toBe('Straight Flush');
    expect(handName(score('Kh Qh 9h 7h 6h'))).toBe('Flush');
    expect(handName(score('Kh Kd Ks Tc Td'))).toBe('Full House');
    expect(handName(score('6c 6d 7h 9s Kd'))).toBe('Pair');
  });
});

describe('short-deck ordering', () => {
  it('ranks a flush above a full house and a straight above three of a kind', () => {
    const ladder = [
      '6h 7d 9s Tc Qd', '6h 6d 9s Tc Qd', '6h 6d 9s 9c Qd', '6h 6d 6s Tc Qd', 'Ah 6d 7s 8c 9d',
      '6h 6d 6s Tc Td', '6h 7h 9h Th Qh', '6h 6d 6s 6c Qd', 'Ah 6h 7h 8h 9h',
    ];
    const scores = ladder.map(score);
    for (let i = 1; i < scores.length; i++) expect(scores[i]!).toBeGreaterThan(scores[i - 1]!);
    expect(score('6h 7h 8h 9h Jh')).toBeGreaterThan(score('As Ad Ac Ks Kd')); // weakest flush > best full house
  });

  it('plays A-6-7-8-9 as the lowest straight', () => {
    expect(compareShortDeckHands(parseCards('Ah 6d 7c 8s 9h'), parseCards('6d 7c 8s 9h Tc'))).toBe(-1);
    expect(compareShortDeckHands(parseCards('Ah 6d 7c 8s 9h'), parseCards('Ad Ac As Kd Qh'))).toBe(1); // beats trips
    expect(compareShortDeckHands(parseCards('Ah 6d 7c 8s 9h'), parseCards('As 6c 7d 8h 9c'))).toBe(0);
    // A-6-7-8-9 plus a ten is the ten-high straight
    expect(score('Ah 6d 7c 8s 9h Tc')).toBe(score('6d 7c 8s 9h Tc'));
  });

  it('handles kickers and splits as in Hold\'em', () => {
    expect(compareShortDeckHands(parseCards('Ah Ad Kc 8s 7d'), parseCards('As Ac Qc 8d 7h'))).toBe(1);
    expect(compareShortDeckHands(parseCards('Ah Kh 6c 7d 9s Jc Qd'), parseCards('As Ks 6c 7d 9s Jc Qd'))).toBe(0);
    expect(score('Ah Ad Kc Kd Qc Qd 6s')).toBe(score('Ah Ad Kc Kd Qc 7s 6s'));
    expect(winners([score('Kh Qh 9h 7h 6h'), score('As Ad Ac Ks Kd')])).toEqual([0]);
  });

  it('works with 5, 6 and 7 cards', () => {
    expect(categoryOf(score('Ah Ad Ac Kd Ks'))).toBe(HandCategory.FullHouse);
    expect(categoryOf(score('Ah Ad Ac Kd Ks 6c'))).toBe(HandCategory.FullHouse);
    expect(categoryOf(score('6s 7s 8s 9s Ts Js Qs'))).toBe(HandCategory.StraightFlush);
  });

  it('keeps short-deck scores on their own scale and leaves Hold\'em scores unchanged', () => {
    const cards = parseCards('Kh Kd Ks Tc Td 2s 3h');
    expect(scoreHand(cards)).toBe((6 << 20) | (11 << 16) | (8 << 12));
    expect(score('6c 7d 9h Th Qs')).toBeGreaterThan(scoreHand(parseCards('As Ks Qs Js Ts')));
    // the same five cards keep their category in both games
    expect(categoryOf(score('Kh Kd Ks Tc Td'))).toBe(categoryOf(scoreHand(parseCards('Kh Kd Ks Tc Td'))));
  });
});

describe('short-deck validation', () => {
  it('rejects the 2s to 5s', () => {
    for (const low of ['2c', '3d', '4h', '5s']) {
      const hand = parseCards(`As Ks Qs Js ${low}`);
      expect(() => scoreShortDeckHand(hand)).toThrowError(code('CARD_NOT_IN_DECK'));
      expect(() => evaluateShortDeckHand(hand)).toThrowError(code('CARD_NOT_IN_DECK'));
      expect(() => compareShortDeckHands(hand, parseCards('As Ks Qs Js Ts'))).toThrowError(code('CARD_NOT_IN_DECK'));
    }
    expect(() => scoreShortDeckHand(parseCards('As Ks Qs Js Ts 9s 5d'))).toThrowError(/5d is not in the short deck/);
  });

  it('rejects wrong sizes, invalid and duplicate cards', () => {
    expect(() => scoreShortDeckHand(parseCards('As Ks Qs Js'))).toThrowError(code('INVALID_HAND_SIZE'));
    expect(() => scoreShortDeckHand(parseCards('As Ks Qs Js Ts 9s 8s 7s'))).toThrow(HoldemError);
    expect(() => evaluateShortDeckHand(parseCards('As Ks Qs Js'))).toThrowError(code('INVALID_HAND_SIZE'));
    expect(() => evaluateShortDeckHand([51, 50, 49, 48, 60])).toThrowError(code('INVALID_CARD'));
    expect(() => evaluateShortDeckHand(parseCards('As As Qs Js Ts'))).toThrowError(code('DUPLICATE_CARD'));
  });
});

describe('exhaustive: all 376,992 five-card short-deck hands', () => {
  it('matches the combinatorial category counts and has exactly 1,404 distinct strengths', () => {
    const counts = new Array<number>(9).fill(0);
    const distinct = new Set<number>();
    const hand = [0, 0, 0, 0, 0];
    for (let a = 16; a < 52; a++)
      for (let b = a + 1; b < 52; b++)
        for (let c = b + 1; c < 52; c++)
          for (let d = c + 1; d < 52; d++)
            for (let e = d + 1; e < 52; e++) {
              hand[0] = a; hand[1] = b; hand[2] = c; hand[3] = d; hand[4] = e;
              const s = scoreShortDeckHand(hand);
              counts[categoryOf(s)]!++;
              distinct.add(s);
            }
    // high card, pair, two pair, trips, straight, flush, full house, quads, straight flush (derivation in scripts/verify-short-deck.ts)
    expect(counts).toEqual([122_400, 193_536, 36_288, 16_128, 6_120, 480, 1_728, 288, 24]);
    expect(counts.reduce((s, x) => s + x, 0)).toBe(376_992);
    expect(distinct.size).toBe(1404);
  });
});

/**
 * Cross-check against the independent naive reference in ./short-deck-reference.ts.
 * `npm run verify:short-deck` runs it on all 8,347,680 seven-card hands and 1,000,000 showdowns.
 */
describe('agrees with the naive short-deck reference', () => {
  const random = createSeededRandom('short-deck-unit');

  it('on the category of 20,000 random 7-card hands', () => {
    for (let i = 0; i < 20_000; i++) {
      const cards = new ShortDeck(random).deal(7);
      const ours = categoryOf(scoreShortDeckHand(cards));
      const theirs = STRENGTH_TO_CATEGORY[bestKey(cards)[0]!];
      if (ours !== theirs) throw new Error(`Mismatch on ${formatCards(cards)}: ${ours} vs ${theirs}`);
    }
  });

  it('on who wins 10,000 random heads-up showdowns', () => {
    for (let i = 0; i < 10_000; i++) {
      const cards = new ShortDeck(random).deal(9);
      const board = cards.slice(4);
      const a = [cards[0]!, cards[1]!, ...board];
      const b = [cards[2]!, cards[3]!, ...board];
      expect(compareShortDeckHands(a, b), `${formatCards(a)} vs ${formatCards(b)}`).toBe(compareNaive(a, b));
    }
  });
});

describe('short deck', () => {
  it('creates the 36 cards from the sixes to the aces', () => {
    const deck = createShortDeck();
    expect(deck).toHaveLength(36);
    expect(deck[0]).toBe(parseCards('6c')[0]);
    expect(deck[35]).toBe(parseCards('As')[0]);
    expect(new Set(deck).size).toBe(36);
    expect(formatCards(deck.filter((c) => c >> 2 === 4))).toBe('6c 6d 6h 6s');
  });

  it('deals all 36 cards once, reproducibly with a seed', () => {
    const deck = new ShortDeck();
    expect(deck).toBeInstanceOf(Deck);
    expect(deck.remaining).toBe(36);
    const dealt = deck.deal(36);
    expect(dealt.slice().sort((x, y) => x - y)).toEqual(createShortDeck());
    expect(deck.remaining).toBe(0);
    expect(() => deck.deal(1)).toThrowError(code('NOT_ENOUGH_CARDS'));

    const seeded = new ShortDeck(createSeededRandom('replay')).deal(36);
    expect(new ShortDeck(createSeededRandom('replay')).deal(36)).toEqual(seeded);
    // the same unbiased Fisher–Yates shuffle as `shuffle`, dealt from the top
    expect(seeded).toEqual(shuffle(createShortDeck(), createSeededRandom('replay')).reverse());
  });

  it('leaves out excluded cards and rejects cards it does not have', () => {
    const known = parseCards('As Kd');
    const deck = new ShortDeck(createSeededRandom(1), known);
    expect(deck.remaining).toBe(34);
    expect(deck.deal(34)).not.toContain(known[0]);
    expect(() => new ShortDeck(createSeededRandom(1), parseCards('As 5d'))).toThrowError(code('CARD_NOT_IN_DECK'));
    expect(() => new ShortDeck(createSeededRandom(1), parseCards('As As'))).toThrowError(code('DUPLICATE_CARD'));
    expect(() => new ShortDeck(createSeededRandom(1), [52])).toThrowError(code('INVALID_CARD'));
  });
});
