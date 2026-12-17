import { useEffect, useState, type FormEvent } from 'react'
import CurrencyOptions from '../components/CurrencyOptions'
import { categoryList } from '../lib/categories'
import {
  currencySymbol,
  parseAmount,
  toInputAmount,
} from '../lib/currency'
import { todayISO } from '../lib/format'
import {
  BUCKETS,
  type Account,
  type BucketId,
  type CategoryId,
  type RecurringPayment,
  type TransactionKind,
} from '../types'

type Props = {
  payment: RecurringPayment | null
  defaultCurrency: string
  accounts: Account[]
  onClose: () => void
  onSave: (payment: RecurringPayment) => void
  onDelete: (id: string) => void
}

export default function RecurringSheet({
  payment,
  defaultCurrency,
  accounts,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const [kind, setKind] = useState<TransactionKind>(payment?.kind ?? 'expense')
  const [name, setName] = useState(payment?.name ?? '')
  const [amount, setAmount] = useState(
    payment ? toInputAmount(payment.amountPaise, payment.currency) : '',
  )
  const [currency, setCurrency] = useState(
    payment?.currency ?? defaultCurrency,
  )
  const [accountId, setAccountId] = useState(
    payment?.accountId ?? accounts[0].id,
  )
  const [category, setCategory] = useState<CategoryId>(
    payment?.category ?? 'food',
  )
  const [bucket, setBucket] = useState<BucketId>(payment?.bucket ?? 'need')
  const [startDate, setStartDate] = useState(payment?.startDate ?? todayISO())
  const [endDate, setEndDate] = useState(payment?.endDate ?? '')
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
    const trimmed = name.trim()
    const minor = parseAmount(amount, currency)
    if (!trimmed) {
      setError('Enter a payment name.')
      return
    }
    if (minor === null) {
      setError('Enter an amount above zero.')
      return
    }
    if (!startDate) {
      setError('Pick a start date.')
      return
    }
    if (endDate && endDate < startDate) {
      setError('The end date must be on or after the start date.')
      return
    }
    onSave({
      id: payment?.id ?? crypto.randomUUID(),
      kind,
      name: trimmed,
      amountPaise: minor,
      currency,
      accountId,
      category,
      bucket,
      startDate,
      endDate: endDate || null,
      createdAt: payment?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    })
  }

  function remove() {
    if (!payment) return
    if (window.confirm(`Delete the recurring payment “${payment.name}”?`)) {
      onDelete(payment.id)
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form
        className="sheet transaction-sheet"
        data-kind={kind}
        role="dialog"
        aria-modal="true"
        aria-label={payment ? `Edit recurring ${payment.kind}` : `New recurring ${kind}`}
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <h2>{payment ? `Edit recurring ${kind}` : `New recurring ${kind}`}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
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

        <label className="field-label" htmlFor="recurring-name">Payment name</label>
        <input
          id="recurring-name"
          className="input"
          value={name}
          maxLength={80}
          placeholder="Car loan"
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />

        <label className="sr-only" htmlFor="recurring-amount">Amount</label>
        <div className="amount-field recurring-amount">
          <span className="prefix" aria-hidden="true">{currencySymbol(currency)}</span>
          <input
            id="recurring-amount"
            value={amount}
            inputMode="decimal"
            placeholder="0"
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>

        <div className="field-row recurring-fields">
          <div>
            <label className="field-label" htmlFor="recurring-currency">Currency</label>
            <select id="recurring-currency" className="input" value={currency} onChange={(event) => setCurrency(event.target.value)}>
              <CurrencyOptions />
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="recurring-account">Account</label>
            <select id="recurring-account" className="input" value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>{account.name}</option>
              ))}
            </select>
          </div>
        </div>

        <span className="field-label" id="recurring-category-label">Category</span>
        <div className="chips" role="group" aria-labelledby="recurring-category-label">
          {categoryList().map((item) => (
            <button key={item.id} type="button" className="chip" aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>
              <span className="emoji" aria-hidden="true">{item.emoji}</span>
              {item.label}
            </button>
          ))}
        </div>

        {kind === 'expense' && (
          <>
            <span className="field-label" id="recurring-bucket-label">Sub category</span>
            <div className="chips three" role="group" aria-labelledby="recurring-bucket-label">
              {BUCKETS.map((item) => (
                <button key={item.id} type="button" className="chip" aria-pressed={bucket === item.id} onClick={() => setBucket(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>

          </>
        )}

        <div className="field-row recurring-fields">
          <div>
            <label className="field-label" htmlFor="recurring-start">Start date</label>
            <input id="recurring-start" className="input" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="recurring-end">End date <span className="optional">(optional)</span></label>
            <input id="recurring-end" className="input" type="date" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} />
          </div>
        </div>
        <p className="hint">Paid monthly on the same day. Leave the end date empty for an ongoing payment.</p>
        {error && <p className="form-error">{error}</p>}
        <div className="sheet-actions">
          {payment && <button type="button" className="btn danger" onClick={remove}>Delete</button>}
          <button type="submit" className="btn primary">{payment ? 'Save changes' : kind === 'income' ? 'Add recurring income' : 'Add recurring expense'}</button>
        </div>
      </form>
    </div>
  )
}
