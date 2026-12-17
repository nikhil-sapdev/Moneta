import {
  DEFAULT_BUCKET_LIMITS,
  DEFAULT_BUDGET_PAISE,
  type BucketLimits,
  type Expense,
} from '../types'
import type { Rates } from './rates'

/** Currencies shown first in pickers. */
const COMMON = [
  'INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD', 'JPY', 'CNY',
  'CHF', 'SAR', 'KRW', 'HKD', 'NZD', 'ZAR', 'BRL', 'MXN', 'THB', 'MYR',
  'IDR', 'PHP', 'PKR', 'BDT', 'LKR', 'NPR', 'SEK', 'NOK', 'DKK', 'PLN',
  'TRY', 'NGN', 'KES', 'EGP', 'QAR', 'KWD', 'BHD', 'OMR', 'RUB',
]

const REGION_CURRENCY: Record<string, string> = {
  IN: 'INR', US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD',
  JP: 'JPY', CN: 'CNY', SG: 'SGD', AE: 'AED', SA: 'SAR', CH: 'CHF',
  BR: 'BRL', MX: 'MXN', ZA: 'ZAR', KR: 'KRW', ID: 'IDR', TH: 'THB',
  MY: 'MYR', PH: 'PHP', PK: 'PKR', BD: 'BDT', LK: 'LKR', NP: 'NPR',
  NG: 'NGN', KE: 'KES', EG: 'EGP', TR: 'TRY', SE: 'SEK', NO: 'NOK',
  DK: 'DKK', PL: 'PLN', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR',
  NL: 'EUR', BE: 'EUR', AT: 'EUR', IE: 'EUR', PT: 'EUR', FI: 'EUR',
  GR: 'EUR',
}

export const LEGACY_CURRENCY = 'INR'

let current = LEGACY_CURRENCY

/** Set while rendering, like the category list, so every view can format. */
export function setDefaultCurrency(code: string): void {
  current = code
}

export function getDefaultCurrency(): string {
  return current
}

let supported: Set<string> | null = null

export function isCurrency(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) return false
  supported ??= new Set([...COMMON, ...Intl.supportedValuesOf('currency')])
  return supported.has(value)
}

/** Currency for a first-time user, guessed from the browser language. */
export function guessCurrency(): string {
  const language = navigator.language || ''
  const region = language.split('-')[1]?.toUpperCase()
  if (region && REGION_CURRENCY[region]) return REGION_CURRENCY[region]
  if (language.toLowerCase().startsWith('hi')) return 'INR'
  return 'USD'
}

const digitsCache = new Map<string, number>()

/** Digits after the decimal point, for example 2 for USD and 0 for JPY. */
export function fractionDigits(currency: string): number {
  let digits = digitsCache.get(currency)
  if (digits === undefined) {
    digits =
      new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
        .maximumFractionDigits ?? 2
    digitsCache.set(currency, digits)
  }
  return digits
}

const formatters = new Map<string, Intl.NumberFormat>()

function formatter(currency: string, digits: number): Intl.NumberFormat {
  const key = `${currency}:${digits}`
  let format = formatters.get(key)
  if (!format) {
    format = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
    formatters.set(key, format)
  }
  return format
}

/** Minor units to text, for example (125050, 'USD') -> "$1,250.50". */
export function formatMoney(minor: number, currency = current): string {
  const digits = fractionDigits(currency)
  const unit = 10 ** digits
  return formatter(currency, minor % unit === 0 ? 0 : digits).format(
    minor / unit,
  )
}

/** "1,250.50", "1.250,50", "$250", "45" -> minor units, or null. */
export function parseAmount(value: string, currency = current): number | null {
  let text = value.replace(/[\s\p{Sc}]/gu, '')
  const comma = text.lastIndexOf(',')
  const dot = text.lastIndexOf('.')
  if (comma > dot) {
    const after = text.length - comma - 1
    text =
      dot === -1 && after === 3
        ? text.replace(/,/g, '')
        : `${text.slice(0, comma).replace(/[.,]/g, '')}.${text.slice(comma + 1)}`
  } else {
    text = text.replace(/,/g, '')
  }
  if (text === '' || !/^\d*\.?\d*$/.test(text)) return null
  const amount = Number(text)
  if (!Number.isFinite(amount) || amount <= 0) return null
  const minor = Math.round(amount * 10 ** fractionDigits(currency))
  return minor > 0 ? minor : null
}

/** Minor units to the plain number shown in an input. */
export function toInputAmount(minor: number, currency = current): string {
  return String(minor / 10 ** fractionDigits(currency))
}

export function currencySymbol(currency: string): string {
  const part = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  })
    .formatToParts(0)
    .find((p) => p.type === 'currency')
  return part?.value ?? currency
}

function currencyName(code: string): string {
  try {
    return new Intl.DisplayNames(undefined, { type: 'currency' }).of(code) ?? ''
  } catch {
    return ''
  }
}

export type CurrencyOption = { code: string; label: string }

/** Currencies for a picker: popular ones first, then the rest. */
export function currencyOptions(): {
  common: CurrencyOption[]
  others: CurrencyOption[]
} {
  const option = (code: string): CurrencyOption => {
    const name = currencyName(code)
    return { code, label: name ? `${code} · ${name}` : code }
  }
  const all = Intl.supportedValuesOf('currency')
  const common = COMMON.filter((code) => isCurrency(code)).map(option)
  const others = all.filter((code) => !COMMON.includes(code)).map(option)
  return { common, others }
}

/** Budget and limits to start with, in a currency's minor units. */
export function defaultBudgetsFor(currency: string): {
  monthlyBudgetPaise: number
  bucketLimits: BucketLimits
} {
  if (currency === 'INR') {
    return {
      monthlyBudgetPaise: DEFAULT_BUDGET_PAISE,
      bucketLimits: { ...DEFAULT_BUCKET_LIMITS },
    }
  }
  const unit = 10 ** fractionDigits(currency)
  return {
    monthlyBudgetPaise: 3000 * unit,
    bucketLimits: { need: 1800 * unit, want: 900 * unit, savings: 300 * unit },
  }
}

/** Re-express a minor-unit amount of one currency in another's minor units. */
export function rescale(minor: number, from: string, to: string): number {
  return Math.round(
    (minor / 10 ** fractionDigits(from)) * 10 ** fractionDigits(to),
  )
}

/** Convert with exchange rates, or return null when a rate is missing. */
export function convertMinor(
  minor: number,
  from: string,
  to: string,
  rates: Rates | null,
): number | null {
  if (from === to) return minor
  const fromRate = rates?.rates[from]
  const toRate = rates?.rates[to]
  if (!fromRate || !toRate) return null
  const major = minor / 10 ** fractionDigits(from)
  return Math.round((major / fromRate) * toRate * 10 ** fractionDigits(to))
}

/** An expense with its amount in the default currency, or null if unknown. */
export type Priced = Expense & { baseMinor: number | null }

export function priceExpenses(
  expenses: Expense[],
  currency: string,
  rates: Rates | null,
): Priced[] {
  return expenses.map((expense) => ({
    ...expense,
    baseMinor: convertMinor(
      expense.amountPaise,
      expense.currency,
      currency,
      rates,
    ),
  }))
}

/** Amount to add to totals. Expenses without a known rate count as zero. */
export function baseOf(expense: Priced): number {
  return expense.baseMinor ?? 0
}
