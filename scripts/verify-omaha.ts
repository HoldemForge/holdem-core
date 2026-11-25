/**
 * Verifies the Omaha evaluator. Run: `npm run verify:omaha -- [N=1000000] [seed=omaha]`.
 *
 * 1. The naive reference itself (test/omaha-reference.ts): all C(52,5) = 2,598,960 five-card hands,
 *    classified from sorted ranks, give the published category totals and 7,462 distinct keys, and
 *    order hands exactly like `scoreHand`. Each hand's key is kept for part 3.
 * 2. Hand-written traps: a hand is exactly two hole cards plus exactly three board cards, so a
 *    four-flush on the board needs two suited hole cards, quads or a full house on the board do not
 *    play, four suited hole cards still use only two, and a straight takes exactly two hole cards.
 *    The fast and the naive evaluator must both give the expected hand.
 * 3. N random heads-up showdowns with four hole cards on a full board, plus N/10 for each other shape
 *    (4, 5 or 6 hole cards on the flop, turn and river). The naive side enumerates every two-plus-three
 *    combination — C(4,2) × C(5,3) = 60 with four hole cards on the river — and compares their keys one
 *    by one, without the fast evaluator's tables. Who wins or splits must agree, every hand's category
 *    must agree, and over all sampled hands the scores must order hands exactly like the reference keys
 *    (equal keys ⇒ equal scores, higher key ⇒ higher score).
 */
import { Deck, createSeededRandom, evaluateOmahaHand, formatCards, parseCards, scoreHand, scoreOmahaHand } from '../src/index.js';
import { STRENGTH_NAMES, bestOmahaKey, classifyFive, compareKeys, compareOmahaNaive, packKey } from '../test/omaha-reference.js';
import { OMAHA_SHOWDOWN_TRAPS, OMAHA_TRAPS } from '../test/omaha-traps.js';

// Published five-card totals, indexed by category: high card … straight flush.
const EXPECTED_FIVE = [1_302_540, 1_098_240, 123_552, 54_912, 10_200, 5_108, 3_744, 624, 40];
const NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

const n = Number(process.argv[2] ?? 1_000_000);
const seed = process.argv[3] ?? 'omaha';
const fmt = (x: number) => x.toLocaleString('en-US');
const seconds = (since: number) => `${((performance.now() - since) / 1000).toFixed(1)} s`;
let ok = true;

// C[n][k] for the combinatorial number system (index of a sorted five-card hand).
const C = Array.from({ length: 53 }, () => new Array<number>(6).fill(0));
for (let i = 0; i <= 52; i++) {
  C[i]![0] = 1;
  for (let k = 1; k <= Math.min(i, 5); k++) C[i]![k] = C[i - 1]![k - 1]! + C[i - 1]![k]!;
}

// ---------------------------------------------------------------------------------------------
// 1. The naive five-card classification, checked and cached.

let started = performance.now();
const reference = new Float64Array(C[52]![5]!);
const counts = new Array<number>(9).fill(0);
const order = new Map<number, number>(); // reference key → scoreHand
let fiveMismatches = 0;
let fiveTotal = 0;
const hand5 = [0, 0, 0, 0, 0];
for (let a = 0; a < 52; a++)
  for (let b = a + 1; b < 52; b++)
    for (let c = b + 1; c < 52; c++)
      for (let d = c + 1; d < 52; d++)
        for (let e = d + 1; e < 52; e++) {
          hand5[0] = a; hand5[1] = b; hand5[2] = c; hand5[3] = d; hand5[4] = e;
          const key = classifyFive(hand5);
          const packed = packKey(key);
          reference[C[a]![1]! + C[b]![2]! + C[c]![3]! + C[d]![4]! + C[e]![5]!] = packed;
          counts[key[0]!]!++;
          const score = scoreHand(hand5);
          if (((score >> 20) & 15) !== key[0]) fiveMismatches++;
          const seen = order.get(packed);
          if (seen === undefined) order.set(packed, score);
          else if (seen !== score) fiveMismatches++;
          fiveTotal++;
        }
