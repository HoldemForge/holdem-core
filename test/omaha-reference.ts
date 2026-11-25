/**
 * A deliberately naive Omaha evaluator, written independently of `src/` to check the fast one: no
 * lookup tables, no bit masks, no score layout. A five-card hand is classified from its sorted ranks;
 * an Omaha hand tries every pair of hole cards with every triple of board cards — C(4,2) × C(5,3) = 60
 * five-card hands with four hole cards on a full board — and keeps the best, comparing them one by one.
 *
 * Rules: 52 cards, Texas Hold'em rankings (A-2-3-4-5 is the lowest straight, a full house beats a
 * flush), and a hand is always exactly two hole cards plus exactly three board cards.
 *
 * Cards use the library's encoding (`rank * 4 + suit`, rank 0 = deuce … 12 = ace) and nothing else from it.
 */

/** `[strength, tie-breaking ranks…]`, compared element by element. */
export type Key = number[];

/** Strengths in Hold'em order, equal to the library's `HandCategory` values. */
export const STRENGTH_NAMES = [
  'High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush',
] as const;

/** Classifies exactly five cards. */
export function classifyFive(cards: readonly number[]): Key {
  if (cards.length !== 5) throw new Error(`classifyFive needs 5 cards, got ${cards.length}`);
  if (new Set(cards).size !== 5 || cards.some((c) => !Number.isInteger(c) || c < 0 || c > 51)) {
    throw new Error(`Not five distinct cards: ${cards.join(',')}`);
  }
  const ranks = cards.map((c) => Math.floor(c / 4)).sort((a, b) => b - a);
  const suits = cards.map((c) => c % 4);
  const flush = suits.every((s) => s === suits[0]);

  // Ranks grouped by how often they appear: bigger groups first, higher ranks first within a size.
  const groups: Array<[rank: number, count: number]> = [];
  for (const r of ranks) {
    const group = groups.find((g) => g[0] === r);
    if (group) group[1]++;
    else groups.push([r, 1]);
  }
  groups.sort((x, y) => y[1] - x[1] || y[0] - x[0]);
  const shape = groups.map((g) => g[1]).join('');
  const byGroup = groups.map((g) => g[0]);

  let straightHigh = -1;
  if (shape === '11111') {
    if (ranks[0]! - ranks[4]! === 4) straightHigh = ranks[0]!;
    else if (ranks.join(',') === '12,3,2,1,0') straightHigh = 3; // A-2-3-4-5: the ace plays low, five-high
  }

  if (flush && straightHigh >= 0) return [8, straightHigh];
  if (shape === '41') return [7, ...byGroup];
  if (shape === '32') return [6, ...byGroup];
  if (flush) return [5, ...ranks];
  if (straightHigh >= 0) return [4, straightHigh];
  if (shape === '311') return [3, ...byGroup];
  if (shape === '221') return [2, ...byGroup];
  if (shape === '2111') return [1, ...byGroup];
  return [0, ...ranks];
}

/** Negative if `a` is weaker, positive if stronger, `0` if equal. */
export function compareKeys(a: Key, b: Key): number {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1);
    if (d !== 0) return d;
  }
  return 0;
}

/** Every way to take exactly two hole cards and exactly three board cards. */
export function omahaFives(hole: readonly number[], board: readonly number[]): number[][] {
  if (hole.length < 4 || hole.length > 6) throw new Error(`Omaha needs 4 to 6 hole cards, got ${hole.length}`);
  if (board.length < 3 || board.length > 5) throw new Error(`Omaha needs 3 to 5 board cards, got ${board.length}`);
  const fives: number[][] = [];
  for (let i = 0; i < hole.length; i++)
    for (let j = i + 1; j < hole.length; j++)
      for (let a = 0; a < board.length; a++)
        for (let b = a + 1; b < board.length; b++)
          for (let c = b + 1; c < board.length; c++) fives.push([hole[i]!, hole[j]!, board[a]!, board[b]!, board[c]!]);
  return fives;
}

/** Best key of an Omaha hand: the strongest of its two-plus-three five-card hands. */
export function bestOmahaKey(hole: readonly number[], board: readonly number[]): Key {
  let best: Key | undefined;
  for (const five of omahaFives(hole, board)) {
    const key = classifyFive(five);
    if (best === undefined || compareKeys(key, best) > 0) best = key;
  }
  return best!;
}

/** `1` if Omaha hand `a` wins on `board`, `-1` if `b` wins, `0` for a split. */
export function compareOmahaNaive(a: readonly number[], b: readonly number[], board: readonly number[]): -1 | 0 | 1 {
  const d = compareKeys(bestOmahaKey(a, board), bestOmahaKey(b, board));
  return d > 0 ? 1 : d < 0 ? -1 : 0;
}

/**
 * Packs a key into one number with a hexadecimal digit per element (padded to six digits).
 * Keys of one strength have the same length, so comparing packed numbers is exactly comparing keys.
 */
export function packKey(key: Key): number {
  let packed = 0;
  for (let i = 0; i < 6; i++) packed = packed * 16 + (key[i] ?? 0);
  return packed;
}

/**
 * Brute-force Omaha equity: every runout of the board, each hand judged with {@link bestOmahaKey}.
 * Returns raw win / tie counts (a tie is any runout where this hand shares the best key) and shares.
 */
export function naiveOmahaEquity(hands: number[][], board: number[] = [], dead: number[] = []) {
  const used = new Set([...hands.flat(), ...board, ...dead]);
  const stub: number[] = [];
  for (let c = 0; c < 52; c++) if (!used.has(c)) stub.push(c);
  const missing = 5 - board.length;
  const wins = hands.map(() => 0);
  const ties = hands.map(() => 0);
  const shares = hands.map(() => 0);
  let runouts = 0;
  const picked: number[] = [];
  const walk = (start: number): void => {
    if (picked.length === missing) {
      const full = [...board, ...picked];
      const keys = hands.map((h) => bestOmahaKey(h, full));
      let best = keys[0]!;
      for (const k of keys) if (compareKeys(k, best) > 0) best = k;
      const top = keys.flatMap((k, i) => (compareKeys(k, best) === 0 ? [i] : []));
      for (const i of top) {
        if (top.length === 1) wins[i]!++;
        else ties[i]!++;
        shares[i]! += 1 / top.length;
      }
      runouts++;
      return;
    }
    for (let i = start; i < stub.length; i++) {
      picked.push(stub[i]!);
      walk(i + 1);
      picked.pop();
    }
  };
  walk(0);
  return { wins, ties, shares, runouts };
}
