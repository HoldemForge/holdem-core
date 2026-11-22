/**
 * Evaluates every one of the 133,784,560 seven-card hands and checks the category
 * counts against the published combinatorial totals. Run: `npm run verify:exhaustive`.
 */
import { scoreHand } from '../src/index.js';

const EXPECTED = [23_294_460, 58_627_800, 31_433_400, 6_461_620, 6_180_020, 4_047_644, 3_473_184, 224_848, 41_584];
const NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

const counts = new Array<number>(9).fill(0);
const distinct = new Set<number>();
const hand = new Array<number>(7).fill(0);
const started = performance.now();
let total = 0;

for (let a = 0; a < 52; a++) {
  hand[0] = a;
  for (let b = a + 1; b < 52; b++) {
    hand[1] = b;
    for (let c = b + 1; c < 52; c++) {
      hand[2] = c;
      for (let d = c + 1; d < 52; d++) {
        hand[3] = d;
        for (let e = d + 1; e < 52; e++) {
          hand[4] = e;
          for (let f = e + 1; f < 52; f++) {
            hand[5] = f;
            for (let g = f + 1; g < 52; g++) {
              hand[6] = g;
              const s = scoreHand(hand);
              counts[s >> 20]!++;
              distinct.add(s);
              total++;
            }
          }
        }
      }
    }
  }
}

const seconds = (performance.now() - started) / 1000;
let ok = total === 133_784_560;
console.log(`Evaluated ${total.toLocaleString('en-US')} seven-card hands in ${seconds.toFixed(1)} s`);
for (let i = 8; i >= 0; i--) {
  const match = counts[i] === EXPECTED[i];
  ok &&= match;
  console.log(`  ${NAMES[i]!.padEnd(16)} ${counts[i]!.toLocaleString('en-US').padStart(12)}  ${match ? 'ok' : `expected ${EXPECTED[i]!.toLocaleString('en-US')}`}`);
}
const distinctOk = distinct.size === 4824;
ok &&= distinctOk;
console.log(`  Distinct hand values: ${distinct.size} ${distinctOk ? 'ok' : '(expected 4824)'}`);
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
