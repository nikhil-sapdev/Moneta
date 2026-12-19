import { useEffect, useState } from 'react'
import { checkForUpdates } from '../lib/updates'
import { APP_VERSION } from '../lib/version'

const MESSAGES = {
  updating: 'Updating…',
  current: 'Up to date',
  unsupported: 'Updates unavailable',
  failed: 'Check failed',
} as const

export default function VersionBadge() {
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!message || checking) return
    const timer = window.setTimeout(() => setMessage(''), 3000)
    return () => window.clearTimeout(timer)
  }, [message, checking])

  async function check() {
    setChecking(true)
    setMessage('Checking…')
    const result = await checkForUpdates()
    setChecking(false)
    setMessage(MESSAGES[result])
  }

  return (
    <div className="version-wrap">
      <span className="app-version">v{APP_VERSION}</span>
      <div className="version-check">
        {message && (
          <span className="version-status" role="status">
            {message}
          </span>
        )}
        <button
          type="button"
          className="update-btn"
          aria-label="Check for updates"
          title="Check for updates"
          disabled={checking}
          onClick={check}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className={checking ? 'spinning' : undefined}
          >
            <path d="M20 12a8 8 0 1 1-2.34-5.66" />
            <path d="M20 4v5h-5" />
          </svg>
        </button>
      </div>
    </div>
  )
}
