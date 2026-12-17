/** A category id is a string, so the user can add their own categories. */
export type CategoryId = string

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
  { id: 'salary', label: 'Salary', emoji: '💼', color: '#21875d' },
  { id: 'freelance', label: 'Freelance', emoji: '🧑‍💻', color: '#367bb5' },
  { id: 'investment', label: 'Investments', emoji: '📈', color: '#5b8f4e' },
  { id: 'refund', label: 'Refund', emoji: '↩️', color: '#8a65b7' },
  { id: 'gift-income', label: 'Gifts received', emoji: '🎁', color: '#c06b7b' },
]

export type TransactionKind = 'expense' | 'income'

export type ThemePreference = 'system' | 'light' | 'dark'

export type AccountType = 'cash' | 'checking' | 'savings' | 'credit' | 'other'

export type Account = {
  id: string
  name: string
  type: AccountType
  /** Starting balance in this account's currency; credit cards store the amount owed. */
  balancePaise: number
  currency: string
}

export const ACCOUNT_TYPES: { id: AccountType; label: string; icon: string }[] = [
  { id: 'cash', label: 'Cash & wallet', icon: '💵' },
  { id: 'checking', label: 'Current account', icon: '🏦' },
  { id: 'savings', label: 'Savings account', icon: '🐖' },
  { id: 'credit', label: 'Credit card', icon: '💳' },
  { id: 'other', label: 'Other account', icon: '🧾' },
]

export const DEFAULT_ACCOUNTS: Account[] = [
  { id: 'cash', name: 'Cash & wallet', type: 'cash', balancePaise: 0, currency: 'INR' },
]

export function accountTypeOf(id: AccountType) {
  return ACCOUNT_TYPES.find((item) => item.id === id) ?? ACCOUNT_TYPES[4]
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
  kind: TransactionKind
  /** Amount in the minor units of `currency`, for example paise or cents. */
  amountPaise: number
  /** ISO 4217 code, for example "INR" or "USD". */
  currency: string
  accountId: string
  category: CategoryId
  bucket: BucketId
  /** YYYY-MM-DD */
  date: string
  note: string
  createdAt: number
  /** Last edit time. Cloud sync uses it to pick the newer copy. */
  updatedAt?: number
  /** Set on virtual rows generated from a recurring payment. */
  recurringPaymentId?: string
}

export type RecurringPayment = {
  id: string
  kind: TransactionKind
  name: string
  /** Amount in the minor units of `currency`. */
  amountPaise: number
  currency: string
  accountId: string
  category: CategoryId
  bucket: BucketId
  /** YYYY-MM-DD, paid monthly on this day until endDate. */
  startDate: string
  endDate: string | null
  createdAt: number
  updatedAt?: number
}

export type Transfer = {
  id: string
  amountPaise: number
  currency: string
  fromAccountId: string
  toAccountId: string
  date: string
  note: string
  createdAt: number
  updatedAt?: number
}

export type AppState = {
  version: 1
  expenses: Expense[]
  /** Default categories plus the ones the user added. */
  categories: Category[]
  /** Places expenses belong to, such as a bank account or credit card. */
  accounts: Account[]
  recurringPayments: RecurringPayment[]
  transfers: Transfer[]
  incomeCategoriesSeeded: boolean
  theme: ThemePreference
  /** Currency for new expenses. Budget and limits are in this currency. */
  defaultCurrency: string
  monthlyBudgetPaise: number
  bucketLimits: BucketLimits
}

export const DEFAULT_BUDGET_PAISE = 3_000_000 // ₹30,000

export const DEFAULT_STATE: AppState = {
  version: 1,
  expenses: [],
  categories: CATEGORIES,
  accounts: DEFAULT_ACCOUNTS,
  recurringPayments: [],
  transfers: [],
  incomeCategoriesSeeded: true,
  theme: 'system',
  defaultCurrency: 'INR',
  monthlyBudgetPaise: DEFAULT_BUDGET_PAISE,
  bucketLimits: DEFAULT_BUCKET_LIMITS,
}
