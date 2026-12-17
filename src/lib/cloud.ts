import { parseExpense, normalizeState } from './storage'
import {
  EMPTY_META,
  hasChanges,
  planSync,
  type Changes,
  type RemoteExpense,
  type RemoteSettings,
  type Settings,
  type SyncMeta,
} from './syncMerge'
import type { AppState, Expense } from '../types'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
}

/** True when this build has a Firebase project configured. */
export const cloudConfigured = Boolean(
  config.apiKey && config.authDomain && config.projectId && config.appId,
)

const ENABLED_KEY = 'kharcha:cloud-enabled'
const META_PREFIX = 'kharcha:cloud:'
const SETTINGS_DOC = 'settings'
const BATCH_SIZE = 400

export type CloudUser = { uid: string; email: string | null }

export function isCloudEnabled(): boolean {
  try {
    return cloudConfigured && localStorage.getItem(ENABLED_KEY) === '1'
  } catch {
    return false
  }
}

export function setCloudEnabled(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(ENABLED_KEY, '1')
    else localStorage.removeItem(ENABLED_KEY)
  } catch {
    // Storage can be blocked. Cloud sync then asks to sign in again.
  }
}

function loadMeta(uid: string): SyncMeta {
  try {
    const raw = localStorage.getItem(META_PREFIX + uid)
    if (!raw) return EMPTY_META
    const data = JSON.parse(raw) as Partial<SyncMeta>
    return {
      base: typeof data.base === 'object' && data.base ? data.base : {},
      cursor: typeof data.cursor === 'number' ? data.cursor : 0,
      settingsKey:
        typeof data.settingsKey === 'string' ? data.settingsKey : null,
    }
  } catch {
    return EMPTY_META
  }
}

function saveMeta(uid: string, meta: SyncMeta): void {
  try {
    localStorage.setItem(META_PREFIX + uid, JSON.stringify(meta))
  } catch {
    // Without saved progress the next sync pushes everything again.
  }
}

/** The Firebase SDK is large, so it loads only when cloud sync is used. */
let sdkPromise: Promise<{
  auth: import('firebase/auth').Auth
  db: import('firebase/firestore').Firestore
  authApi: typeof import('firebase/auth')
  fsApi: typeof import('firebase/firestore')
}> | null = null

export function loadSdk() {
  sdkPromise ??= (async () => {
    const [{ initializeApp }, authApi, fsApi] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore'),
    ])
    const app = initializeApp(config)
    return {
      auth: authApi.getAuth(app),
      db: fsApi.getFirestore(app),
      authApi,
      fsApi,
    }
  })()
  sdkPromise.catch(() => {
    sdkPromise = null
  })
  return sdkPromise
}

export async function watchCloudUser(
  onUser: (user: CloudUser | null) => void,
): Promise<() => void> {
  const { auth, authApi } = await loadSdk()
  return authApi.onAuthStateChanged(auth, (user) =>
    onUser(user ? { uid: user.uid, email: user.email } : null),
  )
}

export async function cloudSignIn(): Promise<void> {
  const { auth, authApi } = await loadSdk()
  await authApi.signInWithPopup(auth, new authApi.GoogleAuthProvider())
}

export async function cloudSignOut(): Promise<void> {
  const { auth, authApi } = await loadSdk()
  await authApi.signOut(auth)
}

function expenseDocId(id: string): string {
  return `e-${encodeURIComponent(id)}`
}

function toSettings(data: Record<string, unknown>): Settings | null {
  const state = normalizeState({ ...data, expenses: [] })
  return state
    ? {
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
    : null
}

function expenseFields(expense: Expense) {
  return {
    type: 'expense',
    id: expense.id,
    kind: expense.kind,
    amountPaise: expense.amountPaise,
    currency: expense.currency,
    accountId: expense.accountId,
    category: expense.category,
    bucket: expense.bucket,
    date: expense.date,
    note: expense.note,
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt ?? expense.createdAt,
    deleted: false,
  }
}

/**
 * Push this device's changes and pull the cloud's. Returns the changes to
 * apply to local state, or null when nothing came down.
 */
export async function runSync(
  uid: string,
  local: AppState,
): Promise<Changes | null> {
  const { db, fsApi } = await loadSdk()
  const meta = loadMeta(uid)
  const items = fsApi.collection(db, 'users', uid, 'items')

  const snapshot = await fsApi.getDocs(
    fsApi.query(
      items,
      fsApi.where('syncedAt', '>', fsApi.Timestamp.fromMillis(meta.cursor)),
    ),
  )

  let cursor = meta.cursor
  const remoteExpenses: RemoteExpense[] = []
  let remoteSettings: RemoteSettings | null = null
  for (const doc of snapshot.docs) {
    const data = doc.data()
    const syncedAt = data.syncedAt
    if (syncedAt && typeof syncedAt.toMillis === 'function') {
      cursor = Math.max(cursor, syncedAt.toMillis())
    }
    const updatedAt = Number(data.updatedAt)
    if (!Number.isFinite(updatedAt)) continue
    if (data.type === 'expense' && typeof data.id === 'string') {
      const deleted = data.deleted === true
      const expense = deleted ? null : parseExpense(data)
      if (!deleted && !expense) continue
      remoteExpenses.push({ id: data.id, updatedAt, deleted, expense })
    } else if (data.type === 'settings') {
      const settings = toSettings(data)
      if (settings) remoteSettings = { updatedAt, data: settings }
    }
  }

  const plan = planSync({
    local,
    meta,
    remoteExpenses,
    remoteSettings,
    now: Date.now(),
  })

  const writes: { id: string; data: Record<string, unknown> }[] = []
  for (const expense of plan.pushExpenses) {
    writes.push({ id: expenseDocId(expense.id), data: expenseFields(expense) })
  }
  for (const item of plan.pushDeletes) {
    writes.push({
      id: expenseDocId(item.id),
      data: {
        type: 'expense',
        id: item.id,
        deleted: true,
        updatedAt: item.updatedAt,
      },
    })
  }
  if (plan.pushSettings) {
    writes.push({
      id: SETTINGS_DOC,
      data: { type: 'settings', ...plan.pushSettings, updatedAt: Date.now() },
    })
  }
  for (let i = 0; i < writes.length; i += BATCH_SIZE) {
    const batch = fsApi.writeBatch(db)
    for (const write of writes.slice(i, i + BATCH_SIZE)) {
      batch.set(fsApi.doc(items, write.id), {
        ...write.data,
        syncedAt: fsApi.serverTimestamp(),
      })
    }
    await batch.commit()
  }

  saveMeta(uid, {
    base: plan.base,
    cursor,
    settingsKey: plan.settingsKey,
  })

  return hasChanges(plan.changes) ? plan.changes : null
}
