import { assertShortDeckCards, formatCard, isCard, rankName, type Card } from './card.js';
import { HoldemError } from './errors.js';

/** Hand categories from weakest to strongest. The numeric value is the category part of a {@link HandScore}. */
export const HandCategory = {
  HighCard: 0,
  Pair: 1,
  TwoPair: 2,
  ThreeOfAKind: 3,
  Straight: 4,
  Flush: 5,
  FullHouse: 6,
  FourOfAKind: 7,
  StraightFlush: 8,
} as const;
export type HandCategory = (typeof HandCategory)[keyof typeof HandCategory];

const CATEGORY_NAMES = [
  'High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush',
] as const;

/**
 * Strength of the best five-card hand as a single integer: **higher is better, equal means a tie**.
 *
 * Layout: `category << 20 | r1 << 16 | r2 << 12 | r3 << 8 | r4 << 4 | r5`, where `r1..r5` are the
 * ranks that decide the hand in order of importance. There are exactly 7,462 distinct values.
 *
 * Short-deck scores ({@link scoreShortDeckHand}) add a strength tier in bits 24–27 that puts the
 * flush above the full house. They are all larger than any Hold'em score, so only compare scores
 * from the same game; {@link categoryOf}, {@link handName} and {@link describeScore} read both.
 * There are exactly 1,404 distinct short-deck values.
 *
 * Omaha scores ({@link scoreOmahaHand}) are Hold'em scores of the best two-plus-three hand, so the
 * two games share one scale.
 */
export type HandScore = number;

// ---------------------------------------------------------------------------
// Lookup tables over 13-bit rank masks (bit r = rank r present). 4 × 8 KiB, built once.

const MASKS = 1 << 13;
const HIGH_BIT = new Int8Array(MASKS);
const BIT_COUNT = new Uint8Array(MASKS);
const STRAIGHT_HIGH = new Int8Array(MASKS);
const WHEEL = (1 << 12) | 0b1111; // A-2-3-4-5

HIGH_BIT[0] = -1;
for (let m = 1; m < MASKS; m++) {
  HIGH_BIT[m] = 31 - Math.clz32(m);
  BIT_COUNT[m] = BIT_COUNT[m >> 1]! + (m & 1);
}
for (let m = 0; m < MASKS; m++) {
  let high = -1;
  for (let top = 12; top >= 4; top--) {
    const run = 0b11111 << (top - 4);
    if ((m & run) === run) {
      high = top;
      break;
    }
  }
  if (high < 0 && (m & WHEEL) === WHEEL) high = 3; // five-high straight
  STRAIGHT_HIGH[m] = high;
}

// Short deck (6+ Hold'em): no 2–5, so the lowest straight is A-6-7-8-9 (nine-high).
const SHORT_STRAIGHT_HIGH = new Int8Array(MASKS);
const SHORT_WHEEL = (1 << 12) | (0b1111 << 4); // A-6-7-8-9
/** Ranks 2–5 in a rank mask: none of them exist in the short deck. */
const LOW_RANKS = 0b1111;
for (let m = 0; m < MASKS; m++) {
  let high = -1;
  for (let top = 12; top >= 8; top--) {
    const run = 0b11111 << (top - 4);
    if ((m & run) === run) {
      high = top;
      break;
    }
  }
  if (high < 0 && (m & SHORT_WHEEL) === SHORT_WHEEL) high = 7; // nine-high straight, the ace plays low
  SHORT_STRAIGHT_HIGH[m] = high;
}

/** Short-deck score prefix: strength tier in bits 24–27, then the usual category in bits 20–23. */
const tier = (strength: number, category: HandCategory): number => (strength << 24) | (category << 20);
const SD_HIGH_CARD = tier(1, HandCategory.HighCard);
const SD_PAIR = tier(2, HandCategory.Pair);
const SD_TWO_PAIR = tier(3, HandCategory.TwoPair);
const SD_TRIPS = tier(4, HandCategory.ThreeOfAKind);
const SD_STRAIGHT = tier(5, HandCategory.Straight);
const SD_FULL_HOUSE = tier(6, HandCategory.FullHouse);
const SD_FLUSH = tier(7, HandCategory.Flush); // a flush beats a full house in the short deck
const SD_QUADS = tier(8, HandCategory.FourOfAKind);
const SD_STRAIGHT_FLUSH = tier(9, HandCategory.StraightFlush);
/** Every short-deck score is at least this; every Hold'em score is below it. */
const SHORT_DECK_SCORES = 1 << 24;

