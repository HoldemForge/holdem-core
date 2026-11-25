import { assertDistinctCards, parseCards, RANKS, type Card } from './card.js';
import { readGame, type Game } from './deck.js';
import { HoldemError } from './errors.js';

/** Two hole cards, higher card value first. */
export type Combo = readonly [Card, Card];

export interface RangeOptions {
  /**
   * `'holdem'` (default) or `'short-deck'`. In the short deck `random` covers the 630 hands of the
   * 36-card deck, and any token that names a 2, 3, 4 or 5 is an error. `'omaha'` is rejected:
   * range notation describes two-card hands.
   */
  game?: Game;
}

const HAND_CLASS = /^([2-9tjqka])([2-9tjqka])([so]?)$/i;
const TOKEN_SEPARATOR = /[\s,;]+/;

type Suitedness = '' | 's' | 'o';

interface HandClass {
  /** Higher rank, `0..12`. */
  high: number;
  /** Lower rank (equal to `high` for pairs). */
  low: number;
  suited: Suitedness;
}

function rankIndex(ch: string): number {
  return RANKS.indexOf(ch.toUpperCase());
}

/** `lowest` is the lowest rank in the deck: `0` (deuce) for Hold'em, `4` (six) for the short deck. */
function parseClass(text: string, token: string, lowest: number): HandClass {
  const m = HAND_CLASS.exec(text);
  if (!m) throw new HoldemError('INVALID_RANGE', `Invalid hand "${text}" in range token "${token}"`);
  const a = rankIndex(m[1]!);
  const b = rankIndex(m[2]!);
  if (Math.min(a, b) < lowest) throw notInShortDeck(text, token);
  const suited = m[3]!.toLowerCase() as Suitedness;
  if (a === b && suited !== '') {
    throw new HoldemError('INVALID_RANGE', `A pair cannot be suited or offsuit: "${text}" in "${token}"`);
  }
  return { high: Math.max(a, b), low: Math.min(a, b), suited };
}

function notInShortDeck(text: string, token: string): HoldemError {
  const where = text === token ? `"${token}"` : `"${text}" in "${token}"`;
  return new HoldemError('INVALID_RANGE', `${where} needs a 2, 3, 4 or 5, which the short deck does not have`);
}

function classLabel(high: number, low: number, suited: Suitedness): string {
  return RANKS[high]! + RANKS[low]! + suited;
}

/** All combos of one hand class, higher card first: pairs 6, suited 4, offsuit 12, both 16. */
function combosOf(high: number, low: number, suited: Suitedness, out: Combo[]): void {
  for (let s1 = 3; s1 >= 0; s1--) {
    for (let s2 = 3; s2 >= 0; s2--) {
      if (high === low) {
        if (s2 >= s1) continue;
      } else if ((suited === 's' && s1 !== s2) || (suited === 'o' && s1 === s2)) {
        continue;
      }
      out.push([high * 4 + s1, low * 4 + s2]);
    }
  }
}

function expandToken(token: string, lowest: number, out: Combo[]): void {
  const lower = token.toLowerCase();
  if (lower === 'random' || lower === 'any') {
    for (let high = 12; high >= lowest; high--) {
      for (let low = high; low >= lowest; low--) combosOf(high, low, '', out);
    }
    return;
  }

  const dash = token.split('-');
  if (dash.length > 2) throw new HoldemError('INVALID_RANGE', `Invalid range token "${token}"`);
  if (dash.length === 2) {
    const a = parseClass(dash[0]!, token, lowest);
    const b = parseClass(dash[1]!, token, lowest);
    const aPair = a.high === a.low;
    const bPair = b.high === b.low;
    if (aPair && bPair) {
      for (let r = Math.max(a.high, b.high); r >= Math.min(a.high, b.high); r--) combosOf(r, r, '', out);
      return;
    }
    if (aPair || bPair || a.suited !== b.suited) {
      throw new HoldemError('INVALID_RANGE', `Both ends of "${token}" must be the same kind of hand`);
    }
    if (a.high === b.high) {
      // Same top card, a span of kickers: "KTs-K8s".
      for (let k = Math.max(a.low, b.low); k >= Math.min(a.low, b.low); k--) combosOf(a.high, k, a.suited, out);
      return;
    }
    if (a.high - a.low === b.high - b.low) {
      // Same gap, stepping both cards: "T9s-65s", "J9o-75o".
      const top = a.high > b.high ? a : b;
      const steps = Math.abs(a.high - b.high);
      for (let i = 0; i <= steps; i++) combosOf(top.high - i, top.low - i, a.suited, out);
      return;
    }
    throw new HoldemError(
      'INVALID_RANGE',
      `"${token}" must keep the same top card (e.g. KTs-K8s) or the same gap (e.g. T9s-65s)`,
    );
  }

  if (token.endsWith('+')) {
    const c = parseClass(token.slice(0, -1), token, lowest);
    if (c.high === c.low) {
      // "QQ+": this pair and every higher pair.
      for (let r = 12; r >= c.high; r--) combosOf(r, r, '', out);
    } else {
      // "ATs+": raise the kicker up to one below the top card.
      for (let k = c.high - 1; k >= c.low; k--) combosOf(c.high, k, c.suited, out);
    }
    return;
  }

  if (HAND_CLASS.test(token)) {
    const c = parseClass(token, token, lowest);
    combosOf(c.high, c.low, c.suited, out);
    return;
  }

  let cards: Card[];
  try {
    cards = parseCards(token);
  } catch {
    throw new HoldemError('INVALID_RANGE', `Invalid range token "${token}"`);
  }
  if (cards.length !== 2) throw new HoldemError('INVALID_RANGE', `"${token}" must name exactly two cards`);
  try {
    assertDistinctCards(cards);
  } catch {
    throw new HoldemError('INVALID_RANGE', `"${token}" uses the same card twice`);
  }
  const [x, y] = cards as [Card, Card];
  if (Math.min(x, y) >> 2 < lowest) throw notInShortDeck(token, token);
  out.push(x > y ? [x, y] : [y, x]);
}

