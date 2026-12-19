import { useMemo, useState } from 'react'
import CurrencyNote from '../components/CurrencyNote'
import ExpenseRow from '../components/ExpenseRow'
import type { Rates } from '../lib/rates'
import RecurringView from './RecurringView'
import MonthPicker from '../components/MonthPicker'
import { baseOf, convertMinor, formatMoney, type Priced } from '../lib/currency'
import VersionBadge from '../components/VersionBadge'
import { occurrenceDate } from '../lib/recurring'
import {
  addMonths,
  countLabel,
  currentMonthKey,
  monthLabel,
  todayISO,
} from '../lib/format'
import { categoryOf } from '../lib/categories'
import {
  BUCKETS,
  type BucketId,
  type Account,
  type BucketLimits,
  type Expense,
  type RecurringPayment,
} from '../types'

type Props = {
  expenses: Priced[]
  month: string
  budgetPaise: number
  bucketLimits: BucketLimits
  recurringPayments: RecurringPayment[]
  accounts: Account[]
  defaultCurrency: string
  rates: Rates | null
  onMonthChange: (month: string) => void
  onEdit: (expense: Expense) => void
  onAdd: () => void
  onSaveRecurring: (payment: RecurringPayment) => void
  onDeleteRecurring: (id: string) => void
}

