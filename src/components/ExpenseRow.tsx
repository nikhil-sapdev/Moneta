import { formatINR, formatDay } from '../lib/format'
import { categoryOf } from '../lib/categories'
import { type Expense } from '../types'

type Props = {
  expense: Expense
  showDate?: boolean
  onClick: (expense: Expense) => void
}

export default function ExpenseRow({ expense, showDate, onClick }: Props) {
  const category = categoryOf(expense.category)
  const title = expense.note || category.label
  const sub = showDate
    ? formatDay(expense.date)
    : `${category.label} · ${formatDay(expense.date)}`

  return (
    <button
      type="button"
      className="expense"
      onClick={() => onClick(expense)}
      aria-label={`${title}, ${formatINR(expense.amountPaise)}. Edit.`}
    >
      <span
        className="expense-icon"
        style={{ background: `${category.color}1f` }}
        aria-hidden="true"
      >
        {category.emoji}
      </span>
      <span className="expense-text">
        <span className="expense-title">{title}</span>
        <span className="expense-sub">{sub}</span>
      </span>
      <span className="expense-amount">{formatINR(expense.amountPaise)}</span>
    </button>
  )
}
