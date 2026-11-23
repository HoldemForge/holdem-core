# Security

## Randomness

- `secureRandom` (the default everywhere) draws from `crypto.getRandomValues` and uses rejection sampling, so every card order is equally likely.
- `createSeededRandom` is deterministic. It is meant for tests, simulations and replays. **Never deal real games with it** — anyone who learns the seed can predict every card.

## Reporting a vulnerability

Please do not open a public issue for security problems. Report them privately through GitHub's
"Report a vulnerability" button on this repository, or by email to
[hello@holdemforge.com](mailto:hello@holdemforge.com).
