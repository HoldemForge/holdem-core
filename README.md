# holdem-core

**Fast, zero-dependency Texas Hold'em toolkit for TypeScript and JavaScript — with Short Deck (6+ Hold'em) built in.**
Card parsing, unbiased shuffling, 5–7 card hand evaluation, hand ranges, exact equity and side-pot settlement — verified exhaustively.

[![CI](https://github.com/HoldemForge/holdem-core/actions/workflows/ci.yml/badge.svg)](https://github.com/HoldemForge/holdem-core/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/holdem-core.svg)](https://www.npmjs.com/package/holdem-core)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)
![types](https://img.shields.io/badge/types-included-blue.svg)

[中文说明](README.zh-CN.md)

```ts
import { parseCards, evaluateHand, calculateEquity, calculateRangeEquity, settlePots } from 'holdem-core';

evaluateHand(parseCards('Kh Kd Ks Tc Td 2s 3h')).description;
// → "Full House, Kings full of Tens"

calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')]).players[0].equity;
// → 0.812555… (exact, all 1,712,304 runouts in ~80 ms)

calculateRangeEquity(['QQ+, AKs', 'JJ-99, AQs'], { board: parseCards('Kh 7d 2c') }).players[0].equity;
// → 0.928378… (exact, every deal of the two ranges and every turn and river)

settlePots(
  [{ id: 'alice', amount: 50 }, { id: 'bob', amount: 100 }, { id: 'carol', amount: 100 }],
  { scores: { alice: 900, bob: 500, carol: 700 } },
).payouts;
// → { alice: 150, bob: 0, carol: 100 }   (main pot to Alice, side pot to Carol)
```

## Why holdem-core

- **Correct, and proven.** Every one of the **133,784,560** seven-card hands is evaluated in CI and matches the published category totals. 1,000,000 random hands and 1,000,000 showdowns agree with [pokersolver](https://www.npmjs.com/package/pokersolver) with zero mismatches.
- **Fast.** About **20 million** 7-card evaluations per second on one core — no 21-combination loop, no allocations, no giant lookup files (≈ 32 KB of tables built at load).
- **Complete for real games.** Side pots, folded chips, uncalled bets and odd-chip rules are handled; every settlement is checked to be zero-sum.
- **Ranges, not just hands.** Standard notation (`QQ+`, `AKs`, `T9s-65s`, `random`) with card removal; range-vs-range equity is exact whenever it can be enumerated and matches a deal-by-deal brute force.
- **Short Deck too.** 6+ Hold'em with its own rules — 36 cards, flush over full house, A-6-7-8-9 as the lowest straight — for evaluation, dealing, equity and ranges. All 8,347,680 seven-card hands are checked against an independent naive evaluator.
- **Safe defaults.** Shuffles use `crypto.getRandomValues` with rejection sampling — no modulo bias. A seeded generator is available for tests and replays.
- **Small and typed.** Zero runtime dependencies, ESM + CommonJS, full `.d.ts`. Tested on Node 20, 22 and 24; uses only standard Web APIs, so it also runs in modern browsers.

## Install

```sh
npm install holdem-core
```

## Usage

### Cards

Cards are plain integers `0..51` (`rank * 4 + suit`) so hot loops stay allocation-free. Parse and format at the edges:

```ts
import { parseCard, parseCards, formatCards, rankOf, suitOf } from 'holdem-core';

parseCards('As Kd 10h Q♠');      // accepts "T" or "10", any case, suit letters or symbols
formatCards(parseCards('askd')); // "As Kd"
rankOf(parseCard('Td'));         // 8  (0 = deuce … 12 = ace)
suitOf(parseCard('Td'));         // 1  (clubs, diamonds, hearts, spades)
```

### Shuffling and dealing

```ts
import { Deck, createSeededRandom } from 'holdem-core';

const deck = new Deck();                 // cryptographically secure shuffle
const [a, b] = [deck.deal(2), deck.deal(2)];
const flop = deck.deal(3);

const replay = new Deck(createSeededRandom('hand #1042')); // reproducible order — tests and replays only
```

`shuffle(array, random?)` and `shuffled(array, random?)` work on any array.

### Evaluating hands

```ts
import { scoreHand, evaluateHand, compareHands, winners, formatCards } from 'holdem-core';

const board = parseCards('Ah Kh 7c 2d 9s');
const alice = scoreHand([...parseCards('Qh Jh'), ...board]); // fast path: a comparable integer
const bob = scoreHand([...parseCards('As 9c'), ...board]);
winners([alice, bob]);                                       // [1]  — Bob's two pair wins

const r = evaluateHand(parseCards('As 2s 3s 4s 5s Kd Qc'));
r.name;                // "Straight Flush"
r.description;         // "Straight Flush, Five-high"
formatCards(r.cards);  // "5s 4s 3s 2s As"
```

A `HandScore` is `category << 20 | five 4-bit ranks`: higher wins, equal splits, and there are exactly 7,462 distinct values.

### Equity

```ts
import { calculateEquity, parseCards, createSeededRandom } from 'holdem-core';

calculateEquity([parseCards('Ah Kh'), parseCards('Qs Qd'), parseCards('7c 8c')], {
  board: parseCards('Qh 9h 6c'),
});
// → { exact: true, runouts: 903, players: [{ equity, win, tie }, …] }

// Too many runouts to enumerate? It switches to Monte Carlo automatically:
calculateEquity(hands, { iterations: 500_000, random: createSeededRandom(1) });
```

Options: `board`, `dead`, `exactLimit` (default 2,000,000 runouts — heads-up and 3-way preflop are exact), `iterations`, `random`, and `game` (`'holdem'`, the default, or `'short-deck'` — see [Short Deck](#short-deck-6-holdem)).

### Hand ranges

```ts
import { parseRange, comboClass, calculateRangeEquity, parseCards } from 'holdem-core';

parseRange('QQ+, AKs').length;         // 22 two-card combos
parseRange('T9s-65s').map(comboClass); // ['T9s', 'T9s', 'T9s', 'T9s', '98s', …, '65s']

calculateRangeEquity(['AA', 'random']).players[0].equity;
// → ≈ 0.852 (sampled: 7,350 deals × 1,712,304 runouts each is too many to enumerate)

calculateRangeEquity(['QQ+, AKs', 'JJ-99, AQs'], { board: parseCards('Kh 7d 2c') });
// → { exact: true, runouts: 365310, combos: [18, 22], players: [{ equity: 0.928…, … }, …] }
```

| Notation | Meaning | Combos |
|---|---|---|
| `QQ` | one pair | 6 |
| `AKs` / `AKo` / `AK` | suited / offsuit / both | 4 / 12 / 16 |
| `QQ+` | QQ, KK, AA | 18 |
| `ATs+` | ATs, AJs, AQs, AKs | 16 |
| `99-66` | 99, 88, 77, 66 | 24 |
| `KTs-K8s` | KTs, K9s, K8s | 12 |
| `T9s-65s` | T9s, 98s, 87s, 76s, 65s | 20 |
| `AsKs` | one exact hand | 1 |
| `random` (or `any`) | every hand | 1,326 (630 in Short Deck) |

Separate tokens with commas or spaces; overlapping tokens count each hand once. A range can also be an array of two-card hands, so `calculateRangeEquity` accepts `parseRange` output, your own hand lists or a single exact hand.

Every way to deal one hand to each player without a shared card is equally likely, and hands that clash with the board or dead cards are removed (`combos` reports what is left). Here `exactLimit` counts deals × runouts, so small ranges — and most ranges on the turn or river — are exact. Beyond that, random deals that share a card are redrawn; with many players on overlapping ranges this slows sampling down (nine random hands take about two seconds at the default 200,000 iterations).

### Short Deck (6+ Hold'em)

Short Deck is played with 36 cards: the 2s to 5s are removed. holdem-core uses the standard 6+ ranking — a **flush beats a full house**, a straight still beats three of a kind, and **A-6-7-8-9** is the lowest straight (nine-high, below 6-7-8-9-T). Everything else ranks as in Hold'em, and cards keep the same encoding, so parsing and formatting are unchanged.

```ts
import {
  ShortDeck, scoreShortDeckHand, evaluateShortDeckHand,
  calculateEquity, calculateRangeEquity, parseRange, parseCards, formatCards,
} from 'holdem-core';

const deck = new ShortDeck();            // 36 cards, cryptographically secure shuffle
const hole = deck.deal(2);

const r = evaluateShortDeckHand(parseCards('Ah 6d 7c 8s 9h Kd Kc'));
r.description;          // "Straight, Nine-high"
formatCards(r.cards);   // "9h 8s 7c 6d Ah"

scoreShortDeckHand(parseCards('Kh Qh 9h 7h 6h')) > scoreShortDeckHand(parseCards('As Ad Ac Ks Kd'));
// → true: a flush beats a full house

calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')], { game: 'short-deck' }).players[0].equity;
// → 0.742576… (exact, all 201,376 runouts in ~12 ms)

parseRange('random', { game: 'short-deck' }).length;   // 630
calculateRangeEquity(['QQ+, AKs', 'JJ-99, AQs'], { game: 'short-deck', board: parseCards('Kh 7d 6c') });
// → { exact: true, runouts: 149814, combos: [18, 22], players: [{ equity: 0.8598…, … }, …] }
```

Short-deck scores are comparable integers like any `HandScore`, but on their own scale — every one is larger than any Hold'em score — so compare them only with each other. `categoryOf`, `handName`, `describeScore`, `winners` and `settlePots` accept both. In the short deck a 2–5 anywhere (a hand, the board, dead cards, `ShortDeck` exclusions) throws `HoldemError` with code `CARD_NOT_IN_DECK`, and a range token that needs one (`22+`, `A5s`, `T9s-65s`) throws `INVALID_RANGE`. Some rooms rank three of a kind above a straight; that variant is not supported.

### Side pots and settlement

```ts
import { buildPots, settlePots } from 'holdem-core';

buildPots([
  { id: 'short', amount: 30 },
  { id: 'mid', amount: 80 },
  { id: 'big', amount: 200 },
  { id: 'folded', amount: 20, folded: true },
]);
// → [ { amount: 110, eligible: ['short','mid','big'] },
//     { amount: 100, eligible: ['mid','big'] },
//     { amount: 120, eligible: ['big'] } ]          ← uncalled chips go back to "big"

settlePots(contributions, {
  scores: { short: s1, mid: s2, big: s3 },  // e.g. scoreHand(...) of each live hand
  oddChipOrder: ['mid', 'big', 'short'],     // seats starting left of the button
});
// → { pots: [...winners, shares], payouts, net }   — net always sums to 0
```

Amounts are integers in your smallest unit. Players alone in a pot need no score.

## Verification and benchmarks

```sh
npm test                    # unit + property tests, includes all 2,598,960 five-card hands
npm run verify:exhaustive   # all 133,784,560 seven-card hands
npm run verify:crosscheck   # 1,000,000 hands + 1,000,000 showdowns vs pokersolver
npm run verify:short-deck   # Short Deck: all 5- and 7-card hands + 1,000,000 showdowns vs a naive reference
npm run bench
```

Results on Node 24, Apple M5:

| | |
|---|---|
| Seven-card hands evaluated exhaustively | 133,784,560 in 2.8 s — all category totals and the 4,824 distinct values match |
| Cross-check vs pokersolver | 0 mismatches in 1,000,000 categories and 1,000,000 showdowns |
| `scoreHand`, 7 cards | ~20,000,000 hands/s (pokersolver: ~120,000 hands/s, ~166× slower) |
| AA vs KK preflop, exact | 1,712,304 runouts in ~80 ms — equity 81.2555%, identical to a pokersolver brute force |
| Range vs range | exact results equal a deal-by-deal brute force to 12 decimal places; AA vs a random hand 85.22% over 4,000,000 samples (published: 85.20%) |
| Short Deck, exhaustive | all 376,992 five-card hands match the combinatorial category totals (1,404 distinct values); all 8,347,680 seven-card hands and 1,000,000 showdowns agree with a naive reference, 0 mismatches |
| Short Deck speed | `scoreShortDeckHand` ~19,000,000 hands/s; AA vs KK preflop exact (201,376 runouts) in ~12 ms — 74.2576%, identical to a naive brute force |
| Test coverage | 100% lines and functions |

## API

| Area | Exports |
|---|---|
| Cards | `Card`, `parseCard`, `parseCards`, `formatCard`, `formatCards`, `makeCard`, `rankOf`, `suitOf`, `rankName`, `isCard`, `assertDistinctCards`, `RANKS`, `SUITS` |
| Randomness | `RandomSource`, `secureRandom`, `createSecureRandom`, `createSeededRandom` |
| Deck | `Deck`, `createDeck`, `shuffle`, `shuffled` |
| Evaluation | `scoreHand`, `evaluateHand`, `compareHands`, `compareScores`, `winners`, `categoryOf`, `handName`, `describeScore`, `HandCategory`, `HandScore`, `HandResult` |
| Short Deck | `ShortDeck`, `createShortDeck`, `scoreShortDeckHand`, `evaluateShortDeckHand`, `compareShortDeckHands`, `Game` (the `game` option of equity and ranges) |
| Equity | `calculateEquity`, `calculateRangeEquity`, `EquityOptions`, `EquityResult`, `RangeEquityResult`, `PlayerEquity` |
| Ranges | `parseRange`, `comboClass`, `Combo`, `RangeOptions` |
| Pots | `buildPots`, `settlePots`, `Contribution`, `Pot`, `SettledPot`, `Settlement`, `SettleOptions` |
| Errors | `HoldemError` with a `code` (`INVALID_CARD`, `DUPLICATE_CARD`, `INVALID_HAND_SIZE`, `INVALID_RANGE`, `CARD_NOT_IN_DECK`, …) |

Exports carry TSDoc comments, so your editor shows the details inline.

## Roadmap

- Omaha (4 and 5 cards) evaluation
- Run-it-twice settlement helpers

Ideas and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## Need a complete poker platform?

holdem-core is maintained by **HoldemForge**. We also build a complete, self-hosted Texas Hold'em club platform — multiplayer tables, clubs, admin panels and one-command Docker deployment — for entertainment play only, with no real-money features. See [holdemforge.com](https://holdemforge.com).

Contact: [hello@holdemforge.com](mailto:hello@holdemforge.com) · Telegram [@holdemforge](https://t.me/holdemforge)

## License

[MIT](LICENSE) © HoldemForge
