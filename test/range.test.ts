import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HoldemError, RANKS, comboClass, formatCards, isCard, parseCards, parseRange } from '../src/index.js';

const keys = (text: string) => new Set(parseRange(text).map((c) => formatCards(c)));

/** All 169 starting-hand classes, e.g. "AA", "AKs", "AKo". */
const CLASSES: string[] = [];
for (let hi = 12; hi >= 0; hi--) {
  for (let lo = hi; lo >= 0; lo--) {
    if (hi === lo) CLASSES.push(RANKS[hi]! + RANKS[lo]!);
    else CLASSES.push(RANKS[hi]! + RANKS[lo]! + 's', RANKS[hi]! + RANKS[lo]! + 'o');
  }
}

describe('parseRange', () => {
  it.each([
    ['AA', 6],
    ['AKs', 4],
    ['AKo', 12],
    ['AK', 16],
    ['QQ+', 18],
    ['22+', 78],
    ['ATs+', 16],
    ['A2s+', 48],
    ['K9o+', 48],
    ['99-66', 24],
    ['66-99', 24],
    ['KTs-K8s', 12],
    ['K8s-KTs', 12],
    ['T9s-65s', 20],
    ['65s-T9s', 20],
    ['J9o-75o', 60],
    ['AsKs', 1],
    ['10h9h', 1],
    ['random', 1326],
    ['QQ+, AKs', 22],
    ['QQ+ AKs;AQs', 26],
  ])('%s covers %i combos', (text, count) => {
    expect(parseRange(text)).toHaveLength(count);
  });

  it('covers all 1,326 combos exactly once across the 169 hand classes', () => {
    const lists = CLASSES.map((c) => parseRange(c));
    expect(CLASSES).toHaveLength(169);
    expect(lists.reduce((s, l) => s + l.length, 0)).toBe(1326);
    expect(parseRange(CLASSES.join(','))).toHaveLength(1326);
    expect(keys(CLASSES.join(','))).toEqual(keys('random'));
  });

  it('returns valid, distinct combos with the higher card first', () => {
    const all = parseRange('random');
    for (const [a, b] of all) {
      expect(isCard(a) && isCard(b)).toBe(true);
      expect(a).toBeGreaterThan(b);
    }
    expect(new Set(all.map(([a, b]) => a * 52 + b)).size).toBe(1326);
    expect(formatCards(parseRange('AKs')[0]!)).toBe('As Ks');
  });

  it('expands shorthand to the expected hands', () => {
    expect(keys('QQ+')).toEqual(keys('AA, KK, QQ'));
    expect(keys('ATs+')).toEqual(keys('AKs, AQs, AJs, ATs'));
    expect(keys('T9s-65s')).toEqual(keys('T9s, 98s, 87s, 76s, 65s'));
    expect(keys('J9o-75o')).toEqual(keys('J9o, T8o, 97o, 86o, 75o'));
    expect(keys('KTs-K8s')).toEqual(keys('KTs, K9s, K8s'));
    expect(keys('99-66')).toEqual(keys('99, 88, 77, 66'));
    expect(keys('AK')).toEqual(keys('AKs, AKo'));
    expect(keys('AK-AQ')).toEqual(keys('AKs, AKo, AQs, AQo'));
  });

  it('is forgiving about case, rank order and spacing', () => {
    expect(keys('aks')).toEqual(keys('AKs'));
    expect(keys('KAs')).toEqual(keys('AKs'));
    expect(keys('T9s - 65s')).toEqual(keys('T9s-65s'));
    expect(keys(' any ')).toEqual(keys('random'));
    expect(keys('ahkh')).toEqual(keys('AhKh'));
    expect(parseRange('KsAs')).toEqual(parseRange('AsKs'));
  });

  it('keeps each combo once when tokens overlap', () => {
    expect(parseRange('AKs, AsKs, AK')).toHaveLength(16);
    expect(parseRange('JJ+, QQ+')).toHaveLength(24);
  });

  it.each([
    [''],
    ['   '],
    ['AAs'],
    ['AAo+'],
    ['AKx'],
    ['A'],
    ['AK-QQ'],
    ['QQ-AK'],
    ['AKs-AKo'],
    ['QJs-A9s'],
    ['AK-QJ-T9'],
    ['QQ-'],
    ['QQ+-JJ'],
    ['AsAs'],
    ['AsKsQs'],
    ['Xx'],
  ])('rejects %j', (text) => {
    expect(() => parseRange(text)).toThrowError(expect.objectContaining({ code: 'INVALID_RANGE' }));
  });

  it('labels every combo with the class it came from', () => {
    fc.assert(
      fc.property(fc.constantFrom(...CLASSES), (cls) => {
        for (const combo of parseRange(cls)) expect(comboClass(combo)).toBe(cls);
      }),
    );
  });
});

describe('comboClass', () => {
  it('names pairs, suited and offsuit hands in either card order', () => {
    expect(comboClass(parseCards('Ad Kd'))).toBe('AKs');
    expect(comboClass(parseCards('Kd Ad'))).toBe('AKs');
    expect(comboClass(parseCards('Kc Ad'))).toBe('AKo');
    expect(comboClass(parseCards('7h 7c'))).toBe('77');
    expect(comboClass(parseCards('2c 3d'))).toBe('32o');
  });

  it('validates the combo', () => {
    expect(() => comboClass(parseCards('As'))).toThrowError(expect.objectContaining({ code: 'INVALID_HAND_SIZE' }));
    expect(() => comboClass(parseCards('As As'))).toThrowError(expect.objectContaining({ code: 'DUPLICATE_CARD' }));
    expect(() => comboClass([60, 1])).toThrow(HoldemError);
  });
});
