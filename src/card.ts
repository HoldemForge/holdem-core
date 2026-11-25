import { HoldemError } from './errors.js';

/**
 * A playing card encoded as an integer in `0..51`: `rank * 4 + suit`.
 *
 * - rank: `0` = deuce … `12` = ace
 * - suit: `0` = clubs, `1` = diamonds, `2` = hearts, `3` = spades
 *
 * Plain numbers keep hot loops allocation-free; use {@link parseCard} and
 * {@link formatCard} at the edges of your program.
 */
export type Card = number;

/** Rank characters indexed by rank value (`'2'` … `'A'`). */
export const RANKS = '23456789TJQKA';
/** Suit characters indexed by suit value (`'c'`, `'d'`, `'h'`, `'s'`). */
export const SUITS = 'cdhs';

const RANK_NAMES = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'] as const;
const RANK_PLURALS = ['Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'] as const;

const SUIT_ALIASES: Record<string, number> = {
  c: 0, d: 1, h: 2, s: 3,
  '♣': 0, '♦': 1, '♥': 2, '♠': 3,
  '♧': 0, '♢': 1, '♡': 2, '♤': 3,
};

const CARD_TOKEN = /(10|[2-9tjqka])([cdhs♣♦♥♠♧♢♡♤])/giy;
const SEPARATOR = /[\s,;|/]+/y;

/** Builds a card from a rank (`0..12`) and a suit (`0..3`). */
export function makeCard(rank: number, suit: number): Card {
  if (!Number.isInteger(rank) || rank < 0 || rank > 12 || !Number.isInteger(suit) || suit < 0 || suit > 3) {
    throw new HoldemError('INVALID_CARD', `Invalid rank/suit: ${rank}/${suit}`);
  }
  return rank * 4 + suit;
}

/** Rank of a card, `0` (deuce) … `12` (ace). */
export function rankOf(card: Card): number {
  return card >> 2;
}

/** Suit of a card, `0` (clubs) … `3` (spades). */
export function suitOf(card: Card): number {
  return card & 3;
}

/** True when `value` is an integer card in `0..51`. */
export function isCard(value: unknown): value is Card {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 52;
}

function rankFromChar(ch: string): number {
  return ch === '10' ? 8 : RANKS.indexOf(ch.toUpperCase());
}

/**
 * Parses one card such as `"As"`, `"td"`, `"10h"` or `"K♠"`.
 * @throws {HoldemError} `INVALID_CARD`
 */
export function parseCard(text: string): Card {
  CARD_TOKEN.lastIndex = 0;
  const trimmed = text.trim();
  const m = CARD_TOKEN.exec(trimmed);
  if (!m || CARD_TOKEN.lastIndex !== trimmed.length) {
    throw new HoldemError('INVALID_CARD', `Invalid card: "${text}"`);
  }
  return rankFromChar(m[1]!) * 4 + SUIT_ALIASES[m[2]!.toLowerCase()]!;
}

/**
 * Parses several cards. Accepts a string (`"AsKd"`, `"As Kd"`, `"As,Kd"`) or an array of card strings.
 * @throws {HoldemError} `INVALID_CARD`
 */
export function parseCards(input: string | readonly string[]): Card[] {
  if (typeof input !== 'string') return input.map(parseCard);
  const text = input.trim();
  const cards: Card[] = [];
  let pos = 0;
  while (pos < text.length) {
    SEPARATOR.lastIndex = pos;
    if (SEPARATOR.exec(text)) {
      pos = SEPARATOR.lastIndex;
      continue;
    }
    CARD_TOKEN.lastIndex = pos;
    const m = CARD_TOKEN.exec(text);
    if (!m) throw new HoldemError('INVALID_CARD', `Invalid card at position ${pos} in "${input}"`);
    cards.push(rankFromChar(m[1]!) * 4 + SUIT_ALIASES[m[2]!.toLowerCase()]!);
    pos = CARD_TOKEN.lastIndex;
  }
  return cards;
}

/**
 * Formats a card as two characters, e.g. `"As"`, `"Td"`.
 * @throws {HoldemError} `INVALID_CARD`
 */
export function formatCard(card: Card): string {
  if (!isCard(card)) throw new HoldemError('INVALID_CARD', `Invalid card value: ${String(card)}`);
  return RANKS[card >> 2]! + SUITS[card & 3]!;
}

/** Formats several cards joined by `separator` (default a single space). */
export function formatCards(cards: readonly Card[], separator = ' '): string {
  return cards.map(formatCard).join(separator);
}

/** English name of a rank, e.g. `rankName(12)` → `"Ace"`; `plural` gives `"Aces"`. */
export function rankName(rank: number, plural = false): string {
  const name = (plural ? RANK_PLURALS : RANK_NAMES)[rank];
  if (name === undefined) throw new HoldemError('INVALID_ARGUMENT', `Invalid rank: ${rank}`);
  return name;
}

/**
 * Throws if any card is invalid or appears more than once across the given groups.
 * @throws {HoldemError} `INVALID_CARD` | `DUPLICATE_CARD`
 */
export function assertDistinctCards(...groups: ReadonlyArray<readonly Card[]>): void {
  let seen = 0n;
  for (const group of groups) {
    for (const card of group) {
      if (!isCard(card)) throw new HoldemError('INVALID_CARD', `Invalid card value: ${String(card)}`);
      const bit = 1n << BigInt(card);
      if (seen & bit) throw new HoldemError('DUPLICATE_CARD', `Card ${formatCard(card)} is used more than once`);
      seen |= bit;
    }
  }
}

/**
 * Like {@link assertDistinctCards}, and also rejects the 2s–5s, which the 36-card short deck does not have.
 * @internal
 * @throws {HoldemError} `CARD_NOT_IN_DECK` | `INVALID_CARD` | `DUPLICATE_CARD`
 */
export function assertShortDeckCards(...groups: ReadonlyArray<readonly Card[]>): void {
  for (const group of groups) {
    for (const card of group) {
      if (isCard(card) && card >> 2 < 4) {
        throw new HoldemError('CARD_NOT_IN_DECK', `${formatCard(card)} is not in the short deck (it has no 2s, 3s, 4s or 5s)`);
      }
    }
  }
  assertDistinctCards(...groups);
}
