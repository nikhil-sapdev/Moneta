import { useEffect, useState, type FormEvent } from 'react'
import CurrencyOptions from '../components/CurrencyOptions'
import {
  currencySymbol,
  formatMoney,
  parseAmount,
  toInputAmount,
} from '../lib/currency'
import { todayISO } from '../lib/format'
import { categoryList } from '../lib/categories'
import { BUCKETS, type Account, type BucketId, type CategoryId, type Expense, type TransactionKind } from '../types'

type Props = {
  expense: Expense | null
  defaultCurrency: string
  accounts: Account[]
  onClose: () => void
  onSave: (expense: Expense) => void
  onDelete: (id: string) => void
}

export default function ExpenseSheet({
  expense,
  defaultCurrency,
  accounts,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const [kind, setKind] = useState<TransactionKind>(expense?.kind ?? 'expense')
  const [currency, setCurrency] = useState(
    expense?.currency ?? defaultCurrency,
  )
  const [accountId, setAccountId] = useState(expense?.accountId ?? accounts[0].id)
  const [amount, setAmount] = useState(
    expense ? toInputAmount(expense.amountPaise, expense.currency) : '',
  )
  const [category, setCategory] = useState<CategoryId>(
    expense?.category ?? 'food',
  )
  const [bucket, setBucket] = useState<BucketId>(expense?.bucket ?? 'need')
  const [date, setDate] = useState(expense?.date ?? todayISO())
  const [note, setNote] = useState(expense?.note ?? '')
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function submit(event: FormEvent) {
    event.preventDefault()
    const minor = parseAmount(amount, currency)
    if (minor === null) {
      setError('Enter an amount above zero.')
      return
    }
    if (!date) {
      setError('Pick a date.')
      return
    }
    onSave({
      id: expense?.id ?? crypto.randomUUID(),
      kind,
      amountPaise: minor,
      currency,
      accountId,
      category,
      bucket,
      date,
      note: note.trim(),
      createdAt: expense?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    })
  }

  function remove() {
    if (!expense) return
    if (window.confirm(`Delete this ${expense.kind === 'income' ? 'income' : 'expense'} of ${formatMoney(expense.amountPaise, expense.currency)}?`)) {
      onDelete(expense.id)
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form
        className="sheet transaction-sheet"
        data-kind={kind}
        role="dialog"
        aria-modal="true"
        aria-label={expense ? `Edit ${expense.kind}` : `New ${kind}`}
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <h2>{expense ? `Edit ${kind}` : `New ${kind}`}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="transaction-switch" role="group" aria-label="Record type">
          <button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>
            Expense
          </button>
          <button type="button" aria-pressed={kind === 'income'} onClick={() => {
            setKind('income')
            if (!['salary', 'freelance', 'investment', 'refund', 'gift-income'].includes(category)) {
              setCategory('salary')
            }
          }}>
            Income
          </button>
        </div>

        <label className="sr-only" htmlFor="amount">
          Amount
        </label>
        <div className="amount-field">
          <span className="prefix" aria-hidden="true">
            {currencySymbol(currency)}
          </span>
          <input
            id="amount"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            placeholder="0"
            autoFocus
          />
        </div>

        <label className="field-label" htmlFor="currency">
          Currency
        </label>
        <select
          id="currency"
          className="input"
          value={currency}
          onChange={(event) => setCurrency(event.target.value)}
        >
          <CurrencyOptions />
        </select>

        <label className="field-label" htmlFor="account">
          Account
        </label>
        <select
          id="account"
          className="input"
          value={accountId}
          onChange={(event) => setAccountId(event.target.value)}
        >
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </select>

        <span className="field-label" id="category-label">
          Category
        </span>
        <div className="chips" role="group" aria-labelledby="category-label">
          {categoryList().map((item) => (
            <button
              key={item.id}
              type="button"
              className="chip"
              aria-pressed={category === item.id}
              onClick={() => setCategory(item.id)}
            >
              <span className="emoji" aria-hidden="true">
                {item.emoji}
              </span>
              {item.label}
            </button>
          ))}
        </div>

        {kind === 'expense' && (
          <>
            <span className="field-label" id="bucket-label">
              Sub category
            </span>
            <div className="chips three" role="group" aria-labelledby="bucket-label">
              {BUCKETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="chip"
                  aria-pressed={bucket === item.id}
                  onClick={() => setBucket(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

          </>
        )}

        <div className="field-row">
          <div>
            <label className="field-label" htmlFor="date">
              Date
            </label>
            <input
              id="date"
              className="input"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="note">
              Note <span className="optional">(optional)</span>
            </label>
            <input
              id="note"
              className="input"
              value={note}
              maxLength={200}
              placeholder="Lunch with team"
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        </div>

        {error && <p className="form-error">{error}</p>}

        <div className="sheet-actions">
          {expense && (
            <button type="button" className="btn danger" onClick={remove}>
              Delete
            </button>
          )}
          <button type="submit" className="btn primary">
            {expense ? 'Save changes' : kind === 'income' ? 'Add income' : 'Add expense'}
          </button>
        </div>
      </form>
    </div>
  )
}
