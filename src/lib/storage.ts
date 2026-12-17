import {
  BUCKETS,
  CATEGORIES,
  DEFAULT_ACCOUNTS,
  DEFAULT_STATE,
  type AppState,
  type Account,
  type AccountType,
  type BucketId,
  type BucketLimits,
  type Category,
  type CategoryId,
  type Expense,
  type RecurringPayment,
  type ThemePreference,
  type Transfer,
} from '../types'
import { MAX_CATEGORY_LABEL } from './categories'
import {
  defaultBudgetsFor,
  formatMoney,
  guessCurrency,
  isCurrency,
  LEGACY_CURRENCY,
} from './currency'

const STORAGE_KEY = 'kharcha:v1'

const BUCKET_IDS = new Set<string>(BUCKETS.map((b) => b.id))
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const COLOR_RE = /^#[0-9a-f]{6}$/i
const ACCOUNT_TYPES = new Set<string>([
  'cash',
  'checking',
  'savings',
  'credit',
  'other',
])

function cleanAccounts(value: unknown, fallbackCurrency: string): Account[] {
  const accounts: Account[] = []
  const seen = new Set<string>()
  for (const raw of Array.isArray(value) ? value : []) {
    if (typeof raw !== 'object' || raw === null) continue
    const item = raw as Record<string, unknown>
    const id = typeof item.id === 'string' ? item.id.trim() : ''
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 40) : ''
    const type = String(item.type)
    const balance = Number(item.balancePaise)
    if (!id || !name || seen.has(id) || !ACCOUNT_TYPES.has(type)) continue
    seen.add(id)
    accounts.push({
      id,
      name,
      type: type as AccountType,
      balancePaise:
        Number.isFinite(balance) && balance >= 0 ? Math.round(balance) : 0,
      currency: isCurrency(item.currency) ? item.currency : fallbackCurrency,
    })
  }
  return accounts.length > 0
    ? accounts
    : DEFAULT_ACCOUNTS.map((account) => ({ ...account, currency: fallbackCurrency }))
}

function cleanCategory(value: unknown): Category | null {
  if (typeof value !== 'object' || value === null) return null
  const item = value as Record<string, unknown>
  const id = typeof item.id === 'string' ? item.id.trim() : ''
  const label =
    typeof item.label === 'string'
      ? item.label.trim().slice(0, MAX_CATEGORY_LABEL)
      : ''
  if (id === '' || label === '') return null
  return {
    id,
    label,
    emoji:
      typeof item.emoji === 'string' && item.emoji.trim() !== ''
        ? item.emoji.trim().slice(0, 8)
        : '🏷️',
    color: COLOR_RE.test(String(item.color)) ? String(item.color) : '#7a7f74',
  }
}

/**
 * Keep the saved categories as they are, because the user can rename and
 * delete them. Data with no categories gets the defaults.
 */
function cleanCategories(value: unknown): Category[] {
  const list: Category[] = []
  const seen = new Set<string>()
  for (const item of Array.isArray(value) ? value : []) {
    const category = cleanCategory(item)
    if (!category || seen.has(category.id)) continue
    seen.add(category.id)
    list.push(category)
  }
  return list.length > 0 ? list : [...CATEGORIES]
}

function cleanTransfers(
  value: unknown,
  accountIds: Set<string>,
  fallbackCurrency: string,
): Transfer[] {
  const transfers: Transfer[] = []
  const seen = new Set<string>()
  for (const raw of Array.isArray(value) ? value : []) {
    if (typeof raw !== 'object' || raw === null) continue
    const item = raw as Record<string, unknown>
    const id = typeof item.id === 'string' ? item.id.trim() : ''
    const amount = Number(item.amountPaise)
    const from = String(item.fromAccountId)
    const to = String(item.toAccountId)
    const date = typeof item.date === 'string' ? item.date : ''
    if (
      !id || seen.has(id) ||
      !Number.isFinite(amount) || amount <= 0 ||
      !accountIds.has(from) || !accountIds.has(to) || from === to ||
      !DATE_RE.test(date)
    ) continue
    seen.add(id)
    transfers.push({
      id,
      amountPaise: Math.round(amount),
      currency: isCurrency(item.currency) ? item.currency : fallbackCurrency,
      fromAccountId: from,
      toAccountId: to,
      date,
      note: typeof item.note === 'string' ? item.note.slice(0, 120) : '',
      createdAt:
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : Date.now(),
      ...(typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
        ? { updatedAt: item.updatedAt }
        : {}),
    })
  }
  return transfers
}

