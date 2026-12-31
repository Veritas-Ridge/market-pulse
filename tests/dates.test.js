import test from 'node:test'
import assert from 'node:assert/strict'
import { formatDay, localToday } from '../src/lib/utils.js'

process.env.TZ = 'America/Phoenix'

test('date-only values keep their calendar day', () => {
  assert.equal(formatDay('2024-01-02'), 'Jan 2, 2024')
  assert.equal(formatDay(null), '--')
})

test('today is the local day after 5pm in Arizona', () => {
  assert.equal(localToday(new Date('2027-01-01T01:30:00Z')), '2026-12-31')
})
