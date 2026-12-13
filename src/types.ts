export type CategoryId =
  | 'food'
  | 'travel'
  | 'bills'
  | 'shopping'
  | 'health'
  | 'fun'
  | 'other'

export type Category = {
  id: CategoryId
  label: string
  emoji: string
  color: string
}

export const CATEGORIES: Category[] = [
  { id: 'food', label: 'Food', emoji: '🍛', color: '#e07a3f' },
  { id: 'travel', label: 'Travel', emoji: '🚌', color: '#3f86e0' },
  { id: 'bills', label: 'Bills', emoji: '🧾', color: '#8a63d2' },
  { id: 'shopping', label: 'Shopping', emoji: '🛍️', color: '#d24a86' },
  { id: 'health', label: 'Health', emoji: '💊', color: '#2f9e6e' },
  { id: 'fun', label: 'Fun', emoji: '🎬', color: '#d2a02f' },
  { id: 'other', label: 'Other', emoji: '📦', color: '#7a7f74' },
]

export function categoryOf(id: CategoryId): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1]
}

export type BucketId = 'need' | 'want' | 'savings'

export type Bucket = { id: BucketId; label: string; color: string }

export const BUCKETS: Bucket[] = [
  { id: 'need', label: 'Need', color: '#3f86e0' },
  { id: 'want', label: 'Want', color: '#d2a02f' },
  { id: 'savings', label: 'Savings', color: '#2f9e6e' },
]

export function bucketOf(id: BucketId): Bucket {
  return BUCKETS.find((b) => b.id === id) ?? BUCKETS[0]
}

export type BucketLimits = Record<BucketId, number>

export const DEFAULT_BUCKET_LIMITS: BucketLimits = {
  need: 1_800_000, // ₹18,000
  want: 900_000, // ₹9,000
  savings: 300_000, // ₹3,000
}

export type Expense = {
  id: string
  amountPaise: number
  category: CategoryId
  bucket: BucketId
  /** YYYY-MM-DD */
  date: string
  note: string
  createdAt: number
}

export type AppState = {
  version: 1
  expenses: Expense[]
  monthlyBudgetPaise: number
  bucketLimits: BucketLimits
}

export const DEFAULT_BUDGET_PAISE = 3_000_000 // ₹30,000

export const DEFAULT_STATE: AppState = {
  version: 1,
  expenses: [],
  monthlyBudgetPaise: DEFAULT_BUDGET_PAISE,
  bucketLimits: DEFAULT_BUCKET_LIMITS,
}
