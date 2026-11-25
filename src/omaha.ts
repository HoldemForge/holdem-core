import { assertDistinctCards, type Card } from './card.js';
import { HoldemError } from './errors.js';
import { explain, scoreFiveMasks, scoreHand, type HandResult, type HandScore } from './evaluate.js';

/*
 * Omaha: a hand is exactly two hole cards plus exactly three board cards, ranked as in Hold'em.
 *
 * The fast path packs a card into one of two words — clubs and diamonds in `lo`, hearts and spades
 * in `hi`, each suit a 13-bit rank mask at bit 0 or bit 16 — so a pair of hole cards and a triple of
 * board cards combine with two ORs, and the five cards are scored by the five-card version of the
 * Hold'em core (`scoreFiveMasks`, equal to `scoreHand` on every five-card hand). Nothing is
 * allocated: the combinations come from fixed index tables and the board triples are kept in two
 * preallocated arrays.
 */

/** Index pairs in colexicographic order: the first C(n, 2) only use `0..n-1`, so one table serves 4–6 hole cards. */
const PAIR_A = new Uint8Array(15);
const PAIR_B = new Uint8Array(15);
/** Index triples in the same order: the first C(n, 3) only use `0..n-1` (3–5 board cards). */
const TRIPLE_A = new Uint8Array(10);
const TRIPLE_B = new Uint8Array(10);
const TRIPLE_C = new Uint8Array(10);
/** C(n, 2) for n = 0..6 and C(n, 3) for n = 0..5. */
const PAIRS = [0, 0, 1, 3, 6, 10, 15] as const;
const TRIPLES = [0, 0, 0, 1, 4, 10] as const;

for (let b = 1, k = 0; b < 6; b++) {
  for (let a = 0; a < b; a++, k++) {
    PAIR_A[k] = a;
    PAIR_B[k] = b;
  }
}
for (let c = 2, k = 0; c < 5; c++) {
  for (let b = 1; b < c; b++) {
    for (let a = 0; a < b; a++, k++) {
      TRIPLE_A[k] = a;
      TRIPLE_B[k] = b;
      TRIPLE_C[k] = c;
    }
  }
}

/** Packed board triples of the board loaded last (see {@link loadOmahaBoard}). */
const TRIPLE_LO = new Int32Array(10);
const TRIPLE_HI = new Int32Array(10);
let triples = 0;

/** The card's rank bit inside its word: shifted 16 for diamonds and spades. */
const bit = (card: Card): number => 1 << ((card >> 2) + ((card & 1) << 4));
/** `lo` word of a card: clubs and diamonds. */
const lo = (card: Card): number => ((card & 2) === 0 ? bit(card) : 0);
/** `hi` word of a card: hearts and spades. */
const hi = (card: Card): number => ((card & 2) === 0 ? 0 : bit(card));

/**
 * @internal Loads every three-card combination of the `count` board cards at `cards[at..]` for
 * {@link bestOmahaScore}. The equity loop loads each runout once and then scores every player.
 */
export function loadOmahaBoard(cards: ArrayLike<Card>, at: number, count: number): void {
  triples = TRIPLES[count]!;
  for (let t = 0; t < triples; t++) {
    const x = cards[at + TRIPLE_A[t]!]!;
    const y = cards[at + TRIPLE_B[t]!]!;
    const z = cards[at + TRIPLE_C[t]!]!;
    TRIPLE_LO[t] = lo(x) | lo(y) | lo(z);
    TRIPLE_HI[t] = hi(x) | hi(y) | hi(z);
  }
}

/**
 * @internal Best score of the `count` hole cards at `cards[at..]` with the loaded board: every pair
 * of hole cards with every board triple.
 */
export function bestOmahaScore(cards: ArrayLike<Card>, at: number, count: number): HandScore {
  const pairs = PAIRS[count]!;
  let best = -1;
  for (let p = 0; p < pairs; p++) {
    const x = cards[at + PAIR_A[p]!]!;
    const y = cards[at + PAIR_B[p]!]!;
    const pairLo = lo(x) | lo(y);
    const pairHi = hi(x) | hi(y);
    for (let t = 0; t < triples; t++) {
      const l = pairLo | TRIPLE_LO[t]!;
      const h = pairHi | TRIPLE_HI[t]!;
      const s = scoreFiveMasks(l & 0x1fff, l >>> 16, h & 0x1fff, h >>> 16);
      if (s > best) best = s;
    }
  }
  return best;
}

function checkSizes(hole: number, board: number): void {
  if (hole < 4 || hole > 6) throw new HoldemError('INVALID_HAND_SIZE', `Omaha needs 4 to 6 hole cards, got ${hole}`);
  if (board < 3 || board > 5) throw new HoldemError('INVALID_HAND_SIZE', `Omaha needs 3 to 5 board cards, got ${board}`);
}

