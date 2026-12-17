import { useEffect } from 'react'
import { releaseNotes } from '../lib/version'

type Props = {
  version: string
  onClose: () => void
}

/** Closeable popup that shows once for each new app version. */
export default function UpdateNotice({ version, onClose }: Props) {
  const notes = releaseNotes(version)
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
        <h2 id="notice-title">Moneta is now v{version}</h2>
        <p>
          Moneta is updated and your local data is safe. Here is what changed.
        </p>
        <div className="release-notes">
          <section>
            <h3>What's new</h3>
            <ul>
              {notes.features.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <section>
            <h3>Fixes and improvements</h3>
            <ul>
              {notes.fixes.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </div>
        <button type="button" className="btn primary" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
