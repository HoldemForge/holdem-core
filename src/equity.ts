import { assertDistinctCards, assertShortDeckCards, type Card } from './card.js';
import { readGame, type Game } from './deck.js';
import { HoldemError } from './errors.js';
import { scoreHand, scoreShortDeckHand } from './evaluate.js';
import { bestOmahaScore, loadOmahaBoard } from './omaha.js';
import { secureRandom, type RandomSource } from './random.js';
import { parseRange, type Combo } from './range.js';

export interface EquityOptions {
  /**
   * `'holdem'` (default), `'short-deck'` — 36 cards (sixes through aces), scored with
   * {@link scoreShortDeckHand}; every card passed in must then be a six or higher — or `'omaha'`:
   * hands of 4, 5 or 6 hole cards (the same number for everyone), scored with {@link scoreOmahaHand}.
   * {@link calculateRangeEquity} does not support Omaha.
   */
  game?: Game;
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

export interface RangeEquityResult extends EquityResult {
  /** Combos each range still holds once those clashing with the board or dead cards are removed. */
  combos: number[];
}

function binomial(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

interface Settings {
  game: Game;
  board: readonly Card[];
  dead: readonly Card[];
  exactLimit: number;
  iterations: number;
  random: RandomSource;
}

function readOptions(players: number, options: EquityOptions): Settings {
  const settings = {
    game: readGame(options.game),
    board: options.board ?? [],
    dead: options.dead ?? [],
    exactLimit: options.exactLimit ?? 2_000_000,
    iterations: options.iterations ?? 200_000,
    random: options.random ?? secureRandom,
  };
  if (players < 2 || players > 10) {
    throw new HoldemError('INVALID_ARGUMENT', `Expected 2 to 10 hands, got ${players}`);
  }
  if (settings.board.length > 5) {
    throw new HoldemError('INVALID_ARGUMENT', `Board can have at most 5 cards, got ${settings.board.length}`);
  }
  if (!Number.isInteger(settings.iterations) || settings.iterations < 1) {
    throw new HoldemError('INVALID_ARGUMENT', `iterations must be a positive integer, got ${settings.iterations}`);
  }
  return settings;
}

/**
 * Card slots per player — the hole cards (2 in Hold'em and the short deck, 4–6 in Omaha), then the
 * five board cards — and the running tally of showdowns.
 */
class Showdown {
  readonly slots: Card[][];
  private readonly first: number;
  private readonly shortDeck: boolean;
  private readonly omaha: boolean;
  private readonly wins: Float64Array;
  private readonly ties: Float64Array;
  private readonly shares: Float64Array;
  private readonly scores: Int32Array;
  /** Positions in the stub of the cards currently on the board (reused by every enumeration). */
  private readonly idx = new Int32Array(5);

  constructor(
    private readonly players: number,
    board: readonly Card[],
    game: Game,
    private readonly hole = 2,
  ) {
    this.shortDeck = game === 'short-deck';
    this.omaha = game === 'omaha';
    this.slots = Array.from({ length: players }, () => {
      const cards = new Array<Card>(hole + 5);
      board.forEach((c, i) => (cards[hole + i] = c));
      return cards;
    });
    this.first = hole + board.length;
    this.wins = new Float64Array(players);
    this.ties = new Float64Array(players);
    this.shares = new Float64Array(players);
    this.scores = new Int32Array(players);
  }

  /** Puts `card` in the `slot`-th missing board position for every player. */
  place(slot: number, card: Card): void {
    const at = this.first + slot;
    for (let p = 0; p < this.players; p++) this.slots[p]![at] = card;
  }

  /** Scores the current cards of every player and credits the winners. */
  settle(): void {
    const { players, slots, scores, wins, ties, shares, shortDeck, omaha, hole } = this;
    let best = -1;
    let count = 0;
    if (omaha) loadOmahaBoard(slots[0]!, hole, 5); // the board is the same for everyone
    for (let p = 0; p < players; p++) {
      const s = omaha ? bestOmahaScore(slots[p]!, 0, hole) : shortDeck ? scoreShortDeckHand(slots[p]!) : scoreHand(slots[p]!);
      scores[p] = s;
      if (s > best) {
        best = s;
        count = 1;
      } else if (s === best) {
        count++;
      }
    }
    if (count === 1) {
      let p = 0;
      while (scores[p] !== best) p++;
      wins[p]!++;
      shares[p]!++;
      return;
    }
    for (let p = 0; p < players; p++) {
      if (scores[p] !== best) continue;
      ties[p]!++;
      shares[p]! += 1 / count;
    }
  }

  /** Every way to complete the board from `stub`, settled in turn; returns how many there were. */
  enumerate(stub: readonly Card[], missing: number): number {
    const { players, slots, first, idx } = this;
    for (let i = 0; i < missing; i++) idx[i] = i;
    let runouts = 0;
    for (;;) {
      for (let k = 0; k < missing; k++) {
        const card = stub[idx[k]!]!;
        for (let p = 0; p < players; p++) slots[p]![first + k] = card;
      }
      this.settle();
      runouts++;
      let k = missing - 1;
      while (k >= 0 && idx[k] === stub.length - missing + k) k--;
      if (k < 0) return runouts;
      idx[k]!++;
      for (let j = k + 1; j < missing; j++) idx[j] = idx[j - 1]! + 1;
    }
  }

  /** Completes the board with a random draw from the first cards of `deck` (shuffled in place) and settles it. */
  sample(deck: Card[], length: number, missing: number, random: RandomSource): void {
    for (let k = 0; k < missing; k++) {
      const j = k + random.int(length - k);
      const tmp = deck[k]!;
      deck[k] = deck[j]!;
      deck[j] = tmp;
      this.place(k, deck[k]!);
    }
    this.settle();
  }

  result(runouts: number): PlayerEquity[] {
    return Array.from({ length: this.players }, (_, p) => ({
      equity: this.shares[p]! / runouts,
      win: this.wins[p]! / runouts,
      tie: this.ties[p]! / runouts,
    }));
  }
}

/** First card of the deck: `0` for Hold'em, `16` (the six of clubs) for the short deck. */
const firstCard = (shortDeck: boolean): Card => (shortDeck ? 16 : 0);

/**
 * Win / tie / equity of Texas Hold'em hands (2 hole cards each) against each other —
 * or of short-deck hands with `{ game: 'short-deck' }`, or of Omaha hands (4, 5 or 6 hole cards
 * each, the same number for every player) with `{ game: 'omaha' }`.
 *
 * ```ts
 * calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')]).players[0].equity // ≈ 0.82, exact
 * calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')], { game: 'short-deck' }); // 201,376 runouts, exact
 * calculateEquity([parseCards('As Ah Kd Qd'), parseCards('Jc Tc 9h 8h')], { game: 'omaha', board: parseCards('Ks 9c 2d') }); // 820 runouts, exact
 * ```
 * @throws {HoldemError} `INVALID_ARGUMENT` | `INVALID_CARD` | `DUPLICATE_CARD` | `CARD_NOT_IN_DECK` | `NOT_ENOUGH_CARDS`
 */
export function calculateEquity(hands: ReadonlyArray<readonly Card[]>, options: EquityOptions = {}): EquityResult {
  const { game, board, dead, exactLimit, iterations, random } = readOptions(hands.length, options);
  const shortDeck = game === 'short-deck';
  const hole = game === 'omaha' ? omahaHoleCards(hands) : 2;
  hands.forEach((hand, i) => {
    if (hand.length !== hole) throw new HoldemError('INVALID_ARGUMENT', `Hand ${i} must have exactly ${hole} cards, got ${hand.length}`);
  });
  (shortDeck ? assertShortDeckCards : assertDistinctCards)(...hands, board, dead);

  const used = new Set<Card>([...hands.flat(), ...board, ...dead]);
  const stub: Card[] = [];
  for (let c = firstCard(shortDeck); c < 52; c++) if (!used.has(c)) stub.push(c);
  const missing = 5 - board.length;
  if (stub.length < missing) throw new HoldemError('NOT_ENOUGH_CARDS', 'Not enough cards left to complete the board');

  const table = new Showdown(hands.length, board, game, hole);
  hands.forEach((hand, p) => {
    for (let k = 0; k < hole; k++) table.slots[p]![k] = hand[k]!;
  });

  const exact = binomial(stub.length, missing) <= exactLimit;
  let runouts: number;
  if (exact) {
    runouts = table.enumerate(stub, missing);
  } else {
    const deck = stub.slice();
    for (let t = 0; t < iterations; t++) table.sample(deck, deck.length, missing, random);
    runouts = iterations;
  }
  return { players: table.result(runouts), runouts, exact };
}

/** Hole cards per Omaha hand: those of the first hand, which must be 4, 5 or 6. */
function omahaHoleCards(hands: ReadonlyArray<readonly Card[]>): number {
  const n = hands[0]!.length;
  if (n < 4 || n > 6) throw new HoldemError('INVALID_ARGUMENT', `Omaha hands have 4 to 6 hole cards; hand 0 has ${n}`);
  return n;
}

/** Consecutive clashing deals tolerated before giving up on sampling. */
const MAX_REJECTIONS = 100_000;

function toCombos(range: string | ReadonlyArray<readonly Card[]>, index: number, shortDeck: boolean): Combo[] {
  if (typeof range === 'string') return parseRange(range, { game: shortDeck ? 'short-deck' : 'holdem' });
  const seen = new Set<number>();
  const combos: Combo[] = [];
  for (const hand of range) {
    if (hand.length !== 2) {
      throw new HoldemError('INVALID_HAND_SIZE', `Range ${index} has a hand with ${hand.length} cards; each needs exactly 2`);
    }
    (shortDeck ? assertShortDeckCards : assertDistinctCards)(hand);
    const combo: Combo = hand[0]! > hand[1]! ? [hand[0]!, hand[1]!] : [hand[1]!, hand[0]!];
    const key = combo[0] * 52 + combo[1];
    if (seen.has(key)) continue;
    seen.add(key);
    combos.push(combo);
  }
  return combos;
}

/**
 * Win / tie / equity of hand ranges against each other.
 *
 * Each range is range notation (see {@link parseRange}) such as `'QQ+, AKs'`, an exact hand such as
 * `'AsKs'`, or an array of two-card hands. Every way of dealing one hand to each player without a
 * shared card is equally likely — the usual card-removal convention of equity calculators.
 * With `{ game: 'short-deck' }` ranges are read in the 36-card deck (`random` is 630 hands) and a
 * 2–5 anywhere is an error. Omaha is not supported — range notation describes two-card hands — so
 * `{ game: 'omaha' }` throws `INVALID_ARGUMENT`; use {@link calculateEquity} with exact Omaha hands.
 *
 * ```ts
 * calculateRangeEquity(['AA', 'random']).players[0].equity // ≈ 0.852
 * calculateRangeEquity(['QQ+, AKs', 'JJ-99, AQs'], { board: parseCards('Kh 7d 2c') });
 * calculateRangeEquity(['AA', 'KK, AKs'], { game: 'short-deck' }); // exact
 * ```
 *
 * `exactLimit` counts deals × runouts: small ranges, and most ranges once the turn or river is
 * known, are enumerated exactly; larger ones are estimated with `iterations` random deals.
 * Random deals that share a card are redrawn, so sampling slows down when many players hold
 * overlapping ranges (ten random hands take a few seconds at the default 200,000 iterations).
 * @throws {HoldemError} `INVALID_ARGUMENT` | `INVALID_RANGE` | `INVALID_HAND_SIZE` | `INVALID_CARD` | `DUPLICATE_CARD` | `CARD_NOT_IN_DECK` | `NOT_ENOUGH_CARDS`
 */
export function calculateRangeEquity(
  ranges: ReadonlyArray<string | ReadonlyArray<readonly Card[]>>,
  options: EquityOptions = {},
): RangeEquityResult {
  const { game, board, dead, exactLimit, iterations, random } = readOptions(ranges.length, options);
  if (game === 'omaha') {
    throw new HoldemError(
      'INVALID_ARGUMENT',
      'calculateRangeEquity does not support Omaha (range notation describes two-card hands); use calculateEquity with exact hands',
    );
  }
  const shortDeck = game === 'short-deck';
  (shortDeck ? assertShortDeckCards : assertDistinctCards)(board, dead);

  const blocked = new Uint8Array(52);
  for (const c of board) blocked[c] = 1;
  for (const c of dead) blocked[c] = 1;
  const lists = ranges.map((range, i) => {
    const live = toCombos(range, i, shortDeck).filter(([a, b]) => !blocked[a] && !blocked[b]);
    if (live.length === 0) {
      throw new HoldemError('INVALID_RANGE', `Range ${i} has no hands left once the board and dead cards are removed`);
    }
    return live;
  });

  const players = lists.length;
  const base: Card[] = [];
  for (let c = firstCard(shortDeck); c < 52; c++) if (!blocked[c]) base.push(c);
  const missing = 5 - board.length;
  const left = base.length - 2 * players;
  if (left < missing) throw new HoldemError('NOT_ENOUGH_CARDS', 'Not enough cards left to complete the board');
  const perDeal = binomial(left, missing);

  const taken = new Uint8Array(52);
  const pick = new Int32Array(players);
  /** Visits every deal of one combo per player without a shared card; `visit` returns `false` to stop. */
  const walk = (p: number, visit: () => boolean): boolean => {
    if (p === players) return visit();
    const list = lists[p]!;
    for (let i = 0; i < list.length; i++) {
      const [a, b] = list[i]!;
      if (taken[a] || taken[b]) continue;
      taken[a] = 1;
      taken[b] = 1;
      pick[p] = i;
      const more = walk(p + 1, visit);
      taken[a] = 0;
      taken[b] = 0;
      if (!more) return false;
    }
    return true;
  };

  // Count deals until they could no longer be enumerated within exactLimit (with cap 0 this just finds one).
  const cap = perDeal <= exactLimit ? Math.floor(exactLimit / perDeal) : 0;
  let deals = 0;
  walk(0, () => ++deals <= cap);
  if (deals === 0) {
    throw new HoldemError('INVALID_RANGE', 'These ranges can never be dealt together: every combination shares a card');
  }
  const exact = deals <= cap;

  const table = new Showdown(players, board, game);
  const seat = (): void => {
    for (let p = 0; p < players; p++) {
      const [a, b] = lists[p]![pick[p]!]!;
      table.slots[p]![0] = a;
      table.slots[p]![1] = b;
    }
  };
  const stub = new Array<Card>(left);
  const fillStub = (): void => {
    let n = 0;
    for (const c of base) if (!taken[c]) stub[n++] = c;
  };

  let runouts = 0;
  if (exact) {
    walk(0, () => {
      seat();
      fillStub();
      runouts += table.enumerate(stub, missing);
      return true;
    });
  } else {
    const release = (count: number): void => {
      for (let q = 0; q < count; q++) {
        const [a, b] = lists[q]![pick[q]!]!;
        taken[a] = 0;
        taken[b] = 0;
      }
    };
    for (let t = 0; t < iterations; t++) {
      // Rejection sampling: redraw every hand until none share a card, so each valid deal is equally likely.
      for (let failures = 0; ; ) {
        let p = 0;
        for (; p < players; p++) {
          const list = lists[p]!;
          const i = list.length === 1 ? 0 : random.int(list.length);
          const [a, b] = list[i]!;
          if (taken[a] || taken[b]) break;
          taken[a] = 1;
          taken[b] = 1;
          pick[p] = i;
        }
        if (p === players) break;
        release(p);
        if (++failures >= MAX_REJECTIONS) {
          throw new HoldemError('INVALID_RANGE', 'These ranges overlap too much to sample: almost every deal shares a card');
        }
      }
      seat();
      fillStub();
      table.sample(stub, left, missing, random);
      release(players);
    }
    runouts = iterations;
  }

  return { players: table.result(runouts), runouts, exact, combos: lists.map((l) => l.length) };
}
