/**
 * Verifies the Short Deck (6+ Hold'em) evaluator. Run: `npm run verify:short-deck -- [N=1000000] [seed=short-deck]`.
 *
 * 1. All C(36,5) = 376,992 five-card hands: category counts equal the combinatorial totals below and
 *    there are exactly 1,404 distinct scores.
 * 2. All C(36,7) = 8,347,680 seven-card hands against an independent naive reference
 *    (test/short-deck-reference.ts: the best of the 21 five-card subsets, classified from sorted ranks
 *    and compared one by one). Every hand must get the same category, and the scores must order hands
 *    exactly like the reference: equal reference keys ⇒ equal scores, higher key ⇒ higher score.
 *    That is the same as comparing every pair of the 8,347,680 hands — who wins or splits — with 0 mismatches.
 * 3. N random heads-up showdowns (two hole cards each, shared five-card board) compared directly
 *    with the uncached reference.
 */
import { ShortDeck, createSeededRandom, formatCards, scoreShortDeckHand } from '../src/index.js';
import { STRENGTH_TO_CATEGORY, bestKey, classifyFive, compareKeys, packKey } from '../test/short-deck-reference.js';

/*
 * Five-card category counts in the 36-card deck (9 ranks, 6 through ace, × 4 suits):
 *
 *   Straight flush   6 straights (A-6-7-8-9, 6-T, 7-J, 8-Q, 9-K, T-A) × 4 suits         =      24  (4 royal)
 *   Four of a kind   9 ranks × 8 kickers × 4 suits for the kicker                     =     288
 *   Flush            (C(9,5) = 126 rank sets − 6 straights) × 4 suits                 =     480
 *   Full house       9 × C(4,3) × 8 × C(4,2) = 9 · 4 · 8 · 6                          =   1,728
 *   Straight         6 rank sets × (4^5 − 4 single-suit) = 6 · 1,020                 =   6,120
 *   Three of a kind  9 × C(4,3) × C(8,2) kicker ranks × 4^2 = 9 · 4 · 28 · 16         =  16,128
 *   Two pair         C(9,2) pair ranks × C(4,2)^2 × 7 kicker ranks × 4 = 36 · 36 · 28 =  36,288
 *   Pair             9 × C(4,2) × C(8,3) kicker ranks × 4^3 = 9 · 6 · 56 · 64          = 193,536
 *   High card        (126 − 6 straights) rank sets × (4^5 − 4 flushes) = 120 · 1,020  = 122,400
 *   Total                                                                              = 376,992 = C(36,5)
 *
 * Distinct scores: 6 + 72 + 120 + 72 + 6 + 252 + 252 + 504 + 120 = 1,404
 * (straight flushes, quads 9·8, flushes 126−6, full houses 9·8, straights, trips 9·C(8,2),
 *  two pair C(9,2)·7, pairs 9·C(8,3), high cards 126−6).
 */
// Indexed by HandCategory: high card, pair, two pair, trips, straight, flush, full house, quads, straight flush.
const EXPECTED_FIVE = [122_400, 193_536, 36_288, 16_128, 6_120, 480, 1_728, 288, 24];
const NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
// Strongest first in the short deck: flush above full house.
const DISPLAY_ORDER = [8, 7, 5, 6, 4, 3, 2, 1, 0];

const n = Number(process.argv[2] ?? 1_000_000);
const seed = process.argv[3] ?? 'short-deck';
const fmt = (x: number) => x.toLocaleString('en-US');
let ok = true;

// C[n][k] for the combinatorial number system (index of a sorted five-card subset of positions 0..35).
const C = Array.from({ length: 37 }, () => new Array<number>(6).fill(0));
for (let i = 0; i <= 36; i++) {
  C[i]![0] = 1;
  for (let k = 1; k <= Math.min(i, 5); k++) C[i]![k] = C[i - 1]![k - 1]! + C[i - 1]![k]!;
}
const fiveIndex = (a: number, b: number, c: number, d: number, e: number) =>
  C[a]![1]! + C[b]![2]! + C[c]![3]! + C[d]![4]! + C[e]![5]!;

// ---------------------------------------------------------------------------------------------
// 1. Five-card hands. Also caches the reference key of every five-card hand for part 2.

let started = performance.now();
const reference = new Float64Array(C[36]![5]!);
const fiveCounts = new Array<number>(9).fill(0);
const fiveDistinct = new Set<number>();
const fiveOrder = new Map<number, number>(); // reference key → score
let fiveCategoryMismatches = 0;
let fiveOrderMismatches = 0;
let fiveTotal = 0;
const hand5 = [0, 0, 0, 0, 0];
for (let a = 0; a < 36; a++)
  for (let b = a + 1; b < 36; b++)
    for (let c = b + 1; c < 36; c++)
      for (let d = c + 1; d < 36; d++)
        for (let e = d + 1; e < 36; e++) {
          hand5[0] = 16 + a; hand5[1] = 16 + b; hand5[2] = 16 + c; hand5[3] = 16 + d; hand5[4] = 16 + e;
          const key = classifyFive(hand5);
          const packed = packKey(key);
          reference[fiveIndex(a, b, c, d, e)] = packed;
          const score = scoreShortDeckHand(hand5);
          fiveCounts[(score >> 20) & 15]!++;
          fiveDistinct.add(score);
          if (STRENGTH_TO_CATEGORY[key[0]!] !== ((score >> 20) & 15)) fiveCategoryMismatches++;
          const seen = fiveOrder.get(packed);
          if (seen === undefined) fiveOrder.set(packed, score);
          else if (seen !== score) fiveOrderMismatches++;
          fiveTotal++;
        }
