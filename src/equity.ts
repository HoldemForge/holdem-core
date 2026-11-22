import { assertDistinctCards, type Card } from './card.js';
import { HoldemError } from './errors.js';
import { scoreHand } from './evaluate.js';
import { secureRandom, type RandomSource } from './random.js';

export interface EquityOptions {
  /** Known community cards (0–5). */
  board?: readonly Card[];
  /** Cards known to be out of the deck (mucked, burned, seen). */
  dead?: readonly Card[];
  /**
   * Enumerate every runout exactly when the number of runouts is at most this many.
   * Default `2_000_000` (covers heads-up and 3-way preflop). Set `0` to always simulate.
   */
  exactLimit?: number;
  /** Monte Carlo trials when not enumerating exactly. Default `200_000`. */
  iterations?: number;
  /** Randomness for Monte Carlo (default {@link secureRandom}; pass a seeded source for reproducible results). */
  random?: RandomSource;
}

export interface PlayerEquity {
  /** Share of the pot this hand wins on average, `0..1` (split pots count fractionally). */
  equity: number;
  /** Fraction of runouts won outright. */
  win: number;
  /** Fraction of runouts split with at least one other hand. */
  tie: number;
}

export interface EquityResult {
  players: PlayerEquity[];
  /** Runouts evaluated. */
  runouts: number;
  /** `true` when every possible runout was enumerated (no sampling error). */
  exact: boolean;
}

function binomial(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/**
 * Win / tie / equity of Texas Hold'em hands (2 hole cards each) against each other.
 *
 * ```ts
 * calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')]).players[0].equity // ≈ 0.82, exact
 * ```
 * @throws {HoldemError} `INVALID_ARGUMENT` | `INVALID_CARD` | `DUPLICATE_CARD`
 */
export function calculateEquity(hands: ReadonlyArray<readonly Card[]>, options: EquityOptions = {}): EquityResult {
  const board = options.board ?? [];
  const dead = options.dead ?? [];
  const exactLimit = options.exactLimit ?? 2_000_000;
  const iterations = options.iterations ?? 200_000;
  const random = options.random ?? secureRandom;

  if (hands.length < 2 || hands.length > 10) {
    throw new HoldemError('INVALID_ARGUMENT', `Expected 2 to 10 hands, got ${hands.length}`);
  }
  hands.forEach((hand, i) => {
    if (hand.length !== 2) throw new HoldemError('INVALID_ARGUMENT', `Hand ${i} must have exactly 2 cards, got ${hand.length}`);
  });
  if (board.length > 5) throw new HoldemError('INVALID_ARGUMENT', `Board can have at most 5 cards, got ${board.length}`);
  if (!Number.isInteger(iterations) || iterations < 1) {
    throw new HoldemError('INVALID_ARGUMENT', `iterations must be a positive integer, got ${iterations}`);
  }
  assertDistinctCards(...hands, board, dead);

  const used = new Set<Card>([...hands.flat(), ...board, ...dead]);
  const stub: Card[] = [];
  for (let c = 0; c < 52; c++) if (!used.has(c)) stub.push(c);
  const missing = 5 - board.length;
  if (stub.length < missing) throw new HoldemError('NOT_ENOUGH_CARDS', 'Not enough cards left to complete the board');

  const players = hands.length;
  const seven = hands.map((hand) => {
    const cards = new Array<Card>(7);
    cards[0] = hand[0]!;
    cards[1] = hand[1]!;
    board.forEach((c, i) => (cards[2 + i] = c));
    return cards;
  });
  const wins = new Float64Array(players);
  const ties = new Float64Array(players);
  const shares = new Float64Array(players);
  const scores = new Int32Array(players);
  const first = 2 + board.length;

  const settle = (): void => {
    let best = -1;
    let count = 0;
    for (let p = 0; p < players; p++) {
      const s = scoreHand(seven[p]!);
      scores[p] = s;
      if (s > best) {
        best = s;
        count = 1;
      } else if (s === best) {
        count++;
      }
    }
    for (let p = 0; p < players; p++) {
      if (scores[p] !== best) continue;
      if (count === 1) wins[p]!++;
      else ties[p]!++;
      shares[p]! += 1 / count;
    }
  };
  const place = (slot: number, card: Card): void => {
    for (let p = 0; p < players; p++) seven[p]![first + slot] = card;
  };

  const total = binomial(stub.length, missing);
  const exact = total <= exactLimit;
  let runouts = 0;

  if (exact) {
    const idx = Array.from({ length: missing }, (_, i) => i);
    for (;;) {
      for (let k = 0; k < missing; k++) place(k, stub[idx[k]!]!);
      settle();
      runouts++;
      let k = missing - 1;
      while (k >= 0 && idx[k] === stub.length - missing + k) k--;
      if (k < 0) break;
      idx[k]!++;
      for (let j = k + 1; j < missing; j++) idx[j] = idx[j - 1]! + 1;
    }
  } else {
    const deck = stub.slice();
    for (let t = 0; t < iterations; t++) {
      for (let k = 0; k < missing; k++) {
        const j = k + random.int(deck.length - k);
        const tmp = deck[k]!;
        deck[k] = deck[j]!;
        deck[j] = tmp;
        place(k, deck[k]!);
      }
      settle();
    }
    runouts = iterations;
  }

  return {
    players: Array.from({ length: players }, (_, p) => ({
      equity: shares[p]! / runouts,
      win: wins[p]! / runouts,
      tie: ties[p]! / runouts,
    })),
    runouts,
    exact,
  };
}