/** Packs the highest `n` ranks of `mask` into consecutive 4-bit slots starting at bit `shift`. */
function kickers(mask: number, n: number, shift: number): number {
  let value = 0;
  for (let i = 0; i < n && mask; i++) {
    const r = HIGH_BIT[mask]!;
    value |= r << shift;
    shift -= 4;
    mask &= ~(1 << r);
  }
  return value;
}

/** Core evaluator over the four suit masks; returns a {@link HandScore}. */
function scoreMasks(c: number, d: number, h: number, s: number): HandScore {
  // Flush (with 5–7 cards at most one suit can hold five or more)
  const flush = BIT_COUNT[c]! >= 5 ? c : BIT_COUNT[d]! >= 5 ? d : BIT_COUNT[h]! >= 5 ? h : BIT_COUNT[s]! >= 5 ? s : 0;
  if (flush) {
    const sf = STRAIGHT_HIGH[flush]!;
    if (sf >= 0) return (8 << 20) | (sf << 16);
  }

  // Rank multiplicity masks: m1 = at least one, m2 = at least two, …
  const m1 = c | d | h | s;
  const m4 = c & d & h & s;
  const m3 = ((c & d) & (h | s)) | ((h & s) & (c | d));
  const m2 = (c & d) | (c & h) | (c & s) | (d & h) | (d & s) | (h & s);

  if (m4) {
    const q = HIGH_BIT[m4]!;
    return (7 << 20) | (q << 16) | kickers(m1 & ~(1 << q), 1, 12);
  }
  if (m3) {
    const t = HIGH_BIT[m3]!;
    const pairs = m2 & ~(1 << t);
    if (pairs) return (6 << 20) | (t << 16) | (HIGH_BIT[pairs]! << 12);
  }
  if (flush) return (5 << 20) | kickers(flush, 5, 16);

  const straight = STRAIGHT_HIGH[m1]!;
  if (straight >= 0) return (4 << 20) | (straight << 16);

  if (m3) {
    const t = HIGH_BIT[m3]!;
    return (3 << 20) | (t << 16) | kickers(m1 & ~(1 << t), 2, 12);
  }
  if (BIT_COUNT[m2]! >= 2) {
    const p1 = HIGH_BIT[m2]!;
    const p2 = HIGH_BIT[m2 & ~(1 << p1)]!;
    return (2 << 20) | (p1 << 16) | (p2 << 12) | kickers(m1 & ~(1 << p1) & ~(1 << p2), 1, 8);
  }
  if (m2) {
    const p = HIGH_BIT[m2]!;
    return (1 << 20) | (p << 16) | kickers(m1 & ~(1 << p), 3, 12);
  }
  return kickers(m1, 5, 16);
}

/** The five ranks of a five-bit mask packed as five kickers (bits 16 down to 0). */
function fiveRanks(m: number): number {
  const r1 = HIGH_BIT[m]!;
  m ^= 1 << r1;
  const r2 = HIGH_BIT[m]!;
  m ^= 1 << r2;
  const r3 = HIGH_BIT[m]!;
  m ^= 1 << r3;
  const r4 = HIGH_BIT[m]!;
  return (r1 << 16) | (r2 << 12) | (r3 << 8) | (r4 << 4) | HIGH_BIT[m ^ (1 << r4)]!;
}

/**
 * @internal {@link scoreMasks} for exactly five cards (Omaha scores 60 of them per hand): the number
 * of distinct ranks gives the shape, and `c ^ d ^ h ^ s` marks the ranks held an odd number of times.
 */