fiveOrderMismatches += orderMismatches(fiveOrder);

console.log(`Five-card hands: ${fmt(fiveTotal)} in ${((performance.now() - started) / 1000).toFixed(1)} s`);
ok &&= fiveTotal === 376_992;
for (const cat of DISPLAY_ORDER) {
  const match = fiveCounts[cat] === EXPECTED_FIVE[cat];
  ok &&= match;
  console.log(`  ${NAMES[cat]!.padEnd(16)} ${fmt(fiveCounts[cat]!).padStart(10)}  ${match ? 'ok' : `expected ${fmt(EXPECTED_FIVE[cat]!)}`}`);
}
ok &&= fiveDistinct.size === 1404 && fiveCategoryMismatches === 0 && fiveOrderMismatches === 0;
console.log(`  Distinct values: ${fiveDistinct.size} ${fiveDistinct.size === 1404 ? 'ok' : '(expected 1404)'}`);
console.log(`  Category mismatches vs reference: ${fiveCategoryMismatches}`);
console.log(`  Ordering mismatches vs reference: ${fiveOrderMismatches}`);

// ---------------------------------------------------------------------------------------------
// 2. Every seven-card hand: best of the 21 five-card subsets (reference) against scoreShortDeckHand.

started = performance.now();
const SUBSETS: number[][] = [];
for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) SUBSETS.push([0, 1, 2, 3, 4, 5, 6].filter((x) => x !== i && x !== j));
const sevenCounts = new Array<number>(9).fill(0);
const sevenOrder = new Map<number, number>();
let sevenCategoryMismatches = 0;
let sevenOrderMismatches = 0;
let sevenTotal = 0;
const pos = [0, 0, 0, 0, 0, 0, 0];
const hand7 = [0, 0, 0, 0, 0, 0, 0];
for (pos[0] = 0; pos[0] < 36; pos[0]++)
  for (pos[1] = pos[0] + 1; pos[1] < 36; pos[1]++)
    for (pos[2] = pos[1] + 1; pos[2] < 36; pos[2]++)
      for (pos[3] = pos[2] + 1; pos[3] < 36; pos[3]++)
        for (pos[4] = pos[3] + 1; pos[4] < 36; pos[4]++)
          for (pos[5] = pos[4] + 1; pos[5] < 36; pos[5]++)
            for (pos[6] = pos[5] + 1; pos[6] < 36; pos[6]++) {
              let best = -1;
              for (const s of SUBSETS) {
                const key = reference[fiveIndex(pos[s[0]!]!, pos[s[1]!]!, pos[s[2]!]!, pos[s[3]!]!, pos[s[4]!]!)]!;
                if (key > best) best = key;
              }
              for (let k = 0; k < 7; k++) hand7[k] = 16 + pos[k]!;
              const score = scoreShortDeckHand(hand7);
              const category = (score >> 20) & 15;
              sevenCounts[category]!++;
              if (STRENGTH_TO_CATEGORY[Math.floor(best / 16 ** 5)] !== category) sevenCategoryMismatches++;
              const seen = sevenOrder.get(best);
              if (seen === undefined) sevenOrder.set(best, score);
              else if (seen !== score) sevenOrderMismatches++;
              sevenTotal++;
            }
sevenOrderMismatches += orderMismatches(sevenOrder);

console.log(`Seven-card hands: ${fmt(sevenTotal)} in ${((performance.now() - started) / 1000).toFixed(1)} s`);
ok &&= sevenTotal === 8_347_680 && sevenTotal === sevenCounts.reduce((s, x) => s + x, 0);
for (const cat of DISPLAY_ORDER) console.log(`  ${NAMES[cat]!.padEnd(16)} ${fmt(sevenCounts[cat]!).padStart(10)}`);
console.log(`  Distinct values: ${sevenOrder.size}`);
console.log(`  Category mismatches vs reference: ${sevenCategoryMismatches}`);
console.log(`  Ordering mismatches vs reference: ${sevenOrderMismatches}`);
ok &&= sevenCategoryMismatches === 0 && sevenOrderMismatches === 0;

// ---------------------------------------------------------------------------------------------
// 3. Random heads-up showdowns, judged directly by the uncached reference.

started = performance.now();
const random = createSeededRandom(seed);
let showdownMismatches = 0;
for (let i = 0; i < n; i++) {
  const cards = new ShortDeck(random).deal(9);
  const board = cards.slice(4);
  const a = [cards[0]!, cards[1]!, ...board];
  const b = [cards[2]!, cards[3]!, ...board];
  const ours = Math.sign(scoreShortDeckHand(a) - scoreShortDeckHand(b));
  const theirs = Math.sign(compareKeys(bestKey(a), bestKey(b)));
  if (ours !== theirs) {
    showdownMismatches++;
    if (showdownMismatches <= 5) console.log('showdown mismatch:', formatCards(a), 'vs', formatCards(b));
  }
}
console.log(`Random showdowns (seed "${seed}"): ${fmt(n)} in ${((performance.now() - started) / 1000).toFixed(1)} s`);
console.log(`  Showdown mismatches vs reference: ${showdownMismatches}`);
ok &&= showdownMismatches === 0;

console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);

/** Scores sorted by reference key must strictly increase; returns how many neighbours do not. */
function orderMismatches(order: Map<number, number>): number {
  const entries = [...order].sort((x, y) => x[0] - y[0]);
  let bad = 0;
  for (let i = 1; i < entries.length; i++) if (entries[i]![1] <= entries[i - 1]![1]) bad++;
  return bad;
}
