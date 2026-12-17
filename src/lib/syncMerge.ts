import { normalizeState } from './storage'
import type {
  Account,
  AppState,
  BucketLimits,
  Category,
  Expense,
  RecurringPayment,
  ThemePreference,
  Transfer,
} from '../types'

/** The app settings that sync as one unit. */
export type Settings = {
  defaultCurrency: string
  monthlyBudgetPaise: number
  bucketLimits: BucketLimits
  categories: Category[]
  accounts: Account[]
  recurringPayments: RecurringPayment[]
  transfers: Transfer[]
  incomeCategoriesSeeded: boolean
  theme: ThemePreference
}

/** An expense or a deletion marker, as stored in the cloud. */
export type RemoteExpense = {
  id: string
  updatedAt: number
  deleted: boolean
  expense: Expense | null
}

export type RemoteSettings = { updatedAt: number; data: Settings }

/** What this device knew after its last successful sync. */
export type SyncMeta = {
  /** Expense id to the updatedAt that was last synced. */
  base: Record<string, number>
  /** Newest server time seen when pulling, in milliseconds. */
  cursor: number
  /** Settings as last synced, or null before the first sync. */
  settingsKey: string | null
}

export type Changes = {
  upserts: Expense[]
  removeIds: string[]
  settings: Settings | null
}

export type Plan = {
  changes: Changes
  pushExpenses: Expense[]
  pushDeletes: { id: string; updatedAt: number }[]
  pushSettings: Settings | null
  base: Record<string, number>
  settingsKey: string
}

export const EMPTY_META: SyncMeta = { base: {}, cursor: 0, settingsKey: null }

export function stamp(expense: Expense): number {
  return expense.updatedAt ?? expense.createdAt
}

export function pickSettings(state: AppState): Settings {
  return {
    defaultCurrency: state.defaultCurrency,
    monthlyBudgetPaise: state.monthlyBudgetPaise,
    bucketLimits: state.bucketLimits,
    categories: state.categories,
    accounts: state.accounts,
    recurringPayments: state.recurringPayments,
    transfers: state.transfers,
    incomeCategoriesSeeded: state.incomeCategoriesSeeded,
    theme: state.theme,
  }
}

export function settingsKey(settings: Settings): string {
  return JSON.stringify(settings)
}

export function hasChanges(changes: Changes): boolean {
  return (
    changes.upserts.length > 0 ||
    changes.removeIds.length > 0 ||
    changes.settings !== null
  )
}

/**
 * Work out what to push and what to pull. The newer updatedAt wins for each
 * expense. An expense that was synced before and is now missing here was
 * deleted on this device, so a deletion marker goes to the cloud.
 */
export function planSync(input: {
  local: AppState
  meta: SyncMeta
  remoteExpenses: RemoteExpense[]
  remoteSettings: RemoteSettings | null
  now: number
}): Plan {
  const { local, meta, remoteExpenses, remoteSettings, now } = input
  const localMap = new Map(local.expenses.map((e) => [e.id, e]))
  const next = new Map(localMap)
  const pushUp = new Map<string, Expense>()
  const pushDel = new Map<string, number>()
  const upserts: Expense[] = []
  const removeIds: string[] = []

  for (const expense of local.expenses) {
    if (meta.base[expense.id] !== stamp(expense)) {
      pushUp.set(expense.id, expense)
    }
  }
  for (const id of Object.keys(meta.base)) {
    if (!localMap.has(id)) pushDel.set(id, now)
  }

  for (const remote of remoteExpenses) {
    if (pushDel.has(remote.id)) {
      if (remote.deleted) pushDel.delete(remote.id)
      continue
    }
    const mine = localMap.get(remote.id)
    if (!mine) {
      if (!remote.deleted && remote.expense) {
        upserts.push(remote.expense)
        next.set(remote.id, remote.expense)
      }
      continue
    }
    const mineStamp = stamp(mine)
    const remoteWins =
      remote.updatedAt > mineStamp ||
      (remote.deleted && remote.updatedAt === mineStamp)
    if (remoteWins) {
      pushUp.delete(remote.id)
      if (remote.deleted) {
        removeIds.push(remote.id)
        next.delete(remote.id)
      } else if (remote.expense) {
        upserts.push(remote.expense)
        next.set(remote.id, remote.expense)
      }
    } else if (remote.updatedAt === mineStamp) {
      pushUp.delete(remote.id)
    } else {
      pushUp.set(remote.id, mine)
    }
  }

  const base: Record<string, number> = {}
  for (const expense of next.values()) base[expense.id] = stamp(expense)

  const localSettings = pickSettings(local)
  const localKey = settingsKey(localSettings)
  const firstSync = meta.settingsKey === null
  const localChanged = localKey !== meta.settingsKey
  let settings: Settings | null = null
  let pushSettings: Settings | null = null
  let key = localKey

  if (remoteSettings && (!localChanged || firstSync)) {
    let merged = remoteSettings.data
    if (firstSync) {
      // Keep categories that this device's own expenses still use.
      const known = new Set(merged.categories.map((c) => c.id))
      const used = new Set(local.expenses.map((e) => e.category))
      const incomeCategoryIds = new Set([
        'salary',
        'freelance',
        'investment',
        'refund',
        'gift-income',
      ])
      const extra = local.categories.filter(
        (c) =>
          !known.has(c.id) && (used.has(c.id) || incomeCategoryIds.has(c.id)),
      )
      const knownAccounts = new Set(merged.accounts.map((account) => account.id))
      const extraAccounts = local.accounts.filter(
        (account) => !knownAccounts.has(account.id),
      )
      const knownTransfers = new Set(
        merged.transfers.map((transfer) => transfer.id),
      )
      const extraTransfers = local.transfers.filter(
        (transfer) => !knownTransfers.has(transfer.id),
      )
      const knownPayments = new Set(
        merged.recurringPayments.map((payment) => payment.id),
      )
      const extraPayments = local.recurringPayments.filter(
        (payment) => !knownPayments.has(payment.id),
      )
      if (
        extra.length > 0 ||
        extraAccounts.length > 0 ||
        extraPayments.length > 0 ||
        extraTransfers.length > 0
      ) {
        merged = {
          ...merged,
          categories: [...merged.categories, ...extra],
          accounts: [...merged.accounts, ...extraAccounts],
          recurringPayments: [
            ...merged.recurringPayments,
            ...extraPayments,
          ],
          transfers: [...merged.transfers, ...extraTransfers],
        }
        pushSettings = merged
      }
    }
    key = settingsKey(merged)
    if (key !== localKey) settings = merged
  } else if (localChanged) {
    pushSettings = localSettings
  }

  return {
    changes: { upserts, removeIds, settings },
    pushExpenses: [...pushUp.values()],
    pushDeletes: [...pushDel].map(([id, updatedAt]) => ({ id, updatedAt })),
    pushSettings,
    base,
    settingsKey: key,
  }
}

/** Apply pulled changes to the latest state, without undoing newer edits. */
export function applyChanges(state: AppState, changes: Changes): AppState {
  const map = new Map(state.expenses.map((e) => [e.id, e]))
  for (const expense of changes.upserts) {
    const current = map.get(expense.id)
    if (!current || stamp(current) <= stamp(expense)) {
      map.set(expense.id, expense)
    }
  }
  for (const id of changes.removeIds) map.delete(id)
  const merged: AppState = {
    ...state,
    ...(changes.settings ?? {}),
    expenses: [...map.values()],
  }
  return normalizeState(merged) ?? state
}
