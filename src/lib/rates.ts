import { useEffect, useState } from 'react'

const KEY = 'kharcha:rates'
const TTL_MS = 12 * 60 * 60 * 1000
const RATES_URL = 'https://open.er-api.com/v6/latest/USD'

/** Units of each currency per 1 USD. */
export type Rates = {
  fetchedAt: number
  rates: Record<string, number>
}

function readCache(): Rates | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Rates
    return typeof data.fetchedAt === 'number' && data.rates ? data : null
  } catch {
    return null
  }
}

async function fetchRates(): Promise<Rates> {
  const response = await fetch(RATES_URL)
  if (!response.ok) throw new Error('Could not load exchange rates.')
  const data = await response.json()
  if (data.result !== 'success' || typeof data.rates !== 'object') {
    throw new Error('Could not load exchange rates.')
  }
  const rates: Record<string, number> = {}
  for (const [code, value] of Object.entries(data.rates)) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      rates[code] = value
    }
  }
  const fresh = { fetchedAt: Date.now(), rates }
  try {
    localStorage.setItem(KEY, JSON.stringify(fresh))
  } catch {
    // Without the cache, rates load again next time.
  }
  return fresh
}

/**
 * Exchange rates for expenses in other currencies. They load only when
 * needed, are kept for 12 hours, and the last copy is used when offline.
 */
export function useRates(needed: boolean): Rates | null {
  const [rates, setRates] = useState<Rates | null>(readCache)

  useEffect(() => {
    if (!needed) return
    let cancelled = false
    const load = () => {
      const cached = readCache()
      if (cached && Date.now() - cached.fetchedAt < TTL_MS) return
      if (!navigator.onLine) return
      fetchRates()
        .then((fresh) => {
          if (!cancelled) setRates(fresh)
        })
        .catch(() => {})
    }
    load()
    window.addEventListener('online', load)
    return () => {
      cancelled = true
      window.removeEventListener('online', load)
    }
  }, [needed])

  return rates
}