/**
 * Expands range notation into the distinct two-card combos it covers.
 *
 * Tokens are separated by commas or spaces:
 *
 * | Token | Meaning | Combos |
 * |---|---|---|
 * | `QQ` | one pair | 6 |
 * | `AKs` / `AKo` / `AK` | suited / offsuit / both | 4 / 12 / 16 |
 * | `QQ+` | QQ, KK, AA | 18 |
 * | `ATs+` | ATs, AJs, AQs, AKs | 16 |
 * | `99-66` | 99, 88, 77, 66 | 24 |
 * | `KTs-K8s` | KTs, K9s, K8s | 12 |
 * | `T9s-65s` | T9s, 98s, 87s, 76s, 65s | 20 |
 * | `AsKs` | one exact hand | 1 |
 * | `random` (or `any`) | every hand | 1326 (630 in the short deck) |
 *
 * Ranks are `2`–`9`, `T`, `J`, `Q`, `K`, `A` in any case; hands overlapping several tokens are kept once.
 * With `{ game: 'short-deck' }` only sixes and higher exist, so a token naming a 2–5 (`22+`, `A5s`) is rejected.
 * Omaha hands have four or more hole cards, which this notation cannot describe: `{ game: 'omaha' }` throws.
 *
 * ```ts
 * parseRange('QQ+, AKs').length                          // 22
 * parseRange('random', { game: 'short-deck' }).length    // 630
 * ```
 * @throws {HoldemError} `INVALID_RANGE` | `INVALID_ARGUMENT` (unknown game, or `'omaha'`)
 */
export function parseRange(text: string, options: RangeOptions = {}): Combo[] {
  const game = readGame(options.game);
  if (game === 'omaha') {
    throw new HoldemError('INVALID_ARGUMENT', 'Range notation describes two-card hands; it is not available for Omaha');
  }
  const lowest = game === 'short-deck' ? 4 : 0;
  const normalized = text.trim().replace(/\s*-\s*/g, '-');
  if (normalized === '') throw new HoldemError('INVALID_RANGE', 'Range is empty');
  const all: Combo[] = [];
  for (const token of normalized.split(TOKEN_SEPARATOR)) expandToken(token, lowest, all);
  const seen = new Set<number>();
  return all.filter(([a, b]) => {
    const key = a * 52 + b;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Hand class of a combo in range notation: `"AA"`, `"AKs"` or `"AKo"`.
 * @throws {HoldemError} `INVALID_HAND_SIZE` | `INVALID_CARD` | `DUPLICATE_CARD`
 */
export function comboClass(combo: readonly Card[]): string {
  if (combo.length !== 2) throw new HoldemError('INVALID_HAND_SIZE', `A combo has exactly 2 cards, got ${combo.length}`);
  assertDistinctCards(combo);
  const [x, y] = combo as unknown as Combo;
  const high = Math.max(x >> 2, y >> 2);
  const low = Math.min(x >> 2, y >> 2);
  if (high === low) return classLabel(high, low, '');
  return classLabel(high, low, (x & 3) === (y & 3) ? 's' : 'o');
}
