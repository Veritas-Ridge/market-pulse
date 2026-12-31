// Shared daily quote. Day change is close vs PRIOR close, so overnight gaps
// count, and asOf is the trading date of the bar, not the time of the request.

export interface DailyBar { t: number; o: number; h: number; l: number; c: number; v: number }

export interface DailyQuote {
  price: number
  open: number
  high: number
  low: number
  volume: number
  previousClose: number | null
  change: number | null
  changePercent: number | null
  asOf: string // YYYY-MM-DD
}

const round2 = (n: number) => Math.round(n * 100) / 100
const ymd = (d: Date) => d.toISOString().split('T')[0]

// `bars` must be newest first.
export function quoteFromBars(bars: DailyBar[]): DailyQuote | null {
  if (!bars || bars.length === 0) return null
  const [last, prior] = bars
  const previousClose = prior?.c > 0 ? prior.c : null
  const change = previousClose != null ? last.c - previousClose : null
  return {
    price: last.c,
    open: last.o,
    high: last.h,
    low: last.l,
    volume: last.v,
    previousClose,
    change: change != null ? round2(change) : null,
    changePercent: change != null ? round2((change / previousClose!) * 100) : null,
    // Daily bars are stamped at midnight Eastern, which is the same UTC date.
    asOf: ymd(new Date(last.t)),
  }
}

export async function fetchDailyQuote(apiKey: string, symbol: string): Promise<DailyQuote | null> {
  try {
    const to = new Date()
    const from = new Date(to.getTime() - 14 * 24 * 60 * 60 * 1000) // spans long holiday weekends
    const url = `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/1/day/${ymd(from)}/${ymd(to)}?adjusted=true&sort=desc&limit=50&apiKey=${apiKey}`
    const res = await fetch(url)
    if (!res.ok) {
      console.warn(`[quote] ${symbol}: ${res.status}`)
      return null
    }
    const data = await res.json()
    return quoteFromBars(data.results || [])
  } catch {
    console.warn(`[quote] ${symbol}: request failed`)
    return null
  }
}