export function scoreFiveMasks(c: number, d: number, h: number, s: number): HandScore {
  const m1 = c | d | h | s;
  const odd = c ^ d ^ h ^ s;
  switch (BIT_COUNT[m1]) {
    case 5: {
      // five ranks: straight flush, flush, straight or high card
      const straight = STRAIGHT_HIGH[m1]!;
      const flush = m1 === c || m1 === d || m1 === h || m1 === s;
      if (straight >= 0) return ((flush ? 8 : 4) << 20) | (straight << 16);
      return (flush ? 5 << 20 : 0) | fiveRanks(m1);
    }
    case 4: {
      // one pair: the pair is the only rank held an even number of times
      const p = HIGH_BIT[m1 & ~odd]!;
      return (1 << 20) | (p << 16) | kickers(odd, 3, 12);
    }
    case 3: {
      // two pair (one odd rank, the kicker) or three of a kind (all three ranks odd)
      if (BIT_COUNT[odd] === 1) {
        const pairs = m1 & ~odd;
        const p1 = HIGH_BIT[pairs]!;
        return (2 << 20) | (p1 << 16) | (HIGH_BIT[pairs & ~(1 << p1)]! << 12) | (HIGH_BIT[odd]! << 8);
      }
      const t = HIGH_BIT[((c & d) & (h | s)) | ((h & s) & (c | d))]!;
      return (3 << 20) | (t << 16) | kickers(m1 & ~(1 << t), 2, 12);
    }
    default: {
      // two ranks: four of a kind (the kicker is odd) or a full house (the trips are odd)
      const quads = c & d & h & s;
      if (quads) return (7 << 20) | (HIGH_BIT[quads]! << 16) | (HIGH_BIT[odd]! << 12);
      return (6 << 20) | (HIGH_BIT[odd]! << 16) | (HIGH_BIT[m1 & ~odd]! << 12);
    }
  }
}

/** Short-deck version of {@link scoreMasks}: nine-high A-6-7-8-9 straights, flush above full house. */
function scoreShortMasks(c: number, d: number, h: number, s: number): HandScore {
  const flush = BIT_COUNT[c]! >= 5 ? c : BIT_COUNT[d]! >= 5 ? d : BIT_COUNT[h]! >= 5 ? h : BIT_COUNT[s]! >= 5 ? s : 0;
  if (flush) {
    const sf = SHORT_STRAIGHT_HIGH[flush]!;
    if (sf >= 0) return SD_STRAIGHT_FLUSH | (sf << 16);
  }

  const m1 = c | d | h | s;
  const m4 = c & d & h & s;
  const m3 = ((c & d) & (h | s)) | ((h & s) & (c | d));
  const m2 = (c & d) | (c & h) | (c & s) | (d & h) | (d & s) | (h & s);

  // Checked in short-deck order. With at most 7 cards a flush never shares a hand with four of a kind
  // or a full house (either pair would need 8 cards): the score tiers are what rank a flush higher.
  if (m4) {
    const q = HIGH_BIT[m4]!;
    return SD_QUADS | (q << 16) | kickers(m1 & ~(1 << q), 1, 12);
  }
  if (flush) return SD_FLUSH | kickers(flush, 5, 16);
  if (m3) {
    const t = HIGH_BIT[m3]!;
    const pairs = m2 & ~(1 << t);
    if (pairs) return SD_FULL_HOUSE | (t << 16) | (HIGH_BIT[pairs]! << 12);
  }

  const straight = SHORT_STRAIGHT_HIGH[m1]!;
  if (straight >= 0) return SD_STRAIGHT | (straight << 16);

  if (m3) {
    const t = HIGH_BIT[m3]!;
    return SD_TRIPS | (t << 16) | kickers(m1 & ~(1 << t), 2, 12);
  }
  if (BIT_COUNT[m2]! >= 2) {
    const p1 = HIGH_BIT[m2]!;
    const p2 = HIGH_BIT[m2 & ~(1 << p1)]!;
    return SD_TWO_PAIR | (p1 << 16) | (p2 << 12) | kickers(m1 & ~(1 << p1) & ~(1 << p2), 1, 8);
  }
  if (m2) {
    const p = HIGH_BIT[m2]!;
    return SD_PAIR | (p << 16) | kickers(m1 & ~(1 << p), 3, 12);
  }
  return SD_HIGH_CARD | kickers(m1, 5, 16);
}

