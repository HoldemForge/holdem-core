import { HoldemError } from './errors.js';
import type { HandScore } from './evaluate.js';

/** What one player put into the pot over the whole hand. */
export interface Contribution {
  /** Player identifier (unique). */
  id: string;
  /** Total chips committed this hand, as a non-negative integer in your smallest unit. */
  amount: number;
  /** Folded players' chips stay in the pot, but they cannot win it. */
  folded?: boolean;
}

/** A main pot or side pot. */
export interface Pot {
  amount: number;
  /** Players who can win this pot (not folded and covered it fully). */
  eligible: string[];
}

export interface SettledPot extends Pot {
  winners: string[];
  /** Chips each winner takes from this pot. */
  shares: Record<string, number>;
}

export interface Settlement {
  pots: SettledPot[];
  /** Chips each player receives (0 for losers). */
  payouts: Record<string, number>;
  /** `payout − amount` per player. Always sums to exactly 0. */
  net: Record<string, number>;
}

export interface SettleOptions {
  /**
   * Showdown strength of every player who might win a contested pot — typically
   * {@link scoreHand} of their best hand. Higher wins. Not needed for players who
   * end up alone in a pot (everyone else folded, or an uncalled bet).
   */
  scores?: Readonly<Record<string, HandScore>> | ReadonlyMap<string, HandScore>;
  /**
   * Seat order starting left of the button. Odd chips from split pots go to the
   * winners who come first in this order. Defaults to the order of `contributions`.
   */
  oddChipOrder?: readonly string[];
}

function validate(contributions: readonly Contribution[]): void {
  const ids = new Set<string>();
  for (const c of contributions) {
    if (typeof c.id !== 'string' || c.id === '') throw new HoldemError('INVALID_ARGUMENT', 'Every contribution needs a non-empty id');
    if (ids.has(c.id)) throw new HoldemError('INVALID_ARGUMENT', `Duplicate player id "${c.id}"`);
    ids.add(c.id);
    if (!Number.isSafeInteger(c.amount) || c.amount < 0) {
      throw new HoldemError('INVALID_ARGUMENT', `Amount for "${c.id}" must be a non-negative integer, got ${c.amount}`);
    }
  }
  if (!contributions.some((c) => !c.folded)) {
    throw new HoldemError('INVALID_ARGUMENT', 'At least one player must not have folded');
  }
}

/**
 * Splits everyone's contributions into a main pot and side pots.
 *
 * Layers with the same eligible players are merged; chips above what any live
 * player matched (e.g. from a player who folded after over-betting) roll into
 * the highest pot a live player can still win.
 * @throws {HoldemError} `INVALID_ARGUMENT`
 */
export function buildPots(contributions: readonly Contribution[]): Pot[] {
  validate(contributions);
  const levels = [...new Set(contributions.map((c) => c.amount).filter((a) => a > 0))].sort((a, b) => a - b);
  const pots: Pot[] = [];
  let previous = 0;
  let carry = 0;
  for (const level of levels) {
    let amount = carry;
    for (const c of contributions) amount += Math.min(c.amount, level) - Math.min(c.amount, previous);
    const eligible = contributions.filter((c) => !c.folded && c.amount >= level).map((c) => c.id);
    previous = level;
    if (eligible.length === 0) {
      carry = amount;
      continue;
    }
    carry = 0;
    const last = pots[pots.length - 1];
    if (last && last.eligible.length === eligible.length && last.eligible.every((id, i) => id === eligible[i])) {
      last.amount += amount;
    } else {
      pots.push({ amount, eligible });
    }
  }
  if (carry > 0) {
    const last = pots[pots.length - 1];
    if (last) last.amount += carry;
    else pots.push({ amount: carry, eligible: contributions.filter((c) => !c.folded).map((c) => c.id) });
  }
  return pots;
}

/**
 * Settles a finished hand: builds the pots, awards each to its best eligible hand(s),
 * splits ties with odd chips by seat order, and returns payouts and net results.
 * Every chip is accounted for: `net` always sums to zero.
 *
 * ```ts
 * settlePots(
 *   [{ id: 'a', amount: 50 }, { id: 'b', amount: 100 }, { id: 'c', amount: 100 }],
 *   { scores: { a: 900, b: 500, c: 700 } },
 * ).payouts // { a: 150, b: 0, c: 100 }
 * ```
 * @throws {HoldemError} `INVALID_ARGUMENT` | `MISSING_SCORE`
 */
export function settlePots(contributions: readonly Contribution[], options: SettleOptions = {}): Settlement {
  const pots = buildPots(contributions);
  const order = options.oddChipOrder ?? contributions.map((c) => c.id);
  const position = new Map<string, number>();
  order.forEach((id, i) => position.set(id, i));
  contributions.forEach((c, i) => {
    if (!position.has(c.id)) position.set(c.id, order.length + i);
  });

  const scores = options.scores;
  const scoreOf = (id: string): number => {
    const s = scores instanceof Map ? scores.get(id) : (scores as Record<string, number> | undefined)?.[id];
    if (typeof s !== 'number' || Number.isNaN(s)) {
      throw new HoldemError('MISSING_SCORE', `No showdown score for "${id}"`);
    }
    return s;
  };

  const payouts: Record<string, number> = {};
  for (const c of contributions) payouts[c.id] = 0;

  const settled = pots.map((pot): SettledPot => {
    let potWinners = pot.eligible;
    if (pot.eligible.length > 1) {
      let best = -Infinity;
      for (const id of pot.eligible) best = Math.max(best, scoreOf(id));
      potWinners = pot.eligible.filter((id) => scoreOf(id) === best);
    }
    potWinners = potWinners.slice().sort((x, y) => position.get(x)! - position.get(y)!);
    const base = Math.floor(pot.amount / potWinners.length);
    let remainder = pot.amount - base * potWinners.length;
    const shares: Record<string, number> = {};
    for (const id of potWinners) {
      const share = base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;
      shares[id] = share;
      payouts[id]! += share;
    }
    return { amount: pot.amount, eligible: pot.eligible, winners: potWinners, shares };
  });

  const net: Record<string, number> = {};
  for (const c of contributions) net[c.id] = payouts[c.id]! - c.amount;
  return { pots: settled, payouts, net };
}
