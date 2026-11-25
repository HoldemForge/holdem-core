# Contributing

Thanks for helping improve holdem-core.

## Setup

```sh
npm install
npm test
```

## Before opening a pull request

```sh
npm run typecheck
npm run coverage            # keeps coverage at 100% lines / functions
npm run verify:exhaustive   # required if you touch the evaluator
npm run verify:crosscheck   # required if you touch the evaluator
npm run verify:short-deck   # required if you touch the evaluator or anything Short Deck
npm run verify:omaha        # required if you touch the evaluator or anything Omaha
npm run bench               # include before/after numbers for performance changes
```

## Guidelines

- No runtime dependencies.
- Hot paths (`scoreHand`, the equity loop) must not allocate.
- Every public function needs TSDoc and tests; correctness claims need a test or a verification script.
- Errors are `HoldemError` with a `code`; add a new code rather than throwing plain `Error`.
- Keep pull requests focused; describe the problem, the change and how you verified it.

## Releases

Maintainers bump `version` in `package.json` and `CHANGELOG.md`, then push a matching tag (`vX.Y.Z`).
The release workflow runs the full verification and stages the package on npm through Trusted Publishing — no npm token is stored anywhere.
Nothing is public until a maintainer approves the staged version on npmjs.com with two-factor authentication.

## Reporting bugs

Open an issue with the cards involved (e.g. `As Kd 7h 7c 2s 9d Td`), what you expected and what you got.
