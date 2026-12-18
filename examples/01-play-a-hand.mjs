// Deal one hand of Texas Hold'em to three players and find the winner.
import { Deck, scoreHand, evaluateHand, winners, formatCards } from 'holdem-core';

const deck = new Deck(); // cryptographically secure shuffle
const players = ['Alice', 'Bob', 'Carol'];
const hole = players.map(() => deck.deal(2));
const board = deck.deal(5);

console.log('Board:', formatCards(board));
const scores = hole.map((cards, i) => {
  const hand = evaluateHand([...cards, ...board]);
  console.log(`${players[i].padEnd(6)} ${formatCards(cards)}  ${hand.description}`);
  return scoreHand([...cards, ...board]);
});

const best = winners(scores);
console.log(best.length > 1 ? 'Split pot:' : 'Winner:', best.map((i) => players[i]).join(', '));
