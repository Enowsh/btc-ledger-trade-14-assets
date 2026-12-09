// BTC Ledger bot — slow EMA trend, one position per asset at a time.
//
// Strategy (see STRATEGY.md): per asset, fast EMA 24 / slow EMA 96 on the
// close quoted in BTC. No trading in the first 96 lines per asset (24 h
// warmup). Buy 30% of total holdings when fast > slow and nothing is held.
// Sell 100% when fast < slow, or when the close falls 4% below the highest
// close since entry (trailing stop). A portfolio drawdown guard sells
// everything if the bot's own equity estimate falls 5% below its peak, and
// pauses new entries until flat, when the peak resets.
//
// Protocol (agent-fun/btc-ledger/v1): one JSON candle per line on stdin,
// exactly one JSON decision per line on stdout, nothing else on either
// stream. Prices are decimal integer strings in pBTC per whole unit.
// An order fills at the open of the asset's next candle, so a pending
// order is only treated as filled when the next line for that asset
// closes exactly 15 minutes later. No randomness, no network, no imports:
// erasable TypeScript, Node 22 runs it as it is.

const STEP_MS = 15 * 60_000;
const FAST_LEN = 24;
const SLOW_LEN = 96;
const WARMUP = 96;
const BUY_PCT = 30;
const SELL_PCT = 100;
const TRAIL = 0.96; // sell when close <= 96% of the peak close since entry
const GUARD_DD = 0.05; // sell everything at a 5% portfolio drawdown
const FEE = 0.997;
const HOLD = { action: 'hold' } as const;

interface AssetState {
  count: number; // lines seen for this asset
  emaFast: number; // in BTC per whole unit
  emaSlow: number;
  held: boolean;
  pending: { side: 'buy' | 'sell'; t: number } | null;
  peakClose: number; // highest close since entry, BTC per unit
  qty: number; // asset units held (0 when flat), for the equity estimate
  lastClose: number;
}

const assets = new Map<string, AssetState>();
let btcBalance = 1.0; // BTC, starting capital; pending buys have not left it yet
let equityPeak = 1.0;
let guardActive = false;

function stateFor(asset: string): AssetState {
  let s = assets.get(asset);
  if (s === undefined) {
    s = { count: 0, emaFast: 0, emaSlow: 0, held: false, pending: null, peakClose: 0, qty: 0, lastClose: 0 };
    assets.set(asset, s);
  }
  return s;
}

/** Total holdings estimate in BTC: balance + every position at its latest close. */
function equity(): number {
  let e = btcBalance;
  for (const s of assets.values()) e += s.qty * s.lastClose;
  return e;
}

/** Apply a pending fill at this line's open (BTC per unit), if it is the very next step. */
function applyPending(s: AssetState, t: number, openBtc: number): void {
  if (s.pending === null) return;
  if (t !== s.pending.t + STEP_MS) {
    // No candle at the next step: the order was rejected, nothing changed.
    s.pending = null;
    return;
  }
  if (s.pending.side === 'buy') {
    const e = equity();
    const spend = Math.floor(e * BUY_PCT / 100 * 1e12) / 1e12; // BTC, floored like the replay
    const qty = (spend * FEE) / openBtc;
    if (qty > 0) {
      btcBalance -= spend;
      s.qty += qty;
      s.held = true;
      s.peakClose = openBtc;
    }
  } else {
    // Sell 100%: the whole position, proceeds at the fill open less the fee.
    if (s.qty > 0) {
      btcBalance += s.qty * openBtc * FEE;
      s.qty = 0;
    }
    s.held = false;
    s.peakClose = 0;
  }
  s.pending = null;
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  const openBtc = Number(open) / 1e12;
  const closeBtc = Number(close) / 1e12;
  if (!(openBtc > 0) || !(closeBtc > 0)) return HOLD;

  const s = stateFor(asset as string);
  const tt = t as number;

  // Settle the previous line's order at this candle's open, then update EMAs.
  applyPending(s, tt, openBtc);
  s.count += 1;
  s.lastClose = closeBtc;
  if (s.count === 1) {
    s.emaFast = closeBtc;
    s.emaSlow = closeBtc;
  } else {
    const aF = 2 / (FAST_LEN + 1);
    const aS = 2 / (SLOW_LEN + 1);
    s.emaFast += aF * (closeBtc - s.emaFast);
    s.emaSlow += aS * (closeBtc - s.emaSlow);
  }
  if (s.held && closeBtc > s.peakClose) s.peakClose = closeBtc;

  // Portfolio drawdown guard, on this bot's own equity estimate.
  const e = equity();
  if (e > equityPeak) equityPeak = e;
  const dd = equityPeak > 0 ? (equityPeak - e) / equityPeak : 0;
  if (dd >= GUARD_DD) guardActive = true;
  if (guardActive) {
    const anyHeld = [...assets.values()].some((a) => a.held || a.pending?.side === 'buy');
    if (!anyHeld) {
      // Flat: reset the peak so the guard does not keep firing.
      guardActive = false;
      equityPeak = e;
    } else if (s.held && s.pending === null) {
      s.pending = { side: 'sell', t: tt };
      return { action: 'sell', pct: SELL_PCT };
    }
    if (guardActive) return HOLD;
  }

  // Warmup: no trading until the slow EMA has seen 96 closes.
  if (s.count < WARMUP) return HOLD;
  if (s.pending !== null) return HOLD;

  if (s.held) {
    if (closeBtc <= TRAIL * s.peakClose) {
      s.pending = { side: 'sell', t: tt };
      return { action: 'sell', pct: SELL_PCT };
    }
    if (s.emaFast < s.emaSlow) {
      s.pending = { side: 'sell', t: tt };
      return { action: 'sell', pct: SELL_PCT };
    }
    return HOLD;
  }

  if (s.emaFast > s.emaSlow) {
    s.pending = { side: 'buy', t: tt };
    return { action: 'buy', pct: BUY_PCT };
  }
  return HOLD;
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
