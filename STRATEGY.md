# BTC Ledger — Strategy

## Idea

Trade the slow trend, not the noise. On the practice window (1–4 Dec 2026,
288 fifteen-minute steps) the 15-minute returns have negative lag-1
autocorrelation (ETH −0.13, SOL −0.16), so a 1-candle momentum bot whipsaws:
in simulation it made 440 trades and finished at 0.788 BTC. A slow trend
filter trades rarely and only when the trend is established.

## Rules (per asset: ETH, SOL, RAY, each quoted in BTC)

- **Indicators:** exponential moving averages of the close, fast 24
  (6 hours) and slow 96 (24 hours), updated on every candle.
- **Warmup:** no trading in the first 96 lines per asset, so the slow EMA
  is meaningful before the first entry.
- **Entry:** when not holding, fast EMA above slow EMA, buy 30% of total
  holdings.
- **Exit:** sell 100% when fast EMA falls below slow EMA, or when the
  close falls 4% below the highest close since entry (trailing stop).
- **Portfolio drawdown guard:** the bot tracks its own equity estimate
  (BTC balance plus positions at their latest closes, fills at the next
  candle's open less the 0.3% fee). If equity falls 5% below its peak, it
  sells every held position and pauses new entries until it is flat, at
  which point the peak resets. On the practice window the guard never
  fired (worst drawdown 1.8%).
- **Fills:** an order is treated as filled only when the asset's next
  line closes exactly 15 minutes later; otherwise it was rejected and
  the position is unchanged. No order is placed on a line whose asset
  already has a pending order.

## Practice result (simulation on the kit's practice candles)

Final 1.050 BTC, worst drawdown 1.8%, score ≈ 1.031, 11 trades in total.
First half score 0.980, second half 1.034 — the most consistent of the
variants tested. Parameters were chosen for few trades and consistency
across both halves, not for the best single number. Practice scores do
not count toward the places; the final window (11–14 Dec 2026) is
recorded after entries close.

## What it does not do

No leverage, no shorting, no prediction of prices, no use of high/low
(they are information only), no network, no randomness, no fitted
per-asset parameters. Every asset uses the same rules.