function cleanRecurringPayments(
  value: unknown,
  categoryIds: Set<string>,
  fallbackCategoryId: CategoryId,
  accountIds: Set<string>,
  fallbackAccountId: string,
  fallbackCurrency: string,
): RecurringPayment[] {
  const payments: RecurringPayment[] = []
  const seen = new Set<string>()
  for (const raw of Array.isArray(value) ? value : []) {
    if (typeof raw !== 'object' || raw === null) continue
    const item = raw as Record<string, unknown>
    const id = typeof item.id === 'string' ? item.id.trim() : ''
    const name =
      typeof item.name === 'string' ? item.name.trim().slice(0, 80) : ''
    const amount = Number(item.amountPaise)
    const startDate = typeof item.startDate === 'string' ? item.startDate : ''
    const endDate =
      typeof item.endDate === 'string' && DATE_RE.test(item.endDate)
        ? item.endDate
        : null
    if (
      !id || !name || seen.has(id) ||
      !Number.isFinite(amount) || amount <= 0 ||
      !DATE_RE.test(startDate) || (endDate !== null && endDate < startDate)
    ) continue
    seen.add(id)
    const category = categoryIds.has(String(item.category))
      ? String(item.category)
      : fallbackCategoryId
    const bucket = (
      BUCKET_IDS.has(String(item.bucket)) ? item.bucket : 'need'
    ) as BucketId
    payments.push({
      id,
      kind: item.kind === 'income' ? 'income' : 'expense',
      name,
      amountPaise: Math.round(amount),
      currency: isCurrency(item.currency) ? item.currency : fallbackCurrency,
      accountId: accountIds.has(String(item.accountId))
        ? String(item.accountId)
        : fallbackAccountId,
      category,
      bucket,
      startDate,
      endDate,
      createdAt:
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : Date.now(),
      ...(typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
        ? { updatedAt: item.updatedAt }
        : {}),
    })
  }
  return payments
}

function cleanExpense(
  value: unknown,
  categoryIds: Set<string>,
  fallbackId: CategoryId,
  fallbackCurrency: string,
  accountIds: Set<string>,
  fallbackAccountId: string,
): Expense | null {
  if (typeof value !== 'object' || value === null) return null
  const item = value as Record<string, unknown>
  const amount = Number(item.amountPaise)
  const date = typeof item.date === 'string' ? item.date : ''
  if (!Number.isFinite(amount) || amount <= 0) return null
  if (!DATE_RE.test(date)) return null
  const category = (
    categoryIds.has(String(item.category)) ? item.category : fallbackId
  ) as CategoryId
  const bucket = (
    BUCKET_IDS.has(String(item.bucket)) ? item.bucket : 'need'
  ) as BucketId
  return {
    id:
      typeof item.id === 'string' && item.id !== ''
        ? item.id
        : crypto.randomUUID(),
    kind: item.kind === 'income' ? 'income' : 'expense',
    amountPaise: Math.round(amount),
    currency: isCurrency(item.currency) ? item.currency : fallbackCurrency,
    accountId: accountIds.has(String(item.accountId))
      ? String(item.accountId)
      : fallbackAccountId,
    category,
    bucket,
    date,
    note: typeof item.note === 'string' ? item.note.slice(0, 200) : '',
    createdAt:
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
        ? item.createdAt
        : Date.now(),
    ...(typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
      ? { updatedAt: item.updatedAt }
      : {}),
  }
}

/** Check one expense that came from the cloud. Any category id is kept. */
export function parseExpense(value: unknown): Expense | null {
  const category =
    typeof value === 'object' && value !== null
      ? String((value as Record<string, unknown>).category)
      : ''
  const accountId =
    typeof value === 'object' && value !== null &&
    typeof (value as Record<string, unknown>).accountId === 'string'
      ? String((value as Record<string, unknown>).accountId)
      : 'cash'
  return cleanExpense(
    value,
    new Set([category]),
    category,
    LEGACY_CURRENCY,
    new Set([accountId]),
    accountId,
  )
}

