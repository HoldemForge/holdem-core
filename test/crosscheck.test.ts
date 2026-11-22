import pokersolver from 'pokersolver';
import { describe, expect, it } from 'vitest';
import { Deck, createSeededRandom, formatCard, scoreHand } from '../src/index.js';

const { Hand } = pokersolver;

/**
 * Independent cross-check against the widely used `pokersolver` package.
 * `npm run verify:crosscheck` runs the same comparison on 1,000,000 hands.
 */
describe('agrees with pokersolver', () => {
  const random = createSeededRandom('crosscheck-unit');

  it('on the category of 20,000 random 7-card hands', () => {
    for (let i = 0; i < 20_000; i++) {
      const cards = new Deck(random).deal(7);
      const ours = (scoreHand(cards) >> 20) + 1;
      const theirs = Hand.solve(cards.map(formatCard)).rank;
      if (ours !== theirs) throw new Error(`Mismatch on ${cards.map(formatCard).join(' ')}: ${ours} vs ${theirs}`);
    }
  });

  it('on who wins 10,000 random heads-up showdowns', () => {
    for (let i = 0; i < 10_000; i++) {
      const cards = new Deck(random).deal(9);
      const board = cards.slice(4);
      const a = [cards[0]!, cards[1]!, ...board];
      const b = [cards[2]!, cards[3]!, ...board];
      const diff = Math.sign(scoreHand(a) - scoreHand(b));
      const ha = Hand.solve(a.map(formatCard));
      const hb = Hand.solve(b.map(formatCard));
      const w = Hand.winners([ha, hb]);
      const theirs = w.length === 2 ? 0 : w[0] === ha ? 1 : -1;
      expect(diff, `${a.map(formatCard).join(' ')} vs ${b.map(formatCard).join(' ')}`).toBe(theirs);
    }
  });
});
