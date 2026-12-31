import test from 'node:test'
import assert from 'node:assert/strict'
import { computePositions, computeRealizedSummary, assertNoNewOversell } from '../src/lib/positionEngine.js'

let n = 0
const txn = (type, date, extra) => ({
  id: String(++n), symbol: 'X', asset_type: 'stock', transaction_type: type,
  occurred_at: date, created_at: `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}Z`, ...extra,
})
const buy = (d, shares, price, extra) => txn('buy', d, { shares, price_per_share: price, ...extra })
const sell = (d, shares, price, lot_method = 'fifo', extra) => txn('sell', d, { shares, price_per_share: price, lot_method, ...extra })
const split = (d, split_ratio) => txn('split', d, { split_ratio })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`)

test('lot methods classify gains by lot', () => {
  const lots = () => [buy('2024-01-02', 10, 100), buy('2025-06-02', 10, 150), buy('2025-07-01', 10, 120)]
  const run = (m) => computePositions([...lots(), sell('2025-08-01', 10, 160, m)])[0]
  near(run('fifo').realized_pnl_long, 600)
  near(run('lifo').realized_pnl_short, 400)
  near(run('hifo').realized_pnl_short, 100)
  near(run('average_cost').realized_pnl, 366.6666667)
})

test('closed positions stay out of holdings but count in realized totals', () => {
  const t = [buy('2024-01-02', 10, 100), sell('2025-08-01', 10, 160)]
  assert.equal(computePositions(t).length, 0)
  const s = computeRealizedSummary(t)
  near(s.long, 600)
  assert.equal(s.closedCount, 1)
})

test('split keeps total cost and holding period', () => {
  const [p] = computePositions([buy('2024-01-02', 10, 1000), split('2024-06-10', 10)])
  near(p.shares, 100)
  near(p.cost_basis_per_share, 100)
  assert.equal(p.lots[0].buy_date, '2024-01-02')
})

test('split applies before same-day trades', () => {
  const s = computeRealizedSummary([buy('2024-01-02', 10, 1000), sell('2024-06-10', 100, 120), split('2024-06-10', 10)])
  near(s.short, 2000)
  assert.equal(s.oversold.length, 0)
})

test('reverse split', () => {
  const [p] = computePositions([buy('2024-01-02', 30, 1), split('2024-06-10', 1 / 3)])
  near(p.shares, 10)
  near(p.cost_basis_per_share, 3)
})

test('oversell is reported and blocked', () => {
  const held = [buy('2024-01-02', 10, 100)]
  const over = [...held, sell('2025-08-01', 15, 160)]
  near(computeRealizedSummary(over).oversold[0].shares, 5)
  assert.throws(() => assertNoNewOversell(held, over, 'X'), /5 more X shares/)
  assert.doesNotThrow(() => assertNoNewOversell(held, [...held, sell('2025-08-01', 10, 160)], 'X'))
})

test('selling before the buy date is an oversell', () => {
  const held = [buy('2025-01-02', 10, 100)]
  assert.throws(() => assertNoNewOversell(held, [...held, sell('2024-01-02', 5, 90)], 'X'))
})

test('an old oversell does not block unrelated edits', () => {
  const bad = [buy('2024-01-02', 10, 100), sell('2025-08-01', 15, 160)]
  assert.doesNotThrow(() => assertNoNewOversell(bad, bad.map((t) => ({ ...t, notes: 'x' })), 'X'))
})

test('fractional rounding dust is not an oversell', () => {
  const held = [buy('2024-01-02', 0.1, 100), buy('2024-01-03', 0.2, 100)]
  assert.doesNotThrow(() => assertNoNewOversell(held, [...held, sell('2025-08-01', 0.30000001, 160)], 'X'))
})