/**
 * Scores the best **Omaha** hand: exactly two of the hole cards plus exactly three of the board
 * cards, ranked as in Texas Hold'em. Takes 4 hole cards (or 5 or 6, as in five- and six-card Omaha)
 * and a board of 3, 4 or 5 cards, and tries every combination — 60 of them with 4 hole cards on a
 * full board.
 *
 * The result is the Hold'em {@link HandScore} of those five cards, so it compares with other Omaha
 * scores (and with Hold'em scores) and works with {@link categoryOf}, {@link describeScore},
 * {@link winners} and {@link settlePots}. Fast path like {@link scoreHand}: no allocation, no
 * validation beyond the card counts — pass distinct, valid cards (see {@link assertDistinctCards}).
 *
 * ```ts
 * // Four hearts on the board and one in the hand is not a flush: the hand must use two hole cards.
 * describeScore(scoreOmahaHand(parseCards('Th 9s 8d 7c'), parseCards('Ah Kh Qh Jh 2c'))) // "Straight, King-high"
 * ```
 * @throws {HoldemError} `INVALID_HAND_SIZE` (hole cards not 4–6, or board not 3–5)
 */
export function scoreOmahaHand(hole: ArrayLike<Card>, board: ArrayLike<Card>): HandScore {
  checkSizes(hole.length, board.length);
  loadOmahaBoard(board, 0, board.length);
  return bestOmahaScore(hole, 0, hole.length);
}

/**
 * Compares two Omaha hands on the same board (see {@link scoreOmahaHand}).
 * Returns `1` if `a` wins, `-1` if `b` wins, `0` for a split.
 *
 * ```ts
 * // Quads on the board do not play: aces make nines full of aces, deuces only nines full of deuces.
 * compareOmahaHands(parseCards('As Ad Kc Qd'), parseCards('2c 2h 3s 4s'), parseCards('9c 9d 9h 9s 2d')) // 1
 * ```
 * @throws {HoldemError} `INVALID_HAND_SIZE`
 */
export function compareOmahaHands(a: ArrayLike<Card>, b: ArrayLike<Card>, board: ArrayLike<Card>): -1 | 0 | 1 {
  const d = scoreOmahaHand(a, board) - scoreOmahaHand(b, board);
  return d > 0 ? 1 : d < 0 ? -1 : 0;
}

/** An evaluated Omaha hand: a {@link HandResult} that also says which cards came from where. */
export interface OmahaHandResult extends HandResult {
  /** The two hole cards the hand uses, in the order they appear in `cards`. */
  readonly holeCards: Card[];
  /** The three board cards the hand uses, in the order they appear in `cards`. */
  readonly boardCards: Card[];
}

/**
 * Evaluates an Omaha hand — 4 to 6 distinct hole cards and a board of 3 to 5 — and explains the
 * result: the best five cards are exactly two hole cards and three board cards (see
 * {@link scoreOmahaHand}). When several combinations tie, the first one found is shown.
 *
 * ```ts
 * const r = evaluateOmahaHand(parseCards('Th 9s 8d 7c'), parseCards('Ah Kh Qh Jh 2c'));
 * r.description              // "Straight, King-high"
 * formatCards(r.cards)       // "Kh Qh Jh Th 9s"
 * formatCards(r.holeCards)   // "Th 9s"
 * ```
 * @throws {HoldemError} `INVALID_HAND_SIZE` | `INVALID_CARD` | `DUPLICATE_CARD`
 */
export function evaluateOmahaHand(hole: readonly Card[], board: readonly Card[]): OmahaHandResult {
  assertDistinctCards(hole, board);
  const score = scoreOmahaHand(hole, board);
  const pairs = PAIRS[hole.length]!;
  const boardTriples = TRIPLES[board.length]!;
  let used: Card[] | undefined;
  for (let p = 0; p < pairs && !used; p++) {
    for (let t = 0; t < boardTriples && !used; t++) {
      const five = [
        hole[PAIR_A[p]!]!, hole[PAIR_B[p]!]!,
        board[TRIPLE_A[t]!]!, board[TRIPLE_B[t]!]!, board[TRIPLE_C[t]!]!,
      ];
      if (scoreHand(five) === score) used = five;
    }
  }
  const result = explain(used!, score);
  const fromHole = (card: Card) => card === used![0] || card === used![1];
  return {
    ...result,
    holeCards: result.cards.filter(fromHole),
    boardCards: result.cards.filter((card) => !fromHole(card)),
  };
}