fiveMismatches += orderMismatches(order);
console.log(`Naive reference, five-card hands: ${fmt(fiveTotal)} in ${seconds(started)}`);
ok &&= fiveTotal === 2_598_960;
for (let cat = 8; cat >= 0; cat--) {
  const match = counts[cat] === EXPECTED_FIVE[cat];
  ok &&= match;
  console.log(`  ${NAMES[cat]!.padEnd(16)} ${fmt(counts[cat]!).padStart(10)}  ${match ? 'ok' : `expected ${fmt(EXPECTED_FIVE[cat]!)}`}`);
}
ok &&= order.size === 7462 && fiveMismatches === 0;
console.log(`  Distinct keys: ${fmt(order.size)} ${order.size === 7462 ? 'ok' : '(expected 7,462)'}`);
console.log(`  Mismatches vs scoreHand (category and order): ${fiveMismatches}`);

// ---------------------------------------------------------------------------------------------
// 2. Traps.

let trapFailures = 0;
for (const [hole, board, expected, why] of OMAHA_TRAPS) {
  const h = parseCards(hole);
  const b = parseCards(board);
  const naive = bestOmahaKey(h, b);
  let got: string;
  let good = false;
  try {
    const fast = evaluateOmahaHand(h, b);
    got = `${fast.description} [${formatCards(fast.cards)}]`;
    good =
      fast.description === expected &&
      fast.score === scoreOmahaHand(h, b) &&
      STRENGTH_NAMES[naive[0]!] === NAMES[fast.category] &&
      compareKeys(classifyFive(fast.cards), naive) === 0 && // the naive best is exactly the hand shown
      fast.holeCards.length === 2 && fast.holeCards.every((c) => h.includes(c)) &&
      fast.boardCards.length === 3 && fast.boardCards.every((c) => b.includes(c));
  } catch (error) {
    got = `error: ${String(error)}`;
  }
  if (!good) {
    trapFailures++;
    console.log(`  trap failed (${why}): ${hole} on ${board} → ${got}, naive ${STRENGTH_NAMES[naive[0]!]}; expected ${expected}`);
  }
}
for (const [a, b, board, expected] of OMAHA_SHOWDOWN_TRAPS) {
  const [ha, hb, bd] = [parseCards(a), parseCards(b), parseCards(board)];
  const fast = Math.sign(scoreOmahaHand(ha, bd) - scoreOmahaHand(hb, bd));
  if (fast !== expected || compareOmahaNaive(ha, hb, bd) !== expected) {
    trapFailures++;
    console.log(`  showdown trap failed: ${a} vs ${b} on ${board}: fast ${fast}, naive ${compareOmahaNaive(ha, hb, bd)}, expected ${expected}`);
  }
}
console.log(`Traps (test/omaha-traps.ts): ${OMAHA_TRAPS.length} hands + ${OMAHA_SHOWDOWN_TRAPS.length} showdowns, failures: ${trapFailures}`);
ok &&= trapFailures === 0;

// ---------------------------------------------------------------------------------------------
// 3. Random showdowns, judged by the naive two-plus-three enumeration.

const five = [0, 0, 0, 0, 0];
/** Best packed reference key of an Omaha hand: every pair of hole cards with every board triple. */
function naiveBest(hole: readonly number[], board: readonly number[]): number {
  let best = -1;
  for (let i = 0; i < hole.length; i++)
    for (let j = i + 1; j < hole.length; j++)
      for (let a = 0; a < board.length; a++)
        for (let b = a + 1; b < board.length; b++)
          for (let c = b + 1; c < board.length; c++) {
            five[0] = hole[i]!; five[1] = hole[j]!; five[2] = board[a]!; five[3] = board[b]!; five[4] = board[c]!;
            for (let x = 1; x < 5; x++) {
              const v = five[x]!;
              let y = x - 1;
              for (; y >= 0 && five[y]! > v; y--) five[y + 1] = five[y]!;
              five[y + 1] = v;
            }
            const key = reference[C[five[0]!]![1]! + C[five[1]!]![2]! + C[five[2]!]![3]! + C[five[3]!]![4]! + C[five[4]!]![5]!]!;
            if (key > best) best = key;
          }
  return best;
}

