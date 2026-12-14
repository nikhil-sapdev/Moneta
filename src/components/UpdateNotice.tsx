import { useEffect } from 'react'

type Props = {
  version: string
  onClose: () => void
}

/** Closeable popup that shows once for each new app version. */
export default function UpdateNotice({ version, onClose }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="overlay center" onClick={onClose}>
      <div
        className="notice"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notice-title"
        onClick={(event) => event.stopPropagation()}
      >
        <span className="notice-badge">New version</span>
        <h2 id="notice-title">Kharcha is now v{version}</h2>
        <p>
          A new version was deployed and is now on this device. Your expenses
          are safe.
        </p>
        <button type="button" className="btn primary" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