/**
 * Scores the best five-card hand among 5, 6 or 7 cards. Fast path: no allocation, no validation
 * beyond the card count — pass distinct, valid cards (see {@link assertDistinctCards}).
 *
 * ```ts
 * scoreHand(parseCards('As Ks Qs Js Ts 2d 3c')) > scoreHand(parseCards('Ah Ad Ac As Kd 2d 3c')) // true
 * ```
 * @throws {HoldemError} `INVALID_HAND_SIZE`
 */
export function scoreHand(cards: ArrayLike<Card>): HandScore {
  const n = cards.length;
  if (n < 5 || n > 7) throw new HoldemError('INVALID_HAND_SIZE', `Expected 5 to 7 cards, got ${n}`);
  let c = 0, d = 0, h = 0, s = 0;
  for (let i = 0; i < n; i++) {
    const card = cards[i]!;
    const bit = 1 << (card >> 2);
    switch (card & 3) {
      case 0: c |= bit; break;
      case 1: d |= bit; break;
      case 2: h |= bit; break;
      default: s |= bit;
    }
  }
  return scoreMasks(c, d, h, s);
}

/**
 * Scores the best five-card **short-deck** (6+ Hold'em) hand among 5, 6 or 7 cards from the
 * 36-card deck (sixes through aces). A flush beats a full house, A-6-7-8-9 is the lowest straight
 * (nine-high, below 6-7-8-9-T), and everything else ranks as in Texas Hold'em.
 *
 * Fast path like {@link scoreHand}: no allocation, no validation beyond the card count and the
 * deck — pass distinct, valid cards. Compare the result only with other short-deck scores.
 *
 * ```ts
 * scoreShortDeckHand(parseCards('Kh Qh 9h 7h 6h')) > scoreShortDeckHand(parseCards('As Ad Ac Ks Kd')) // true: flush beats full house
 * ```
 * @throws {HoldemError} `INVALID_HAND_SIZE` | `CARD_NOT_IN_DECK` (a 2, 3, 4 or 5)
 */
export function scoreShortDeckHand(cards: ArrayLike<Card>): HandScore {
  const n = cards.length;
  if (n < 5 || n > 7) throw new HoldemError('INVALID_HAND_SIZE', `Expected 5 to 7 cards, got ${n}`);
  let c = 0, d = 0, h = 0, s = 0;
  for (let i = 0; i < n; i++) {
    const card = cards[i]!;
    const bit = 1 << (card >> 2);
    switch (card & 3) {
      case 0: c |= bit; break;
      case 1: d |= bit; break;
      case 2: h |= bit; break;
      default: s |= bit;
    }
  }
  if ((c | d | h | s) & LOW_RANKS) throw notInShortDeck(cards);
  return scoreShortMasks(c, d, h, s);
}

/** The error for a 2–5 passed to the short-deck evaluator (off the hot path). */
function notInShortDeck(cards: ArrayLike<Card>): HoldemError {
  const low = Array.from(cards).find((card) => card >> 2 < 4)!;
  return new HoldemError('CARD_NOT_IN_DECK', `${formatCard(low)} is not in the short deck (it has no 2s, 3s, 4s or 5s)`);
}

/** Category part of a score (Hold'em or short deck). */
export function categoryOf(score: HandScore): HandCategory {
  return ((score >> 20) & 15) as HandCategory;
}

/** Compares two scores: negative if `a` loses, positive if `a` wins, `0` for a tie. */
export function compareScores(a: HandScore, b: HandScore): number {
  return a - b;
}

/**
 * Compares two hands of 5–7 cards each (e.g. hole cards + board).
 * Returns `1` if `a` wins, `-1` if `b` wins, `0` for a split.
 */
