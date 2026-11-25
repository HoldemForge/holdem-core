/**
 * A deliberately naive Short Deck (6+ Hold'em) evaluator, written independently of `src/` to check
 * the fast one: no lookup tables, no bit masks, no score layout. A five-card hand is classified from
 * its sorted ranks; a hand of 6 or 7 cards tries every five-card subset (21 of them for seven cards)
 * and keeps the best, comparing them one by one.
 *
 * Rules: 36 cards, sixes through aces. Straight flush > four of a kind > flush > full house >
 * straight > three of a kind > two pair > pair > high card. A-6-7-8-9 is the lowest straight
 * (nine-high); there is no A-2-3-4-5. Within a category hands compare as in Texas Hold'em.
 *
 * Cards use the library's encoding (`rank * 4 + suit`, rank 4 = six … 12 = ace) and nothing else from it.
 */

/** `[strength, tie-breaking ranks…]`, compared element by element. */
export type Key = number[];

/** Strengths in short-deck order: 0 = high card … 8 = straight flush (note flush 6 > full house 5). */
export const STRENGTH_NAMES = [
  'High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Full house', 'Flush', 'Four of a kind', 'Straight flush',
] as const;

/** The library's `HandCategory` value for each reference strength (only flush and full house differ). */
export const STRENGTH_TO_CATEGORY = [0, 1, 2, 3, 4, 6, 5, 7, 8] as const;

/** Classifies exactly five short-deck cards. */
export function classifyFive(cards: readonly number[]): Key {
  if (cards.length !== 5) throw new Error(`classifyFive needs 5 cards, got ${cards.length}`);
  const ranks = cards.map((c) => Math.floor(c / 4));
  const suits = cards.map((c) => c % 4);
  if (ranks.some((r) => r < 4 || r > 12)) throw new Error(`Not a short-deck hand: ${cards.join(',')}`);
  ranks.sort((a, b) => b - a);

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
    else if (ranks.join(',') === '12,7,6,5,4') straightHigh = 7; // A-9-8-7-6: the ace plays low, nine-high
  }

  if (flush && straightHigh >= 0) return [8, straightHigh];
  if (shape === '41') return [7, ...byGroup];
  if (flush) return [6, ...ranks];
  if (shape === '32') return [5, ...byGroup];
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

/** Best key among every five-card subset of 5–7 cards. */
export function bestKey(cards: readonly number[]): Key {
  const n = cards.length;
  if (n < 5 || n > 7) throw new Error(`bestKey needs 5 to 7 cards, got ${n}`);
  let best: Key | undefined;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++)
          for (let e = d + 1; e < n; e++) {
            const key = classifyFive([cards[a]!, cards[b]!, cards[c]!, cards[d]!, cards[e]!]);
            if (best === undefined || compareKeys(key, best) > 0) best = key;
          }
  return best!;
}

/** `1` if hand `a` wins, `-1` if `b` wins, `0` for a split. */
export function compareNaive(a: readonly number[], b: readonly number[]): -1 | 0 | 1 {
  const d = compareKeys(bestKey(a), bestKey(b));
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
 * Brute-force short-deck equity: every runout of the board, each hand judged with {@link bestKey}.
 * Returns raw win / tie counts (a tie is any runout where this hand shares the best key).
 */
export function naiveEquity(hands: number[][], board: number[] = []) {
  const used = new Set([...hands.flat(), ...board]);
  const stub: number[] = [];
  for (let c = 16; c < 52; c++) if (!used.has(c)) stub.push(c);
  const missing = 5 - board.length;
  const wins = hands.map(() => 0);
  const ties = hands.map(() => 0);
  const shares = hands.map(() => 0);
  let runouts = 0;
  const picked: number[] = [];
  const walk = (start: number): void => {
    if (picked.length === missing) {
      const keys = hands.map((h) => bestKey([...h, ...board, ...picked]));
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
