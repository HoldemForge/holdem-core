// Short Deck (6+ Hold'em) and Omaha use the same card encoding.
import {
  evaluateShortDeckHand, scoreShortDeckHand, evaluateOmahaHand, calculateEquity, parseCards, formatCards,
} from 'holdem-core';

const pct = (x) => (x * 100).toFixed(2) + '%';

// Short Deck: A-6-7-8-9 is the lowest straight, and a flush beats a full house.
const wheel = evaluateShortDeckHand(parseCards('Ah 6d 7c 8s 9h Kd Kc'));
console.log('Short Deck:', wheel.description, '-', formatCards(wheel.cards));
console.log('Flush beats full house:',
  scoreShortDeckHand(parseCards('Kh Qh 9h 7h 6h')) > scoreShortDeckHand(parseCards('As Ad Ac Ks Kd')));
const sd = calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')], { game: 'short-deck' });
console.log('Short Deck AA vs KK preflop:', pct(sd.players[0].equity));

// Omaha: exactly two hole cards and exactly three board cards.
const omaha = evaluateOmahaHand(parseCards('Th 9s 8d 7c'), parseCards('Ah Kh Qh Jh 2c'));
console.log('Omaha:', omaha.description, '- plays', formatCards(omaha.holeCards), '+', formatCards(omaha.boardCards));
