import { formatMoney } from '../lib/currency'
import { formatDay } from '../lib/format'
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
    ? `${formatDay(expense.date)}${expense.recurringPaymentId ? ' · Recurring' : ''}`
    : `${category.label} · ${formatDay(expense.date)}${
        expense.recurringPaymentId ? ' · Recurring' : ''
      }`

  return (
    <button
      type="button"
      className={`expense${expense.kind === 'income' ? ' income' : ''}`}
      onClick={() => onClick(expense)}
      aria-label={`${title}, ${formatMoney(expense.amountPaise, expense.currency)}. Edit.`}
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
      <span className="expense-amount">
        {expense.kind === 'income' ? '+' : ''}
        {formatMoney(expense.amountPaise, expense.currency)}
      </span>
    </button>
  )
}