export function compareHands(a: ArrayLike<Card>, b: ArrayLike<Card>): -1 | 0 | 1 {
  const d = scoreHand(a) - scoreHand(b);
  return d > 0 ? 1 : d < 0 ? -1 : 0;
}

/**
 * Compares two short-deck hands of 5–7 cards each (see {@link scoreShortDeckHand}).
 * Returns `1` if `a` wins, `-1` if `b` wins, `0` for a split.
 * @throws {HoldemError} `INVALID_HAND_SIZE` | `CARD_NOT_IN_DECK`
 */
export function compareShortDeckHands(a: ArrayLike<Card>, b: ArrayLike<Card>): -1 | 0 | 1 {
  const d = scoreShortDeckHand(a) - scoreShortDeckHand(b);
  return d > 0 ? 1 : d < 0 ? -1 : 0;
}

/** Indices of the winning scores (several on a split). */
export function winners(scores: readonly HandScore[]): number[] {
  let best = -1;
  let result: number[] = [];
  scores.forEach((score, i) => {
    if (score > best) {
      best = score;
      result = [i];
    } else if (score === best) {
      result.push(i);
    }
  });
  return result;
}

/** Full description of an evaluated hand. */
export interface HandResult {
  /** Comparable strength; see {@link HandScore}. */
  readonly score: HandScore;
  readonly category: HandCategory;
  /** Category name, e.g. `"Full House"` (`"Royal Flush"` for the ace-high straight flush). */
  readonly name: string;
  /** Human-readable description, e.g. `"Full House, Kings full of Tens"`. */
  readonly description: string;
  /** The five cards that make the hand, strongest first. */
  readonly cards: Card[];
}

/**
 * Evaluates 5–7 distinct cards and explains the result.
 *
 * ```ts
 * const r = evaluateHand(parseCards('Kh Kd Ks Tc Td 2s 3h'));
 * r.description           // "Full House, Kings full of Tens"
 * formatCards(r.cards)    // "Kh Kd Ks Tc Td"
 * ```
 * @throws {HoldemError} `INVALID_HAND_SIZE` | `INVALID_CARD` | `DUPLICATE_CARD`
 */
export function evaluateHand(cards: readonly Card[]): HandResult {
  const seen = new Set<Card>();
  for (const card of cards) {
    if (!isCard(card)) throw new HoldemError('INVALID_CARD', `Invalid card value: ${String(card)}`);
    if (seen.has(card)) throw new HoldemError('DUPLICATE_CARD', `Card ${formatCard(card)} is used more than once`);
    seen.add(card);
  }
  return explain(cards, scoreHand(cards));
}

/**
 * Evaluates 5–7 distinct **short-deck** cards and explains the result (see {@link scoreShortDeckHand}
 * for the rules).
 *
 * ```ts
 * const r = evaluateShortDeckHand(parseCards('Ah 6d 7c 8s 9h Kd Kc'));
 * r.description           // "Straight, Nine-high"
 * formatCards(r.cards)    // "9h 8s 7c 6d Ah"
 * ```
 * @throws {HoldemError} `INVALID_HAND_SIZE` | `INVALID_CARD` | `DUPLICATE_CARD` | `CARD_NOT_IN_DECK`
 */
export function evaluateShortDeckHand(cards: readonly Card[]): HandResult {
  assertShortDeckCards(cards);
  return explain(cards, scoreShortDeckHand(cards));
}

/** @internal Describes `score`, the score of `cards`, and picks its five cards. */
export function explain(cards: readonly Card[], score: HandScore): HandResult {
  const category = categoryOf(score);
  const best = bestFive(cards, score, category);
  return { score, category, name: handName(score), description: describeScore(score), cards: best };
}

/** Ranks encoded in a score, most important first (length depends on the category). */
function scoreRanks(score: HandScore): number[] {
  // high card, pair, two pair, trips, straight, flush, full house, quads, straight flush
  const counts = [5, 4, 3, 3, 1, 5, 2, 2, 1][categoryOf(score)]!;
  const ranks: number[] = [];
  for (let i = 0; i < counts; i++) ranks.push((score >> (16 - 4 * i)) & 15);
  return ranks;
}

