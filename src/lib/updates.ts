let registration: ServiceWorkerRegistration | undefined

export function setRegistration(value: ServiceWorkerRegistration | undefined) {
  registration = value
}

export type UpdateResult = 'updating' | 'current' | 'unsupported' | 'failed'

/** Asks the browser to look for a new version; autoUpdate reloads once found. */
export async function checkForUpdates(): Promise<UpdateResult> {
  if (!('serviceWorker' in navigator)) return 'unsupported'
  try {
    const active =
      registration ?? (await navigator.serviceWorker.getRegistration())
    if (!active) return 'unsupported'
    await active.update()
    return active.installing || active.waiting ? 'updating' : 'current'
  } catch {
    return 'failed'
  }
}
