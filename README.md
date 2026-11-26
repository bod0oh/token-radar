# Token Radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/bod0oh/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/bod0oh/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

A dashboard that ranks pre-token DeFi protocols by implied launch value, with a farm plan for each one. Built for make.fun's token-radar-01 bounty.

## What it does

It reads a sealed snapshot of the 758 protocols DefiLlama tracks (as of 2026-11-14), finds the ones with no token, and ranks them by what their launch would be worth:

- **The board** covers all 40 watchlist protocols (TVL $50M+, no token) plus 186 pre-token protocols below the floor — 226 rows in all.
- **Implied value (radar-2 model)**: each protocol's TVL times a category multiple, adjusted for 7-day growth, maturity, and chain reach. The category multiple is the median market-cap-to-TVL ratio of the live-token protocols in that category, computed from the snapshot itself — so a DEX is valued like a DEX and a lender like a lender, not by one flat number.
- **Farm plan**: every row carries a 7-step plan (fresh wallet, a category-specific action, weekly activity, a hold period, claiming only from the protocol's own page, a farm log, and watching for the launch announcement).
- **Live-token view**: the 24 largest protocols that already trade, set aside with their real market caps for comparison.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

`main.ts` (Node 22, standard library only) reads the snapshot, writes `board.json` and `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json`. Open `out/dashboard/index.html` in a browser. No network, no build step.

## Files

- `main.ts` — the entrypoint program
- `lib/model.ts` — the radar-2 scoring model (category-calibrated multiples, chain reach, farm plans)
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`)
- `vendor/makefun-board.ts` — the make.fun dossier library (unchanged)
- `screenshots/` — the board, a detail view, and a filtered view
