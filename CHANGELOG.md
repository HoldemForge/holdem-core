# Changelog

All notable changes to this project are documented here. The project follows [Semantic Versioning](https://semver.org/).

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
