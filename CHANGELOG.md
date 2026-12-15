# Changelog

All notable changes to this project are documented here. The project follows [Semantic Versioning](https://semver.org/).

[简体中文](CHANGELOG.zh-CN.md) · [繁體中文](CHANGELOG.zh-Hant.md)

## 1.0.0 — Stable API

- The API is now stable: from this version on, changes that would break existing code only come with a new major version. The library code is the same as 0.4.1.
- The npm page now shows the English README; the Simplified and Traditional Chinese READMEs are renamed `README_zh-CN.md` and `README_zh-Hant.md`.

## 0.4.1 — Documentation

- No changes to the library code. README: a speed, browser-size and memory comparison with five other JavaScript evaluators, and a script to reproduce it (`npm run bench:compare`). The npm page now shows the current README.

## 0.4.0 — Omaha

- Evaluation: `scoreOmahaHand(hole, board)` (allocation-free), `evaluateOmahaHand` and `compareOmahaHands` for Omaha — exactly two hole cards plus exactly three board cards, ranked as in Hold'em — with 4, 5 or 6 hole cards and a board of 3 to 5 cards. Scores are the Hold'em scores of the five cards that play, so `categoryOf`, `handName`, `describeScore`, `winners` and `settlePots` work unchanged. `evaluateOmahaHand` returns an `OmahaHandResult`, which also lists the two hole cards and three board cards that play.
- Equity: new option `game: 'omaha'` for `calculateEquity` (default still `'holdem'`); every hand has the same number of hole cards (4–6). `exactLimit` and `iterations` work as before, and with the default limit every Omaha spot is exact — heads-up preflop over 1,086,008 runouts.
- Ranges: range notation describes two-card hands, so `parseRange` and `calculateRangeEquity` reject `game: 'omaha'` with `INVALID_ARGUMENT`.
- Types: `Game` is now `'holdem' | 'short-deck' | 'omaha'`; code that switches over every `Game` needs an Omaha case.
- Verification: `npm run verify:omaha` checks hand-written traps and random showdowns (4 hole cards on the river, plus 4–6 hole cards on the flop, turn and river) against an independent naive evaluator that tries every two-plus-three combination, after checking that evaluator against all 2,598,960 five-card hands; CI and the release workflow run it.
- Hold'em and Short Deck are unchanged: every existing function returns the same results for the same input. Only the message for an unknown `game` now also lists `"omaha"`.

## 0.3.0 — Short Deck (6+ Hold'em)

- Evaluation: `scoreShortDeckHand` (allocation-free, 5–7 cards), `evaluateShortDeckHand` and `compareShortDeckHands` for the 36-card deck — a flush beats a full house, a straight still beats three of a kind, and A-6-7-8-9 is the lowest straight (nine-high). Short-deck scores sit on their own scale above every Hold'em score; `categoryOf`, `handName` and `describeScore` read both.
- Deck: `createShortDeck` and `ShortDeck` (a `Deck` without the 2s–5s).
- Equity and ranges: new option `game: 'short-deck'` for `calculateEquity`, `calculateRangeEquity` and `parseRange` (default `'holdem'`). In the short deck `random` is 630 hands; AA vs KK preflop is exact over 201,376 runouts (74.2576%).
- Errors: new code `CARD_NOT_IN_DECK` for a 2–5 passed to the short deck; range tokens that need one are `INVALID_RANGE`.
- Verification: `npm run verify:short-deck` checks all 376,992 five-card hands against the combinatorial totals, and all 8,347,680 seven-card hands plus 1,000,000 random showdowns against an independent naive evaluator (best of 21 five-card subsets); CI runs it.
- Hold'em is unchanged: every existing function returns the same results for the same input.
- Package homepage now points to the free online odds calculator built on this library (https://holdemforge.com/poker-odds-calculator/).

## 0.2.0 — hand ranges

- Ranges: `parseRange` reads standard notation — `QQ`, `AKs` / `AKo` / `AK`, `QQ+`, `ATs+`, `99-66`, `KTs-K8s`, `T9s-65s`, exact hands such as `AsKs`, and `random` — into distinct two-card combos; `comboClass` names a combo's class (`"AKs"`).
- Equity: `calculateRangeEquity` for 2–10 ranges with board and dead-card removal. Every non-clashing deal is equally likely; it enumerates exactly when deals × runouts fit in `exactLimit` and samples otherwise (seedable). Exact results match a deal-by-deal brute force to 12 decimal places.
- Errors: new code `INVALID_RANGE`.
- `calculateEquity` now shares its showdown tally with the range code; its results are unchanged.
- Releases are staged on npm from GitHub Actions (Trusted Publishing with provenance) and published only after a maintainer approves them with 2FA.

## 0.1.0 — first release

- Cards: parsing (`"As"`, `"10h"`, `"K♠"`), formatting, rank/suit helpers, duplicate checks.
- Randomness: secure source over `crypto.getRandomValues` with rejection sampling; seeded xoshiro128** source for tests and replays.
- Deck: unbiased Fisher–Yates `shuffle` / `shuffled`, `Deck` with exclusions.
- Evaluation: allocation-free `scoreHand` for 5–7 cards, `evaluateHand` with best five cards and descriptions, comparison helpers.
- Equity: exact enumeration up to 2,000,000 runouts, Monte Carlo beyond, board and dead cards, 2–10 players.
- Pots: main and side pots, folded chips, uncalled bets, odd-chip order; zero-sum settlement.
- Verification: all 133,784,560 seven-card hands; 1,000,000-hand cross-check against pokersolver; property tests for settlement.
