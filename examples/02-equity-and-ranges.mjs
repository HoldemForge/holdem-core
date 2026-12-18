// Exact all-in equity for hands, then for ranges.
import { calculateEquity, calculateRangeEquity, parseCards, parseRange } from 'holdem-core';

const pct = (x) => (x * 100).toFixed(2) + '%';

// Aces against kings before the flop: every one of the 1,712,304 runouts is counted.
const preflop = calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')]);
console.log('AA vs KK preflop:', pct(preflop.players[0].equity), 'vs', pct(preflop.players[1].equity),
  `(${preflop.exact ? 'exact' : 'sampled'}, ${preflop.runouts.toLocaleString('en')} runouts)`);

// Same hands after a king on the flop.
const flop = calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')], { board: parseCards('Kh 7d 2c') });
console.log('AA vs KK on Kh 7d 2c:', pct(flop.players[0].equity), 'vs', pct(flop.players[1].equity));

// Range against range on a flop.
console.log('QQ+, AKs =', parseRange('QQ+, AKs').length, 'combos');
const ranges = calculateRangeEquity(['QQ+, AKs', 'JJ-99, AQs'], { board: parseCards('Kh 7d 2c') });
console.log('QQ+, AKs vs JJ-99, AQs on Kh 7d 2c:', pct(ranges.players[0].equity),
  `(${ranges.exact ? 'exact' : 'sampled'})`);