const random = createSeededRandom(seed);
const shapes: Array<[holeCards: number, boardCards: number, deals: number]> = [[4, 5, n]];
for (const holeCards of [4, 5, 6]) {
  for (const boardCards of [3, 4, 5]) if (holeCards !== 4 || boardCards !== 5) shapes.push([holeCards, boardCards, Math.ceil(n / 10)]);
}
const handOrder = new Map<number, number>(); // reference key → Omaha score, over every sampled hand
let handOrderMismatches = 0;
let totalShowdowns = 0;
let totalShowdownMismatches = 0;
let totalCategoryMismatches = 0;
started = performance.now();
console.log(`Random showdowns (seed "${seed}"):`);
for (const [holeCards, boardCards, deals] of shapes) {
  const shapeStarted = performance.now();
  let showdownMismatches = 0;
  let categoryMismatches = 0;
  for (let i = 0; i < deals; i++) {
    const cards = new Deck(random).deal(2 * holeCards + boardCards);
    const a = cards.slice(0, holeCards);
    const b = cards.slice(holeCards, 2 * holeCards);
    const board = cards.slice(2 * holeCards);
    const fastA = scoreOmahaHand(a, board);
    const fastB = scoreOmahaHand(b, board);
    const naiveA = naiveBest(a, board);
    const naiveB = naiveBest(b, board);
    for (const [fast, naive] of [[fastA, naiveA], [fastB, naiveB]] as const) {
      if (((fast >> 20) & 15) !== Math.floor(naive / 16 ** 5)) categoryMismatches++;
      const seen = handOrder.get(naive);
      if (seen === undefined) handOrder.set(naive, fast);
      else if (seen !== fast) handOrderMismatches++;
    }
    if (Math.sign(fastA - fastB) !== Math.sign(naiveA - naiveB)) {
      showdownMismatches++;
      if (showdownMismatches <= 5) console.log(`    mismatch: ${formatCards(a)} vs ${formatCards(b)} on ${formatCards(board)}`);
    }
  }
  totalShowdowns += deals;
  totalShowdownMismatches += showdownMismatches;
  totalCategoryMismatches += categoryMismatches;
  const label = `${holeCards} hole cards, ${['flop', 'turn', 'river'][boardCards - 3]}`;
  console.log(`  ${label.padEnd(22)} ${fmt(deals).padStart(10)} showdowns  mismatches: ${showdownMismatches} (categories: ${categoryMismatches})  ${seconds(shapeStarted)}`);
}
handOrderMismatches += orderMismatches(handOrder);
console.log(`  Total: ${fmt(totalShowdowns)} showdowns (${fmt(2 * totalShowdowns)} hands) in ${seconds(started)}`);
console.log(`  Showdown mismatches vs reference: ${totalShowdownMismatches}`);
console.log(`  Category mismatches vs reference: ${totalCategoryMismatches}`);
console.log(`  Ordering mismatches over all sampled hands (${fmt(handOrder.size)} distinct keys): ${handOrderMismatches}`);
ok &&= totalShowdownMismatches === 0 && totalCategoryMismatches === 0 && handOrderMismatches === 0;

console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);

/** Scores sorted by reference key must strictly increase; returns how many neighbours do not. */
function orderMismatches(map: Map<number, number>): number {
  const entries = [...map].sort((x, y) => x[0] - y[0]);
  let bad = 0;
  for (let i = 1; i < entries.length; i++) if (entries[i]![1] <= entries[i - 1]![1]) bad++;
  return bad;
}
