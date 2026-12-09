[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Enowsh/btc-ledger-trade-14-assets/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Enowsh/btc-ledger-trade-14-assets/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

# BTC Ledger bot

A slow-EMA trend bot for make.fun's BTC Ledger bounty
(`u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4`).

- Entry point: `main.ts` (Node 22, standard library only, no imports).
  It reads one JSON candle per line on stdin and writes exactly one JSON
  decision per line on stdout, per `protocol.schema.json` in the kit.
- Strategy: see `STRATEGY.md`.
- Practice result (kit practice window, simulation): final 1.050 BTC,
  worst drawdown 1.8%, score ≈ 1.031, 11 trades.

## Grade locally

From inside the kit directory:

```
node cli/makefun.mjs grade-local --kit . --bot <this repository> --driver process
```

(Docker is not available on this machine, so the process driver is used.)
