/**
 * Cross-checks holdem-core against the independent `pokersolver` package on random hands:
 * the category of N seven-card hands and the winner of N heads-up showdowns.
 * Run: `npm run verify:crosscheck -- [N=1000000] [seed=holdem-core]`.
 */
import pokersolver from 'pokersolver';
import { Deck, createSeededRandom, formatCard, scoreHand } from '../src/index.js';

const { Hand } = pokersolver;
const n = Number(process.argv[2] ?? 1_000_000);
const seed = process.argv[3] ?? 'holdem-core';
const random = createSeededRandom(seed);
const started = performance.now();

let categoryMismatches = 0;
for (let i = 0; i < n; i++) {
  const cards = new Deck(random).deal(7);
  if ((scoreHand(cards) >> 20) + 1 !== Hand.solve(cards.map(formatCard)).rank) {
    categoryMismatches++;
    if (categoryMismatches <= 5) console.log('category mismatch:', cards.map(formatCard).join(' '));
  }
}

let showdownMismatches = 0;
for (let i = 0; i < n; i++) {
  const cards = new Deck(random).deal(9);
  const board = cards.slice(4);
  const a = [cards[0]!, cards[1]!, ...board];
  const b = [cards[2]!, cards[3]!, ...board];
  const ours = Math.sign(scoreHand(a) - scoreHand(b));
  const ha = Hand.solve(a.map(formatCard));
  const hb = Hand.solve(b.map(formatCard));
  const w = Hand.winners([ha, hb]);
  const theirs = w.length === 2 ? 0 : w[0] === ha ? 1 : -1;
  if (ours !== theirs) {
    showdownMismatches++;
    if (showdownMismatches <= 5) console.log('showdown mismatch:', a.map(formatCard).join(' '), 'vs', b.map(formatCard).join(' '));
  }
}

const seconds = (performance.now() - started) / 1000;
console.log(`Seed "${seed}", ${n.toLocaleString('en-US')} hands each, ${seconds.toFixed(1)} s`);
console.log(`  Category mismatches: ${categoryMismatches}`);
console.log(`  Showdown mismatches: ${showdownMismatches}`);
const ok = categoryMismatches === 0 && showdownMismatches === 0;
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
