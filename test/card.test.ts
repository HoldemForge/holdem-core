import { describe, expect, it } from 'vitest';
import {
  HoldemError,
  assertDistinctCards,
  formatCard,
  formatCards,
  isCard,
  makeCard,
  parseCard,
  parseCards,
  rankName,
  rankOf,
  suitOf,
} from '../src/index.js';

describe('cards', () => {
  it('round-trips all 52 cards', () => {
    for (let c = 0; c < 52; c++) {
      expect(parseCard(formatCard(c))).toBe(c);
      expect(makeCard(rankOf(c), suitOf(c))).toBe(c);
    }
  });

  it('uses rank * 4 + suit', () => {
    expect(parseCard('2c')).toBe(0);
    expect(parseCard('2s')).toBe(3);
    expect(parseCard('As')).toBe(51);
    expect(rankOf(parseCard('Td'))).toBe(8);
    expect(suitOf(parseCard('Td'))).toBe(1);
  });

  it('accepts case, "10" and suit symbols', () => {
    expect(parseCard('as')).toBe(parseCard('As'));
    expect(parseCard('AS')).toBe(parseCard('As'));
    expect(parseCard('10h')).toBe(parseCard('Th'));
    expect(parseCard('K♠')).toBe(parseCard('Ks'));
    expect(parseCard('Q♥')).toBe(parseCard('Qh'));
    expect(parseCard('J♢')).toBe(parseCard('Jd'));
    expect(parseCard(' 7c ')).toBe(parseCard('7c'));
  });

  it('parses card lists in several formats', () => {
    const expected = [parseCard('As'), parseCard('Kd'), parseCard('Th')];
    expect(parseCards('AsKdTh')).toEqual(expected);
    expect(parseCards('As Kd Th')).toEqual(expected);
    expect(parseCards('As, Kd, 10h')).toEqual(expected);
    expect(parseCards(['As', 'Kd', 'Th'])).toEqual(expected);
    expect(parseCards('')).toEqual([]);
  });

  it('rejects invalid input', () => {
    for (const bad of ['', 'A', 'Ax', '1s', '11s', 'Ass', 'Zs', 'As Kd']) {
      expect(() => parseCard(bad)).toThrow(HoldemError);
    }
    expect(() => parseCards('As Kx')).toThrow(/position 3/);
    expect(() => makeCard(13, 0)).toThrow(HoldemError);
    expect(() => makeCard(0, 4)).toThrow(HoldemError);
    expect(() => makeCard(1.5, 0)).toThrow(HoldemError);
    expect(() => formatCard(52)).toThrow(HoldemError);
    expect(() => formatCard(-1)).toThrow(HoldemError);
  });

  it('formats lists and rank names', () => {
    expect(formatCards(parseCards('AsKd'))).toBe('As Kd');
    expect(formatCards(parseCards('AsKd'), '')).toBe('AsKd');
    expect(rankName(12)).toBe('Ace');
    expect(rankName(4, true)).toBe('Sixes');
    expect(() => rankName(13)).toThrow(HoldemError);
  });

  it('validates cards', () => {
    expect(isCard(0)).toBe(true);
    expect(isCard(51)).toBe(true);
    expect(isCard(52)).toBe(false);
    expect(isCard(1.5)).toBe(false);
    expect(isCard('As')).toBe(false);
    expect(() => assertDistinctCards(parseCards('AsKd'), parseCards('Qh'))).not.toThrow();
    expect(() => assertDistinctCards(parseCards('AsKd'), parseCards('As'))).toThrowError(
      expect.objectContaining({ code: 'DUPLICATE_CARD' }),
    );
    expect(() => assertDistinctCards([60])).toThrowError(expect.objectContaining({ code: 'INVALID_CARD' }));
  });
});
