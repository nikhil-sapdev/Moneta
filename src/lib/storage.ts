import {
  BUCKETS,
  CATEGORIES,
  DEFAULT_BUCKET_LIMITS,
  DEFAULT_STATE,
  type AppState,
  type BucketId,
  type BucketLimits,
  type CategoryId,
  type Expense,
} from '../types'
import { formatINR } from './format'

const STORAGE_KEY = 'kharcha:v1'

const CATEGORY_IDS = new Set<string>(CATEGORIES.map((c) => c.id))
const BUCKET_IDS = new Set<string>(BUCKETS.map((b) => b.id))
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function cleanExpense(value: unknown): Expense | null {
  if (typeof value !== 'object' || value === null) return null
  const item = value as Record<string, unknown>
  const amount = Number(item.amountPaise)
  const date = typeof item.date === 'string' ? item.date : ''
  if (!Number.isFinite(amount) || amount <= 0) return null
  if (!DATE_RE.test(date)) return null
  const category = (
    CATEGORY_IDS.has(String(item.category)) ? item.category : 'other'
  ) as CategoryId
  const bucket = (
    BUCKET_IDS.has(String(item.bucket)) ? item.bucket : 'need'
  ) as BucketId
  return {
    id:
      typeof item.id === 'string' && item.id !== ''
        ? item.id
        : crypto.randomUUID(),
    amountPaise: Math.round(amount),
    category,
    bucket,
    date,
    note: typeof item.note === 'string' ? item.note.slice(0, 200) : '',
    createdAt:
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
        ? item.createdAt
        : Date.now(),
  }
}

/** Check imported or stored data. Returns null when it is not usable. */
export function normalizeState(value: unknown): AppState | null {
  if (typeof value !== 'object' || value === null) return null
  const data = value as Record<string, unknown>
  if (!Array.isArray(data.expenses)) return null
  const expenses = data.expenses
    .map(cleanExpense)
    .filter((e): e is Expense => e !== null)
  const budget = Number(data.monthlyBudgetPaise)
  const rawLimits =
    typeof data.bucketLimits === 'object' && data.bucketLimits !== null
      ? (data.bucketLimits as Record<string, unknown>)
      : {}
  const bucketLimits = { ...DEFAULT_BUCKET_LIMITS } as BucketLimits
  for (const bucket of BUCKETS) {
    const value = Number(rawLimits[bucket.id])
    if (Number.isFinite(value) && value > 0) {
      bucketLimits[bucket.id] = Math.round(value)
    }
  }
  return {
    version: 1,
    expenses,
    bucketLimits,
    monthlyBudgetPaise:
      Number.isFinite(budget) && budget > 0
        ? Math.round(budget)
        : DEFAULT_STATE.monthlyBudgetPaise,
  }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_STATE
    return normalizeState(JSON.parse(raw)) ?? DEFAULT_STATE
  } catch {
    return DEFAULT_STATE
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage can be full or blocked. The app keeps working in memory.
  }
}

export function exportState(state: AppState): void {
  const payload = {
    app: 'kharcha',
    exportedAt: new Date().toISOString(),
    monthlyBudgetPaise: state.monthlyBudgetPaise,
    bucketLimits: state.bucketLimits,
    expenses: state.expenses,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `kharcha-backup-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function budgetSummary(
  spentPaise: number,
  budgetPaise: number,
): string {
  const left = budgetPaise - spentPaise
  return left >= 0
    ? `${formatINR(left)} left`
    : `${formatINR(-left)} over budget`
}
