import test from 'node:test'
import assert from 'node:assert/strict'
import { quoteFromBars } from '../supabase/functions/_shared/quote.ts'

const bar = (date, o, c) => ({ t: Date.parse(`${date}T05:00:00Z`), o, h: 120, l: 90, c, v: 1 })

test('day change includes the overnight gap', () => {
  // Closed 100, gapped down to 90, finished 95: down 5%, though up on the session.
  const q = quoteFromBars([bar('2026-12-30', 90, 95), bar('2026-12-29', 101, 100)])
  assert.equal(q.change, -5)
  assert.equal(q.changePercent, -5)
  assert.equal(q.asOf, '2026-12-30')
})

test('missing prior bar gives no change rather than a wrong one', () => {
  const q = quoteFromBars([bar('2026-12-30', 90, 95)])
  assert.equal(q.price, 95)
  assert.equal(q.change, null)
  assert.equal(quoteFromBars([]), null)
})
