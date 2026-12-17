import { useCallback, useEffect, useRef, useState } from 'react'
import {
  cloudConfigured,
  cloudSignIn,
  cloudSignOut,
  isCloudEnabled,
  loadSdk,
  runSync,
  setCloudEnabled,
  watchCloudUser,
  type CloudUser,
} from './cloud'
import { applyChanges } from './syncMerge'
import type { AppState } from '../types'

export type CloudStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error'

export type CloudSync = {
  configured: boolean
  /** True while the saved sign-in is still being restored. */
  checking: boolean
  user: CloudUser | null
  status: CloudStatus
  lastSynced: number | null
  error: string
  /** Load the Firebase SDK early, so sign-in can open its popup quickly. */
  preload: () => void
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  syncNow: () => void
}

const SYNC_DELAY_MS = 1500

function describe(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : ''
  if (code === 'auth/popup-closed-by-user') return ''
  if (code === 'auth/unauthorized-domain') {
    return 'This site is not an authorized domain in Firebase Auth.'
  }
  if (code === 'permission-denied') {
    return 'Firestore rules blocked the request. Publish firestore.rules.'
  }
  return error instanceof Error ? error.message : 'Cloud sync failed.'
}

/**
 * Keeps the local state and the signed-in user's Firestore data in step.
 * Nothing loads or syncs until the user turns cloud sync on.
 */
export function useCloudSync(
  state: AppState,
  setState: (update: (current: AppState) => AppState) => void,
): CloudSync {
  const [enabled, setEnabled] = useState(isCloudEnabled)
  const [user, setUser] = useState<CloudUser | null>(null)
  const [checking, setChecking] = useState(enabled)
  const [status, setStatus] = useState<CloudStatus>('idle')
  const [lastSynced, setLastSynced] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [kick, setKick] = useState(0)
  const stateRef = useRef(state)
  const running = useRef(false)
  const again = useRef(false)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    if (!enabled) return
    let stop: (() => void) | undefined
    let cancelled = false
    watchCloudUser((next) => {
      setUser(next)
      setChecking(false)
    })
      .then((unsubscribe) => {
        if (cancelled) unsubscribe()
        else stop = unsubscribe
      })
      .catch((e) => {
        setChecking(false)
        setStatus('error')
        setError(describe(e))
      })
    return () => {
      cancelled = true
      stop?.()
    }
  }, [enabled])

  const uid = user?.uid

  useEffect(() => {
    if (!uid) return
    const timer = window.setTimeout(async () => {
      if (!navigator.onLine) {
        setStatus('offline')
        return
      }
      if (running.current) {
        again.current = true
        return
      }
      running.current = true
      setStatus('syncing')
      try {
        const changes = await runSync(uid, stateRef.current)
        if (changes) setState((current) => applyChanges(current, changes))
        setStatus('synced')
        setLastSynced(Date.now())
        setError('')
      } catch (e) {
        setStatus('error')
        setError(describe(e))
      } finally {
        running.current = false
        // Run again on the next render, once the pulled changes are in state.
        if (again.current) {
          again.current = false
          setKick((n) => n + 1)
        }
      }
    }, SYNC_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [uid, state, kick, setState])

  useEffect(() => {
    if (!uid) return
    const onWake = () => {
      if (document.visibilityState === 'visible') setKick((n) => n + 1)
    }
    const onOnline = () => setKick((n) => n + 1)
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onWake)
    return () => {
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onWake)
    }
  }, [uid])

  const preload = useCallback(() => {
    if (cloudConfigured) loadSdk().catch(() => {})
  }, [])

  const signIn = useCallback(async () => {
    setError('')
    setCloudEnabled(true)
    setEnabled(true)
    try {
      await cloudSignIn()
    } catch (e) {
      setCloudEnabled(false)
      setEnabled(false)
      setError(describe(e))
    }
  }, [])

  const signOut = useCallback(async () => {
    try {
      await cloudSignOut()
    } catch (e) {
      setError(describe(e))
      return
    }
    setCloudEnabled(false)
    setEnabled(false)
    setUser(null)
    setStatus('idle')
    setLastSynced(null)
  }, [])

  const syncNow = useCallback(() => setKick((n) => n + 1), [])

  return {
    configured: cloudConfigured,
    checking,
    user,
    status,
    lastSynced,
    error,
    preload,
    signIn,
    signOut,
    syncNow,
  }
}
