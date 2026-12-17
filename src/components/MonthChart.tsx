import { baseOf, formatMoney, type Priced } from '../lib/currency'
import { addMonths, currentMonthKey } from '../lib/format'

type Props = {
  expenses: Priced[]
  months?: number
  onPickMonth: (month: string) => void
}

type Row = { key: string; label: string; total: number }

function shortMonth(key: string): string {
  const [year, month] = key.split('-').map(Number)
  const name = new Date(year, month - 1, 1).toLocaleDateString('en-IN', {
    month: 'short',
  })
  return `${name} ${String(year).slice(2)}`
}

/** Last few months as bars, newest on top. Tap a bar to open that month. */
export default function MonthChart({ expenses, months = 6, onPickMonth }: Props) {
  const current = currentMonthKey()
  const totals = new Map<string, number>()
  for (const e of expenses) {
    if (e.kind === 'income' || e.bucket === 'savings') continue
    const key = e.date.slice(0, 7)
    totals.set(key, (totals.get(key) ?? 0) + baseOf(e))
  }

  const rows: Row[] = []
  for (let i = months - 1; i >= 0; i--) {
    const key = addMonths(current, -i)
    rows.push({ key, label: shortMonth(key), total: totals.get(key) ?? 0 })
  }

  const peak = Math.max(...rows.map((r) => r.total), 1)
  const thisMonth = rows[rows.length - 1].total
  const lastMonth = rows[rows.length - 2]?.total ?? 0

  return (
    <section className="card pad chart" aria-label="Spending by month">
      <p className="chart-note">
        {thisMonth === 0 && lastMonth === 0
          ? 'Add expenses to compare months.'
          : `${formatMoney(thisMonth)} this month · ${formatMoney(lastMonth)} last month`}
      </p>
      <div className="chart-rows">
        {rows.map((row) => {
          const width = row.total === 0 ? 0 : Math.max(4, (row.total / peak) * 100)
          const isCurrent = row.key === current
          return (
            <button
              type="button"
              className={`chart-row${isCurrent ? ' current' : ''}`}
              key={row.key}
              aria-label={`Open ${row.label}, ${formatMoney(row.total)} spent`}
              onClick={() => onPickMonth(row.key)}
            >
              <span className="chart-month">
                {row.label}
                {isCurrent && <span className="chart-tag">This</span>}
              </span>
              <span className="chart-track">
                <span style={{ width: `${width}%` }} />
              </span>
              <span className="chart-amount">{formatMoney(row.total)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