/** Check imported or stored data. Returns null when it is not usable. */
export function normalizeState(value: unknown): AppState | null {
  if (typeof value !== 'object' || value === null) return null
  const data = value as Record<string, unknown>
  if (!Array.isArray(data.expenses)) return null
  const baseCategories = cleanCategories(data.categories)
  const incomeCategoriesSeeded = data.incomeCategoriesSeeded === true
  const categories = incomeCategoriesSeeded
    ? baseCategories
    : [
        ...baseCategories,
        ...CATEGORIES.filter(
          (category) =>
            ['salary', 'freelance', 'investment', 'refund', 'gift-income'].includes(
              category.id,
            ) && !baseCategories.some((item) => item.id === category.id),
        ),
      ]
  const categoryIds = new Set<string>(categories.map((c) => c.id))
  const fallbackId = categories[0].id
  // Data saved before multi-currency support was all in rupees.
  const defaultCurrency = isCurrency(data.defaultCurrency)
    ? data.defaultCurrency
    : LEGACY_CURRENCY
  const accounts = cleanAccounts(data.accounts, defaultCurrency)
  const accountIds = new Set(accounts.map((account) => account.id))
  const defaults = defaultBudgetsFor(defaultCurrency)
  const recurringPayments = cleanRecurringPayments(
    data.recurringPayments,
    categoryIds,
    fallbackId,
    accountIds,
    accounts[0].id,
    defaultCurrency,
  )
  const transfers = cleanTransfers(
    data.transfers,
    accountIds,
    defaultCurrency,
  )
  const theme: ThemePreference =
    data.theme === 'light' || data.theme === 'dark' || data.theme === 'system'
      ? data.theme
      : 'system'
  const expenses = data.expenses
    .map((e) => cleanExpense(
      e,
      categoryIds,
      fallbackId,
      defaultCurrency,
      accountIds,
      accounts[0].id,
    ))
    .filter((e): e is Expense => e !== null)
  const budget = Number(data.monthlyBudgetPaise)
  const rawLimits =
    typeof data.bucketLimits === 'object' && data.bucketLimits !== null
      ? (data.bucketLimits as Record<string, unknown>)
      : {}
  const bucketLimits = { ...defaults.bucketLimits } as BucketLimits
  for (const bucket of BUCKETS) {
    const value = Number(rawLimits[bucket.id])
    if (Number.isFinite(value) && value > 0) {
      bucketLimits[bucket.id] = Math.round(value)
    }
  }
  return {
    version: 1,
    expenses,
    categories,
    accounts,
    recurringPayments,
    transfers,
    incomeCategoriesSeeded: true,
    theme,
    defaultCurrency,
    bucketLimits,
    monthlyBudgetPaise:
      Number.isFinite(budget) && budget > 0
        ? Math.round(budget)
        : defaults.monthlyBudgetPaise,
  }
}

/** First run: pick a currency from the browser language and matching limits. */
function newUserState(): AppState {
  const defaultCurrency = guessCurrency()
  return {
    ...DEFAULT_STATE,
    defaultCurrency,
    accounts: DEFAULT_ACCOUNTS.map((account) => ({
      ...account,
      currency: defaultCurrency,
    })),
    ...defaultBudgetsFor(defaultCurrency),
  }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return newUserState()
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
    app: 'moneta',
    exportedAt: new Date().toISOString(),
    defaultCurrency: state.defaultCurrency,
    monthlyBudgetPaise: state.monthlyBudgetPaise,
    bucketLimits: state.bucketLimits,
    categories: state.categories,
    accounts: state.accounts,
    recurringPayments: state.recurringPayments,
    transfers: state.transfers,
    incomeCategoriesSeeded: state.incomeCategoriesSeeded,
    theme: state.theme,
    expenses: state.expenses,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `moneta-backup-${new Date().toISOString().slice(0, 10)}.json`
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
    ? `${formatMoney(left)} left`
    : `${formatMoney(-left)} over budget`
}
