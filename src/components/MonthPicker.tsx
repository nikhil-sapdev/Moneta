import { useEffect, useState } from 'react'
import { currentMonthKey, monthLabel } from '../lib/format'

type Props = {
  value: string
  max?: string
  onChange: (month: string) => void
  onClose: () => void
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export default function MonthPicker({ value, max, onChange, onClose }: Props) {
  const [year, setYear] = useState(Number(value.slice(0, 4)))
  const limit = max ?? currentMonthKey()
  const maxYear = Number(limit.slice(0, 4))

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function pick(index: number) {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`
    onChange(month)
    onClose()
  }

  return (
    <div className="overlay center" onClick={onClose}>
      <div
        className="month-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="month-picker-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet-head">
          <div>
            <p className="eyebrow">Choose month</p>
            <h2 id="month-picker-title">{monthLabel(value)}</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="month-picker-year">
          <button type="button" className="month-btn" aria-label="Previous year" onClick={() => setYear((current) => current - 1)}>
            ‹
          </button>
          <strong>{year}</strong>
          <button type="button" className="month-btn" aria-label="Next year" disabled={year >= maxYear} onClick={() => setYear((current) => current + 1)}>
            ›
          </button>
        </div>
        <div className="month-picker-grid">
          {MONTHS.map((name, index) => {
            const month = `${year}-${String(index + 1).padStart(2, '0')}`
            return (
              <button
                key={name}
                type="button"
                aria-pressed={month === value}
                disabled={month > limit}
                onClick={() => pick(index)}
              >
                {name.slice(0, 3)}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
