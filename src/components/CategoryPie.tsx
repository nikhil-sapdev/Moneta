import { baseOf, formatMoney, type Priced } from '../lib/currency'
import { bucketOf, type BucketId } from '../types'

type Slice = {
  id: string
  label: string
  color: string
  total: number
}

const RADIUS = 38
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * Donut chart of spending by subcategory for the given expenses.
 * Savings is money kept, not spending, so it stays out.
 */
export default function CategoryPie({ expenses }: { expenses: Priced[] }) {
  const spend = expenses.filter((expense) => expense.bucket !== 'savings')
  const total = spend.reduce((sum, expense) => sum + baseOf(expense), 0)
  if (total <= 0) return null

  const totals = new Map<BucketId, number>()
  for (const expense of spend) {
    totals.set(
      expense.bucket,
      (totals.get(expense.bucket) ?? 0) + baseOf(expense),
    )
  }

  const slices: Slice[] = [...totals.entries()]
    .map(([id, sum]) => {
      const bucket = bucketOf(id)
      return {
        id: bucket.id,
        label: bucket.label,
        color: bucket.color,
        total: sum,
      }
    })
    .sort((a, b) => b.total - a.total)

  const gap = slices.length > 1 ? 2 : 0
  let offset = 0
  const arcs = slices.map((slice) => {
    const length = (slice.total / total) * CIRCUMFERENCE
    const arc = { slice, length: Math.max(length - gap, 0.8), offset }
    offset += length
    return arc
  })

  const label = slices
    .map(
      (slice) =>
        `${slice.label} ${formatMoney(slice.total)} ${Math.round((slice.total / total) * 100)}%`,
    )
    .join(', ')

  return (
    <section
      className="card pad pie-card"
      aria-label={`By subcategory: ${label}`}
    >
      <p className="pie-title">By subcategory</p>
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
            <span className="pie-total">{formatMoney(total)}</span>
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
                {slice.label}
              </span>
              <span className="pie-value">
                {formatMoney(slice.total)} ·{' '}
                {Math.round((slice.total / total) * 100)}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
