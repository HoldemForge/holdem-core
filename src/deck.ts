import { assertDistinctCards, assertShortDeckCards, type Card } from './card.js';
import { HoldemError } from './errors.js';
import { secureRandom, type RandomSource } from './random.js';

/**
 * The game being played:
 *
 * - `'holdem'` — Texas Hold'em, 52 cards.
 * - `'short-deck'` — Short Deck, also called 6+ Hold'em: 36 cards, sixes through aces, a flush beats
 *   a full house, A-6-7-8-9 is the lowest straight.
 * - `'omaha'` — Omaha, 52 cards: 4 hole cards (or 5 or 6), and a hand is exactly two of them plus
 *   exactly three board cards. Hold'em hand rankings. {@link calculateEquity} supports it; range
 *   notation describes two-card hands, so {@link parseRange} and {@link calculateRangeEquity} do not.
 */
export type Game = 'holdem' | 'short-deck' | 'omaha';

/** @internal Reads a `game` option (default `'holdem'`); rejects anything that is not a {@link Game}. */
export function readGame(game: Game | undefined): Game {
  if (game === undefined) return 'holdem';
  if (game === 'holdem' || game === 'short-deck' || game === 'omaha') return game;
  throw new HoldemError('INVALID_ARGUMENT', `Unknown game "${String(game)}"; expected "holdem", "short-deck" or "omaha"`);
}

/** A fresh, ordered 52-card deck (`0..51`). */
export function createDeck(): Card[] {
  return Array.from({ length: 52 }, (_, i) => i);
}

/** A fresh, ordered 36-card short deck: the sixes through the aces (`16..51`). */
export function createShortDeck(): Card[] {
  return Array.from({ length: 36 }, (_, i) => 16 + i);
}

/** The 2s–5s (`0..15`), which the short deck leaves out. */
const LOW_CARDS: readonly Card[] = Array.from({ length: 16 }, (_, i) => i);

/**
 * Shuffles `items` in place with an unbiased Fisher–Yates shuffle and returns the same array.
 * Uses {@link secureRandom} unless another {@link RandomSource} is given.
 */
export function shuffle<T>(items: T[], random: RandomSource = secureRandom): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = random.int(i + 1);
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return items;
}

/** Returns a shuffled copy, leaving `items` untouched. */
export function shuffled<T>(items: readonly T[], random: RandomSource = secureRandom): T[] {
  return shuffle(items.slice(), random);
}

/** A shuffled deck you can deal from. */
export class Deck {
  private readonly cards: Card[];

  /**
   * @param random  randomness for the shuffle (defaults to {@link secureRandom})
   * @param exclude cards to leave out, e.g. known hole cards in a simulation
   */
  constructor(random: RandomSource = secureRandom, exclude: readonly Card[] = []) {
    assertDistinctCards(exclude);
    const excluded = new Set(exclude);
    this.cards = shuffle(createDeck().filter((c) => !excluded.has(c)), random);
  }

  /** Number of cards left. */
  get remaining(): number {
    return this.cards.length;
  }

  /**
   * Deals `count` cards from the top.
   * @throws {HoldemError} `NOT_ENOUGH_CARDS`
   */
  deal(count = 1): Card[] {
    if (!Number.isInteger(count) || count < 0) {
      throw new HoldemError('INVALID_ARGUMENT', `count must be a non-negative integer, got ${count}`);
    }
    if (count > this.cards.length) {
      throw new HoldemError('NOT_ENOUGH_CARDS', `Cannot deal ${count} cards, only ${this.cards.length} left`);
    }
    return this.cards.splice(this.cards.length - count, count).reverse();
  }
}

/**
 * A shuffled 36-card short deck (6+ Hold'em) you can deal from: a {@link Deck} without the 2s–5s.
 *
 * ```ts
 * const deck = new ShortDeck();            // cryptographically secure shuffle
 * deck.remaining;                          // 36
 * ```
 */
export class ShortDeck extends Deck {
  /**
   * @param random  randomness for the shuffle (defaults to {@link secureRandom})
   * @param exclude cards to leave out, e.g. known hole cards in a simulation; each must be a six or higher
   * @throws {HoldemError} `CARD_NOT_IN_DECK` | `INVALID_CARD` | `DUPLICATE_CARD`
   */
  constructor(random: RandomSource = secureRandom, exclude: readonly Card[] = []) {
    assertShortDeckCards(exclude);
    super(random, [...LOW_CARDS, ...exclude]);
  }
}
