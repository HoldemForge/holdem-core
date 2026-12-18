// Three players all in for different amounts, one player folded: build the pots and pay them out.
import { buildPots, settlePots, scoreHand, parseCards } from 'holdem-core';

const contributions = [
  { id: 'short', amount: 30 },
  { id: 'mid', amount: 80 },
  { id: 'big', amount: 200 },
  { id: 'folded', amount: 20, folded: true },
];
const board = parseCards('Ah Kh 7c 2d 9s');
const scores = {
  short: scoreHand([...parseCards('As Ad'), ...board]), // three aces
  mid: scoreHand([...parseCards('Kd Kc'), ...board]),   // three kings
  big: scoreHand([...parseCards('Qh Jh'), ...board]),   // ace high
};

console.log('Pots:', buildPots(contributions));
const result = settlePots(contributions, { scores, oddChipOrder: ['mid', 'big', 'short'] });
console.log('Payouts:', result.payouts);
console.log('Net:', result.net, '(always sums to 0)');
