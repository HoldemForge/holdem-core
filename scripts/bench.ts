/**
 * Throughput benchmark. Run: `npm run bench`.
 * Uses a fixed seed so every run evaluates the same hands.
 */
import os from 'node:os';
import pokersolver from 'pokersolver';
import {
  Deck,
  ShortDeck,
  calculateEquity,
  createSeededRandom,
  evaluateHand,
  formatCard,
  parseCards,
  scoreHand,
  scoreOmahaHand,
  scoreShortDeckHand,
} from '../src/index.js';

const { Hand } = pokersolver;
const random = createSeededRandom('bench');
const hands = Array.from({ length: 1_000_000 }, () => new Deck(random).deal(7));

function measure(label: string, count: number, fn: () => void): number {
  fn(); // warm-up
  const started = performance.now();
  fn();
  const ms = performance.now() - started;
  const rate = (count / ms) * 1000;
  console.log(`  ${label.padEnd(44)} ${Math.round(rate).toLocaleString('en-US').padStart(12)} hands/s`);
  return rate;
}

console.log(`Node ${process.version}, ${os.cpus()[0]?.model ?? 'unknown CPU'}`);
let sink = 0;
const ours = measure('holdem-core scoreHand (7 cards)', hands.length, () => {
  for (const h of hands) sink ^= scoreHand(h);
});
measure('holdem-core evaluateHand (7 cards, with details)', 200_000, () => {
  for (let i = 0; i < 200_000; i++) sink ^= evaluateHand(hands[i]!).score;
});
const strings = hands.slice(0, 50_000).map((h) => h.map(formatCard));
const theirs = measure('pokersolver Hand.solve (7 cards)', strings.length, () => {
  for (const h of strings) sink ^= Hand.solve(h).rank;
});
console.log(`  scoreHand is ${(ours / theirs).toFixed(0)}× faster than pokersolver`);

let started = performance.now();
const aa = calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')]);
console.log(`  AA vs KK preflop, exact (${aa.runouts.toLocaleString('en-US')} runouts): ${(performance.now() - started).toFixed(0)} ms, AA equity ${(aa.players[0]!.equity * 100).toFixed(2)}%`);
started = performance.now();
const three = calculateEquity([parseCards('As Ah'), parseCards('Kd Kc'), parseCards('7s 8s')]);
console.log(`  3-way preflop, exact (${three.runouts.toLocaleString('en-US')} runouts): ${(performance.now() - started).toFixed(0)} ms`);

console.log('Short deck (6+ Hold\'em)');
const shortHands = Array.from({ length: 1_000_000 }, () => new ShortDeck(random).deal(7));
measure('holdem-core scoreShortDeckHand (7 cards)', shortHands.length, () => {
  for (const h of shortHands) sink ^= scoreShortDeckHand(h);
});
started = performance.now();
const sd = calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')], { game: 'short-deck' });
console.log(`  AA vs KK preflop, exact (${sd.runouts.toLocaleString('en-US')} runouts): ${(performance.now() - started).toFixed(0)} ms, AA equity ${(sd.players[0]!.equity * 100).toFixed(2)}%`);

console.log('Omaha');
const omaha = Array.from({ length: 300_000 }, () => new Deck(random).deal(9));
const omahaHoles = omaha.map((c) => c.slice(0, 4));
const omahaBoards = omaha.map((c) => c.slice(4));
measure('holdem-core scoreOmahaHand (4 + 5 cards)', omaha.length, () => {
  for (let i = 0; i < omaha.length; i++) sink ^= scoreOmahaHand(omahaHoles[i]!, omahaBoards[i]!);
});
started = performance.now();
const plo = calculateEquity([parseCards('As Ah Kd Qd'), parseCards('Jc Tc 9h 8h')], { game: 'omaha' });
console.log(`  AsAhKdQd vs JcTc9h8h preflop, exact (${plo.runouts.toLocaleString('en-US')} runouts): ${(performance.now() - started).toFixed(0)} ms, equity ${(plo.players[0]!.equity * 100).toFixed(2)}%`);
if (sink === 0.5) console.log(sink);