export default function Home({
  expenses,
  month,
  budgetPaise,
  bucketLimits,
  recurringPayments,
  accounts,
  defaultCurrency,
  rates,
  onMonthChange,
  onEdit,
  onAdd,
  onSaveRecurring,
  onDeleteRecurring,
}: Props) {
  const [homeTab, setHomeTab] = useState<'overview' | 'recurring'>('overview')
  const [pickingMonth, setPickingMonth] = useState(false)
  const monthExpenses = useMemo(
    () =>
      expenses
        .filter((e) => e.date.startsWith(month))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [expenses, month],
  )

  const spendExpenses = monthExpenses.filter(
    (e) => e.kind === 'expense' && e.bucket !== 'savings',
  )
  const income = monthExpenses
    .filter((expense) => expense.kind === 'income')
    .reduce((sum, expense) => sum + baseOf(expense), 0)
  const spent = spendExpenses.reduce((sum, e) => sum + baseOf(e), 0)
  const left = budgetPaise - spent
  const progress =
    budgetPaise > 0 ? Math.min(100, Math.round((spent / budgetPaise) * 100)) : 0

  const byCategory = useMemo(() => {
    const totals = new Map<string, number>()
    for (const e of spendExpenses) {
      totals.set(e.category, (totals.get(e.category) ?? 0) + baseOf(e))
    }
    return [...totals.entries()]
      .map(([id, total]) => ({ category: categoryOf(id), total }))
      .sort((a, b) => b.total - a.total)
  }, [spendExpenses])

  const bucketSpent = useMemo(() => {
    const totals: Record<BucketId, number> = { need: 0, want: 0, savings: 0 }
    for (const e of monthExpenses) {
      if (e.kind === 'expense') totals[e.bucket] += baseOf(e)
    }
    return totals
  }, [monthExpenses])

  const recent = useMemo(() => {
    const recurring = monthExpenses.filter((expense) =>
      Boolean(expense.recurringPaymentId),
    )
    const regular = monthExpenses.filter(
      (expense) => !expense.recurringPaymentId,
    )
    const recurringSlots = Math.min(2, recurring.length)
    return [...recurring.slice(0, recurringSlots), ...regular]
      .slice(0, 5)
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
      )
  }, [monthExpenses])
  const isFuture = month >= currentMonthKey()
  const allSpending = expenses
    .filter(
      (expense) => expense.kind === 'expense' && expense.bucket !== 'savings',
    )
    .reduce((sum, expense) => sum + baseOf(expense), 0)
  const allSavings = expenses
    .filter(
      (expense) => expense.kind === 'expense' && expense.bucket === 'savings',
    )
    .reduce((sum, expense) => sum + baseOf(expense), 0)
  const allLoans = expenses
    .filter((expense) => {
      if (expense.kind !== 'expense') return false
      const category = categoryOf(expense.category)
      return (
        expense.category.toLowerCase() === 'loan' ||
        category.label.trim().toLowerCase() === 'loan'
      )
    })
    .reduce((sum, expense) => sum + baseOf(expense), 0)
  const today = todayISO()
  const futureLoanPayments = recurringPayments.reduce((total, payment) => {
    if (payment.kind !== 'expense') return total
    const category = categoryOf(payment.category)
    if (
      payment.category.toLowerCase() !== 'loan' &&
      category.label.trim().toLowerCase() !== 'loan'
    ) {
      return total
    }
    const todayMonth = today.slice(0, 7)
    let scheduledMonth = todayMonth < payment.startDate.slice(0, 7)
      ? payment.startDate.slice(0, 7)
      : todayMonth
    const endMonth = payment.endDate
      ? payment.endDate.slice(0, 7)
      : addMonths(todayMonth, 6)
    let paymentTotal = total
    for (
      ;
      scheduledMonth <= endMonth;
      scheduledMonth = addMonths(scheduledMonth, 1)
    ) {
      const date = occurrenceDate(payment, scheduledMonth)
      if (!date || date <= today) continue
      const amount = convertMinor(
        payment.amountPaise,
        payment.currency,
        defaultCurrency,
        rates,
      )
      if (amount !== null) paymentTotal += amount
    }
    return paymentTotal
  }, 0)
  const allIncome = expenses
    .filter((expense) => expense.kind === 'income')
    .reduce((sum, expense) => sum + baseOf(expense), 0)
  const convertedBalances = accounts
    .filter((account) => account.balancePaise > 0)
    .map((account) => ({
      account,
      amount: convertMinor(
        account.balancePaise,
        account.currency,
        defaultCurrency,
        rates,
      ),
    }))
  const missingBalanceRate = convertedBalances.some(
    ({ amount }) => amount === null,
  )
  const openingBalances = convertedBalances.reduce(
    (sum, { account, amount }) =>
      sum +
      (amount === null
        ? 0
        : account.type === 'credit'
          ? -amount
          : amount),
    0,
  )
  const netWorth =
    openingBalances +
    allIncome +
    allSavings -
    allSpending -
    allLoans -
    futureLoanPayments
  const hasOpeningBalances = accounts.some((account) => account.balancePaise > 0)

  return (
    <div className="view">
      <header className="topbar">
        <div className="brand-row">
          <p className="eyebrow">Moneta</p>
          <VersionBadge />
        </div>
        <div className="month-nav">
          <button
            type="button"
            className="month-btn"
            aria-label="Previous month"
            onClick={() => onMonthChange(addMonths(month, -1))}
          >
            ‹
          </button>
          <h1>
            <button
              type="button"
              className="month-title-btn"
              aria-label={`Choose month, currently ${monthLabel(month)}`}
              onClick={() => setPickingMonth(true)}
            >
              {monthLabel(month)}
            </button>
          </h1>
          <button
            type="button"
            className="month-btn"
            aria-label="Next month"
            disabled={isFuture}
            onClick={() => onMonthChange(addMonths(month, 1))}
          >
            ›
          </button>
        </div>
      </header>

      <div className="home-tabs" role="tablist" aria-label="Home view">
        <button
          type="button"
          role="tab"
          aria-selected={homeTab === 'overview'}
          onClick={() => setHomeTab('overview')}
        >
          Overview
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={homeTab === 'recurring'}
          onClick={() => setHomeTab('recurring')}
        >
          Recurring
        </button>
      </div>

      {homeTab === 'overview' ? (
        <>
      <section className="budget-card">
        <p className="budget-label">Spent this month</p>
        <p className="budget-amount">{formatMoney(spent)}</p>
        <div
          className="progress"
          role="progressbar"
          aria-label="Budget used"
          aria-valuemin={0}
          aria-valuemax={budgetPaise}
          aria-valuenow={spent}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className="budget-meta">
          <span>Budget {formatMoney(budgetPaise)}</span>
          <span className={left < 0 ? 'over' : undefined}>
            {left >= 0
              ? `${formatMoney(left)} left`
              : `${formatMoney(-left)} over`}
          </span>
        </div>
        {income > 0 && (
          <div className="budget-income">Income this month · {formatMoney(income)}</div>
        )}
      </section>

          <section className="card pad net-worth-card">
            <div className="net-worth-head">
              <div>
                <p className="budget-label">Estimated net worth</p>
                <p className="net-worth-amount">{formatMoney(netWorth)}</p>
              </div>
              <span className="net-worth-chip">All time</span>
            </div>
            <div className="net-worth-breakdown">
              <span>Balances {formatMoney(openingBalances)}</span>
              <span>+ Income {formatMoney(allIncome)}</span>
              <span>+ Saved {formatMoney(allSavings)}</span>
              <span>− Spent {formatMoney(allSpending)}</span>
            </div>
            {!hasOpeningBalances && (
              <p className="net-worth-hint">
                Add opening balances in Accounts for a more accurate estimate.
              </p>
            )}
            {missingBalanceRate && (
              <p className="net-worth-hint">
                Some account balances need an exchange rate before they can be counted.
              </p>
            )}
          </section>

      <CurrencyNote expenses={monthExpenses} />

      <div className="section-head">
        <h2>Needs, wants and savings</h2>
        <span>Limits</span>
      </div>
      <section className="card pad bucket-card">
        {BUCKETS.map((bucket) => {
          const spentHere = bucketSpent[bucket.id]
          const limit = bucketLimits[bucket.id]
          const isSavings = bucket.id === 'savings'
          const over = !isSavings && spentHere > limit
          const pct =
            limit > 0 ? Math.min(100, Math.round((spentHere / limit) * 100)) : 0
          return (
            <div className="bucket-row" key={bucket.id}>
              <div className="bucket-head">
                <span className="bucket-name">
                  <span
                    className="bucket-dot"
                    style={{ background: bucket.color }}
                    aria-hidden="true"
                  />
                  {bucket.label}
                </span>
                <span className={`bucket-amount${over ? ' over' : ''}`}>
                  {formatMoney(spentHere)}{' '}
                  <span className="bucket-limit">of {formatMoney(limit)}</span>
                </span>
              </div>
              <span className="bucket-bar">
                <span
                  style={{
                    width: `${pct}%`,
                    background: over ? 'var(--danger)' : bucket.color,
                  }}
                />
              </span>
              {over && (
                <span className="bucket-over">
                  {formatMoney(spentHere - limit)} over limit
                </span>
              )}
              {isSavings && (
                <span className={`saved-note${spentHere >= limit ? ' met' : ''}`}>
                  {spentHere >= limit
                    ? 'Savings goal met'
                    : `${formatMoney(limit - spentHere)} to go`}
                </span>
              )}
            </div>
          )
        })}
      </section>

      {monthExpenses.length === 0 ? (
        <section className="card empty">
          <p>No expenses in {monthLabel(month)} yet.</p>
          <button type="button" className="btn primary" onClick={onAdd}>
            Add an expense
          </button>
        </section>
      ) : (
        <>
          {spendExpenses.length > 0 && (
            <>
              <div className="section-head">
                <h2>Where it went</h2>
                <span>{countLabel(spendExpenses.length, 'expense')}</span>
              </div>
              <section className="card">
                {byCategory.map(({ category, total }) => (
                  <div className="cat-row" key={category.id}>
                    <span className="cat-name">
                      <span aria-hidden="true">{category.emoji}</span>
                      {category.label}
                    </span>
                    <span className="cat-total">{formatMoney(total)}</span>
                    <span className="cat-bar">
                      <span
                        style={{
                          width: `${Math.round((total / spent) * 100)}%`,
                          background: category.color,
                        }}
                      />
                    </span>
                  </div>
                ))}
              </section>
            </>
          )}

          <div className="section-head">
            <h2>Recent</h2>
            <span>
              <button type="button" className="link-btn" onClick={onAdd}>
                Add
              </button>
            </span>
          </div>
          <section className="card">
            {recent.map((expense) => (
              <ExpenseRow
                key={expense.id}
                expense={expense}
                onClick={onEdit}
              />
            ))}
          </section>
        </>
      )}
        </>
      ) : (
        <RecurringView
          payments={recurringPayments}
          accounts={accounts}
          defaultCurrency={defaultCurrency}
          rates={rates}
          onSave={onSaveRecurring}
          onDelete={onDeleteRecurring}
        />
      )}
      {pickingMonth && (
        <MonthPicker
          value={month}
          max={currentMonthKey()}
          onChange={onMonthChange}
          onClose={() => setPickingMonth(false)}
        />
      )}
    </div>
  )
}
