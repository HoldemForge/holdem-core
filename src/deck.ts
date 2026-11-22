import { assertDistinctCards, type Card } from './card.js';
import { HoldemError } from './errors.js';
import { secureRandom, type RandomSource } from './random.js';

/** A fresh, ordered 52-card deck (`0..51`). */
export function createDeck(): Card[] {
  return Array.from({ length: 52 }, (_, i) => i);
}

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
