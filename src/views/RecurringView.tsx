import { useMemo, useState } from 'react'
import { categoryOf } from '../lib/categories'
import { convertMinor, formatMoney } from '../lib/currency'
import { formatDay, monthLabel, todayISO } from '../lib/format'
import {
  paymentOccurrences,
  paymentProgress,
  type PaymentOccurrence,
} from '../lib/recurring'
import type { Rates } from '../lib/rates'
import { bucketOf, type Account, type RecurringPayment } from '../types'
import RecurringSheet from './RecurringSheet'

type Props = {
  payments: RecurringPayment[]
  accounts: Account[]
  defaultCurrency: string
  rates: Rates | null
  onSave: (payment: RecurringPayment) => void
  onDelete: (id: string) => void
}

function occurrenceLabel(date: string, today: string): string {
  if (date < today) return 'Past record'
  if (date === today) return 'Due today'
  return 'Upcoming'
}

export default function RecurringView({
  payments,
  accounts,
  defaultCurrency,
  rates,
  onSave,
  onDelete,
}: Props) {
  const [editing, setEditing] = useState<RecurringPayment | null | undefined>(undefined)
  const today = todayISO()
  const accountNames = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.name])),
    [accounts],
  )
  const occurrences = useMemo(
    () => payments.flatMap((payment) => paymentOccurrences(payment, today)),
    [payments, today],
  )
  const past = useMemo(
    () =>
      occurrences
        .filter((item) => item.date < today)
        .sort((a, b) => b.date.localeCompare(a.date) || a.payment.name.localeCompare(b.payment.name))
        .slice(0, 5),
    [occurrences, today],
  )
  const upcoming = useMemo(
    () =>
      occurrences
        .filter((item) => item.date >= today)
        .sort((a, b) => a.date.localeCompare(b.date) || a.payment.name.localeCompare(b.payment.name))
        .slice(0, 8),
    [occurrences, today],
  )

  function save(payment: RecurringPayment) {
    onSave(payment)
    setEditing(undefined)
  }

  function remove(id: string) {
    onDelete(id)
    setEditing(undefined)
  }

  function renderOccurrence(item: PaymentOccurrence) {
    const { payment } = item
    const category = categoryOf(payment.category)
    const bucket = bucketOf(payment.bucket)
    const base = convertMinor(
      payment.amountPaise,
      payment.currency,
      defaultCurrency,
      rates,
    )
    return (
      <button
        type="button"
        className="expense recurring-occurrence"
        key={`${payment.id}-${item.date}`}
        onClick={() => setEditing(payment)}
      >
        <span className="expense-icon" style={{ background: `${category.color}1f` }} aria-hidden="true">
          {category.emoji}
        </span>
        <span className="expense-text">
          <span className="expense-title">{payment.name}</span>
          <span className="expense-sub">
            {formatDay(item.date)} · {occurrenceLabel(item.date, today)} ·{' '}
            {accountNames.get(payment.accountId) ?? 'Account'}
          </span>
          <span className="record-pellets">
            <span
              className="record-pellet"
              style={{ color: payment.kind === 'income' ? '#16835a' : bucket.color }}
            >
              <i style={{ background: payment.kind === 'income' ? '#16835a' : bucket.color }} />
              {payment.kind === 'income' ? 'Income' : bucket.label}
            </span>
            <span className="record-pellet recurring"><i />Recurring</span>
          </span>
        </span>
        <span className="recurring-amounts">
          <span className="expense-amount">{formatMoney(payment.amountPaise, payment.currency)}</span>
          {base !== null && payment.currency !== defaultCurrency && (
            <span>{formatMoney(base)}</span>
          )}
        </span>
      </button>
    )
  }

  return (
    <>
      <div className="section-head recurring-heading">
        <div>
          <h2>Recurring payments</h2>
          <span className="section-copy">Monthly expenses, income and payoff dates</span>
        </div>
        <button type="button" className="btn primary account-new" onClick={() => setEditing(null)}>
          + Add
        </button>
      </div>

      {payments.length === 0 ? (
        <section className="card empty">
          <p>Add rent, salary, a subscription, a loan or another monthly record.</p>
          <button type="button" className="btn primary" onClick={() => setEditing(null)}>
            Add recurring record
          </button>
        </section>
      ) : (
        <>
          <section className="card pad payoff-card">
            <p className="recurring-chart-title">Payoff timeline</p>
            <p className="chart-note">See when each commitment finishes at a glance.</p>
            <div className="payoff-list">
              {payments.map((payment) => {
                const progress = paymentProgress(payment, today)
                const start = monthLabel(payment.startDate.slice(0, 7))
                const end = payment.endDate
                  ? monthLabel(payment.endDate.slice(0, 7))
                  : 'Ongoing'
                return (
                  <button
                    type="button"
                    className="payoff-row"
                    key={payment.id}
                    onClick={() => setEditing(payment)}
                  >
                    <span className="payoff-top">
                      <strong>{payment.name}</strong>
                      <span>{formatMoney(payment.amountPaise, payment.currency)}</span>
                    </span>
                    <span className={`payoff-track${progress ? '' : ' ongoing'}`} aria-hidden="true">
                      <span style={{ width: `${progress?.percent ?? 42}%` }} />
                      {progress && <i style={{ left: `${progress.percent}%` }} />}
                    </span>
                    <span className="payoff-labels">
                      <span>{start}</span>
                      <span className={payment.endDate ? 'payoff-end' : ''}>
                        {payment.endDate ? `Ends ${end}` : end}
                      </span>
                    </span>
                    {progress && (
                      <span className="payoff-count">
                        {progress.elapsed} of {progress.total} months · {progress.percent}% complete
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </section>

          {past.length > 0 && (
            <>
              <div className="section-head">
                <h2>Past payments</h2>
                <span>Last 6 months</span>
              </div>
              <section className="card">{past.map(renderOccurrence)}</section>
            </>
          )}

          <div className="section-head">
            <h2>Upcoming payments</h2>
            <span>Next 6 months</span>
          </div>
          <section className="card">
            {upcoming.length > 0 ? (
              upcoming.map(renderOccurrence)
            ) : (
              <div className="empty compact"><p>No more scheduled payments.</p></div>
            )}
          </section>
        </>
      )}

      {editing !== undefined && (
        <RecurringSheet
          payment={editing}
          defaultCurrency={defaultCurrency}
          accounts={accounts}
          onClose={() => setEditing(undefined)}
          onSave={save}
          onDelete={remove}
        />
      )}
    </>
  )
}
