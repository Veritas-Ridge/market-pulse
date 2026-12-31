import test from 'node:test'
import assert from 'node:assert/strict'
import { netHoldings } from '../supabase/functions/_shared/holdings.ts'

const t = (transaction_type, occurred_at, extra) => ({ symbol: 'X', transaction_type, occurred_at, ...extra })

test('a position is still held after a split and partial sale', () => {
  const net = netHoldings([
    t('sell', '2024-07-01', { shares: 50 }),
    t('buy', '2024-01-02', { shares: 10 }),
    t('split', '2024-06-10', { split_ratio: 10 }),
  ])
  assert.equal(net.get('X').shares, 50)
})

test('a full sale leaves nothing held', () => {
  assert.equal(netHoldings([t('buy', '2024-01-02', { shares: 10 }), t('sell', '2024-07-01', { shares: 10 })]).get('X').shares, 0)
})
