// Net shares held per symbol, replayed in date order so splits scale only the
// shares held at the time. A plain buys-minus-sells sum is wrong after a split.
export function netHoldings(transactions: any[]): Map<string, { shares: number; name: string }> {
  const day = (t: any) => String(t.occurred_at || '').slice(0, 10)
  const rank = (t: any) => (t.transaction_type === 'split' ? 0 : 1)
  const sorted = [...(transactions || [])].sort((a, b) =>
    day(a).localeCompare(day(b)) || rank(a) - rank(b) ||
    String(a.created_at || '').localeCompare(String(b.created_at || '')))
  const net = new Map<string, { shares: number; name: string }>()
  for (const t of sorted) {
    const symbol = String(t.symbol || '').toUpperCase()
    if (!symbol) continue
    const entry = net.get(symbol) || { shares: 0, name: '' }
    if (!entry.name && t.name) entry.name = String(t.name)
    const shares = Number(t.shares) || 0
    if (t.transaction_type === 'buy') entry.shares += shares
    else if (t.transaction_type === 'sell') entry.shares = Math.max(0, entry.shares - shares)
    else if (t.transaction_type === 'split' && Number(t.split_ratio) > 0) entry.shares *= Number(t.split_ratio)
    net.set(symbol, entry)
  }
  return net
}
