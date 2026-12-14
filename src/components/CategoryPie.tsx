import { categoryOf } from '../lib/categories'
import { formatINR } from '../lib/format'
import type { Expense } from '../types'

type Slice = {
  id: string
  label: string
  emoji: string
  color: string
  total: number
}

const RADIUS = 38
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
const MAX_SLICES = 6
const MORE_COLOR = '#a9a396'

/**
 * Donut chart of spending by category for the given expenses.
 * Savings is money kept, not spending, so it stays out.
 */
export default function CategoryPie({ expenses }: { expenses: Expense[] }) {
  const spend = expenses.filter((expense) => expense.bucket !== 'savings')
  const total = spend.reduce((sum, expense) => sum + expense.amountPaise, 0)
  if (total <= 0) return null

  const totals = new Map<string, number>()
  for (const expense of spend) {
    totals.set(
      expense.category,
      (totals.get(expense.category) ?? 0) + expense.amountPaise,
    )
  }

  let slices: Slice[] = [...totals.entries()]
    .map(([id, sum]) => {
      const category = categoryOf(id)
      return {
        id: category.id,
        label: category.label,
        emoji: category.emoji,
        color: category.color,
        total: sum,
      }
    })
    .sort((a, b) => b.total - a.total)

  if (slices.length > MAX_SLICES) {
    const rest = slices.slice(MAX_SLICES - 1)
    slices = [
      ...slices.slice(0, MAX_SLICES - 1),
      {
        id: '__more',
        label: 'More categories',
        emoji: '…',
        color: MORE_COLOR,
        total: rest.reduce((sum, slice) => sum + slice.total, 0),
      },
    ]
  }

  const gap = slices.length > 1 ? 2 : 0
  let offset = 0
  const arcs = slices.map((slice) => {
    const length = (slice.total / total) * CIRCUMFERENCE
    const arc = { slice, length: Math.max(length - gap, 0.8), offset }
    offset += length
    return arc
  })

  const label = slices
    .map((slice) => `${slice.label} ${formatINR(slice.total)}`)
    .join(', ')

  return (
    <section className="card pad pie-card" aria-label={`By category: ${label}`}>
      <p className="pie-title">By category</p>
      <div className="pie-body">
        <div className="pie-wrap">
          <svg className="pie" viewBox="0 0 100 100" aria-hidden="true">
            <circle
              className="pie-track"
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
            />
            {arcs.map(({ slice, length, offset: start }) => (
              <circle
                key={slice.id}
                cx="50"
                cy="50"
                r={RADIUS}
                fill="none"
                stroke={slice.color}
                strokeWidth={17}
                strokeDasharray={`${length} ${CIRCUMFERENCE - length}`}
                strokeDashoffset={-start}
                transform="rotate(-90 50 50)"
              />
            ))}
          </svg>
          <span className="pie-center">
            <span className="pie-total">{formatINR(total)}</span>
            <span className="pie-caption">spent</span>
          </span>
        </div>
        <ul className="pie-legend">
          {slices.map((slice) => (
            <li className="pie-item" key={slice.id}>
              <span className="pie-name">
                <span
                  className="pie-dot"
                  style={{ background: slice.color }}
                  aria-hidden="true"
                />
                <span aria-hidden="true">{slice.emoji}</span>
                {slice.label}
              </span>
              <span className="pie-value">
                {formatINR(slice.total)} ·{' '}
                {Math.round((slice.total / total) * 100)}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
