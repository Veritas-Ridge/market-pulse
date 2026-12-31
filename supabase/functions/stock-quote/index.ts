// Supabase Edge Function: stock-quote
// Runtime: Deno
//
// Fetches the latest daily bar per ticker from Polygon.io (Massive). Not real time:
// asOf on each quote is the trading date the price belongs to.
// API key lives server-side as a Supabase secret.
//
// Secrets required: MASSIVE_API_KEY
//
// POST /functions/v1/stock-quote
// Body: { symbols: ["AAPL", "MSFT", ...] }
// Response: { quotes: { AAPL: {...}, MSFT: {...} } }

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { fetchDailyQuote, type DailyQuote } from '../_shared/quote.ts'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface QuoteResult extends DailyQuote {
  symbol: string
}

// One daily-bars call per ticker, same request count as before.
async function fetchQuotes(
  apiKey: string,
  symbols: string[],
): Promise<Record<string, QuoteResult>> {
  const quotes: Record<string, QuoteResult> = {}
  await Promise.all(symbols.map(async (s) => {
    const symbol = String(s).toUpperCase()
    const quote = await fetchDailyQuote(apiKey, symbol)
    if (quote) quotes[symbol] = { symbol, ...quote }
  }))
  return quotes
}

// --- Company name lookup ---
async function lookupTicker(
  apiKey: string,
  symbol: string,
): Promise<{ name: string; exchange: string } | null> {
  try {
    const url = `https://api.polygon.io/v3/reference/tickers/${symbol.toUpperCase()}?apiKey=${apiKey}`
    const res = await fetch(url)
    if (!res.ok) return null
    const data = await res.json()
    if (!data.results) return null
    return {
      name: data.results.name || symbol,
      exchange: data.results.primary_exchange || '',
    }
  } catch {
    return null
  }
}

serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    })
  }

  const apiKey = Deno.env.get('MASSIVE_API_KEY')
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'MASSIVE_API_KEY not configured' }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    )
  }

  let body: { symbols?: string[]; lookup?: string }
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    })
  }

  try {
    // Lookup mode: get company name + exchange for a single ticker
    if (body.lookup) {
      const info = await lookupTicker(apiKey, body.lookup)
      if (!info) {
        return new Response(
          JSON.stringify({ error: `Ticker not found: ${body.lookup}` }),
          { status: 404, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
        )
      }
      // Also get the current price
      const quotes = await fetchQuotes(apiKey, [body.lookup])
      const quote = quotes[body.lookup.toUpperCase()] || null
      return new Response(
        JSON.stringify({ ...info, quote }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      )
    }

    // Quotes mode: get prices for multiple tickers
    const symbols = body.symbols || []
    if (!Array.isArray(symbols) || symbols.length === 0) {
      return new Response(
        JSON.stringify({ error: 'symbols array is required' }),
        { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      )
    }

    // Cap at 20 to stay within rate limits
    const capped = symbols.slice(0, 20)
    const quotes = await fetchQuotes(apiKey, capped)
    return new Response(
      JSON.stringify({ quotes }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    console.error('[stock-quote] failed:', err)
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unknown error',
      }),
      { status: 502, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    )
  }
})