/** Category name of a score (Hold'em or short deck); the ace-high straight flush is `"Royal Flush"`. */
export function handName(score: HandScore): string {
  const category = categoryOf(score);
  if (category === HandCategory.StraightFlush && ((score >> 16) & 15) === 12) return 'Royal Flush';
  return CATEGORY_NAMES[category]!;
}

/** Human-readable description of a score (Hold'em or short deck), e.g. `"Two Pair, Aces and Fives"`. */
export function describeScore(score: HandScore): string {
  const [a = 0, b = 0] = scoreRanks(score);
  switch (categoryOf(score)) {
    case HandCategory.StraightFlush:
      return a === 12 ? 'Royal Flush' : `Straight Flush, ${rankName(a)}-high`;
    case HandCategory.FourOfAKind:
      return `Four of a Kind, ${rankName(a, true)}`;
    case HandCategory.FullHouse:
      return `Full House, ${rankName(a, true)} full of ${rankName(b, true)}`;
    case HandCategory.Flush:
      return `Flush, ${rankName(a)}-high`;
    case HandCategory.Straight:
      return `Straight, ${rankName(a)}-high`;
    case HandCategory.ThreeOfAKind:
      return `Three of a Kind, ${rankName(a, true)}`;
    case HandCategory.TwoPair:
      return `Two Pair, ${rankName(a, true)} and ${rankName(b, true)}`;
    case HandCategory.Pair:
      return `Pair of ${rankName(a, true)}`;
    default:
      return `High Card, ${rankName(a)}`;
  }
}

/** Picks the actual five cards behind a score. */
function bestFive(cards: readonly Card[], score: HandScore, category: HandCategory): Card[] {
  const ranks = scoreRanks(score);
  const pool = cards.slice().sort((x, y) => y - x);
  const take = (rank: number, count: number, suit = -1): Card[] => {
    const out: Card[] = [];
    for (let i = 0; i < pool.length && out.length < count; i++) {
      const card = pool[i]!;
      if (card >> 2 === rank && (suit < 0 || (card & 3) === suit)) {
        out.push(card);
        pool.splice(i--, 1);
      }
    }
    return out;
  };
  // The ace plays low in the five-high wheel and in the short deck's nine-high A-6-7-8-9.
  const straightRanks = (high: number) =>
    high === 3 ? [3, 2, 1, 0, 12]
    : high === 7 && score >= SHORT_DECK_SCORES ? [7, 6, 5, 4, 12]
    : [high, high - 1, high - 2, high - 3, high - 4];

  let flushSuit = -1;
  if (category === HandCategory.Flush || category === HandCategory.StraightFlush) {
    const perSuit = [0, 0, 0, 0];
    for (const card of cards) perSuit[card & 3]!++;
    flushSuit = perSuit.findIndex((n) => n >= 5);
  }

  switch (category) {
    case HandCategory.StraightFlush:
    case HandCategory.Straight:
      return straightRanks(ranks[0]!).flatMap((r) => take(r, 1, flushSuit));
    case HandCategory.Flush:
      return ranks.flatMap((r) => take(r, 1, flushSuit));
    case HandCategory.FourOfAKind:
      return [...take(ranks[0]!, 4), ...take(ranks[1]!, 1)];
    case HandCategory.FullHouse:
      return [...take(ranks[0]!, 3), ...take(ranks[1]!, 2)];
    case HandCategory.ThreeOfAKind:
      return [...take(ranks[0]!, 3), ...take(ranks[1]!, 1), ...take(ranks[2]!, 1)];
    case HandCategory.TwoPair:
      return [...take(ranks[0]!, 2), ...take(ranks[1]!, 2), ...take(ranks[2]!, 1)];
    case HandCategory.Pair:
      return [...take(ranks[0]!, 2), ...ranks.slice(1).flatMap((r) => take(r, 1))];
    default:
      return ranks.flatMap((r) => take(r, 1));
  }
}
