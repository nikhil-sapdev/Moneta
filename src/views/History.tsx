import { useMemo, useState } from 'react'
import SearchField from '../components/SearchField'
import CategoryPie from '../components/CategoryPie'
import ExpenseRow from '../components/ExpenseRow'
import MonthChart from '../components/MonthChart'
import CurrencyNote from '../components/CurrencyNote'
import { baseOf, formatMoney, type Priced } from '../lib/currency'
import { categoryOf } from '../lib/categories'
import MonthPicker from '../components/MonthPicker'
import { addMonths, countLabel, currentMonthKey, monthLabel } from '../lib/format'
import { APP_VERSION } from '../lib/version'
import type { Account, Expense } from '../types'

type Props = {
  expenses: Priced[]
  accounts: Account[]
  onEdit: (expense: Expense) => void
  onAdd: () => void
}

type Group = {
  month: string
  spent: number
  saved: number
  income: number
  items: Priced[]
}

export default function History({
  expenses,
  accounts,
  onEdit,
  onAdd,
}: Props) {
  const [query, setQuery] = useState('')
  const [pieMonth, setPieMonth] = useState('')
  const [pickingMonth, setPickingMonth] = useState(false)
  const accountNames = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.name])),
    [accounts],
  )
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return expenses
    return expenses.filter((expense) => {
      const category = categoryOf(expense.category)
      const account = accountNames.get(expense.accountId) ?? ''
      return [
        expense.note,
        expense.kind,
        category.label,
        category.emoji,
        expense.bucket,
        expense.currency,
        expense.date,
        account,
        formatMoney(expense.amountPaise, expense.currency),
      ].some((value) => value.toLowerCase().includes(needle))
    })
  }, [accountNames, expenses, query])
  const groups = useMemo<Group[]>(() => {
    const sorted = [...filtered].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
    )
    const map = new Map<string, Group>()
    for (const expense of sorted) {
      const month = expense.date.slice(0, 7)
      const group = map.get(month) ?? {
        month,
        spent: 0,
        saved: 0,
        income: 0,
        items: [],
      }
      if (expense.kind === 'income') group.income += baseOf(expense)
      else if (expense.bucket === 'savings') group.saved += baseOf(expense)
      else group.spent += baseOf(expense)
      group.items.push(expense)
      map.set(month, group)
    }
    return [...map.values()]
  }, [filtered])

  const spent = groups.reduce((sum, g) => sum + g.spent, 0)
  const saved = groups.reduce((sum, g) => sum + g.saved, 0)
  const income = groups.reduce((sum, g) => sum + g.income, 0)
  const selectedMonth = pieMonth || groups[0]?.month || currentMonthKey()
  const actualPieGroup = groups.find((group) => group.month === selectedMonth)
  const pieGroup: Group = actualPieGroup ?? {
    month: selectedMonth,
    spent: 0,
    saved: 0,
    income: 0,
    items: [],
  }
  const visibleGroups = query.trim()
    ? groups
    : actualPieGroup
      ? [actualPieGroup]
      : []

  return (
    <div className="view">
      <header className="topbar">
        <div className="brand-row">
          <p className="eyebrow">Moneta</p>
          <span className="app-version">v{APP_VERSION}</span>
        </div>
        <h1>History</h1>
        <p className="page-sub">
          {expenses.length === 0
            ? 'Nothing saved yet'
            : query.trim()
              ? `${countLabel(filtered.length, 'result')} found · ${formatMoney(spent)} spent` +
                (saved > 0 ? ` · ${formatMoney(saved)} saved` : '') +
                (income > 0 ? ` · ${formatMoney(income)} income` : '')
              : `${countLabel(expenses.length, 'record')} · ${formatMoney(spent)} spent` +
                (saved > 0 ? ` · ${formatMoney(saved)} saved` : '') +
                (income > 0 ? ` · ${formatMoney(income)} income` : '')}
        </p>
      </header>

      <SearchField
        id="history-search"
        label="Search expenses"
        placeholder="Search note, category, account or amount"
        value={query}
        onChange={setQuery}
      />

      <CurrencyNote expenses={filtered} />

      {groups.length > 0 && query.trim() === '' && (
        <>
          <div className="section-head">
            <h2>Spending by month</h2>
            <span>Last 6 months</span>
          </div>
          <MonthChart expenses={filtered} onPickMonth={setPieMonth} />
        </>
      )}

      {query.trim() === '' && (
        <>
          <div className="pie-month-nav" aria-label="Pie chart month">
            <button
              type="button"
              className="month-btn"
              aria-label="Previous month in pie chart"
              onClick={() => setPieMonth(addMonths(selectedMonth, -1))}
            >
              ‹
            </button>
            <button
              type="button"
              className="pie-month-title"
              aria-label={`Choose month, currently ${monthLabel(selectedMonth)}`}
              onClick={() => setPickingMonth(true)}
            >
              <span>Subcategory breakdown</span>
              <strong>{monthLabel(selectedMonth)}</strong>
            </button>
            <button
              type="button"
              className="month-btn"
              aria-label="Next month in pie chart"
              disabled={selectedMonth >= currentMonthKey()}
              onClick={() => setPieMonth(addMonths(selectedMonth, 1))}
            >
              ›
            </button>
          </div>
          {pieGroup.spent + pieGroup.saved > 0 ? (
            <CategoryPie expenses={pieGroup.items} />
          ) : (
            <section className="card empty compact">
              <p>No allocated spending in {monthLabel(pieGroup.month)}.</p>
            </section>
          )}
        </>
      )}

      {visibleGroups.length === 0 ? (
        <section className="card empty">
          <p>
            {query.trim()
              ? `No expenses match “${query.trim()}”.`
              : `No records in ${monthLabel(selectedMonth)}.`}
          </p>
          {query.trim() ? (
            <button type="button" className="btn" onClick={() => setQuery('')}>
              Clear search
            </button>
          ) : (
            <button type="button" className="btn primary" onClick={onAdd}>
              Add an expense
            </button>
          )}
        </section>
      ) : (
        visibleGroups.map((group) => (
          <section key={group.month}>
            <div className="section-head">
              <h2>{monthLabel(group.month)}</h2>
              <span>
                {formatMoney(group.spent)} spent
                {group.saved > 0 ? ` · ${formatMoney(group.saved)} saved` : ''}
                {group.income > 0 ? ` · ${formatMoney(group.income)} income` : ''}
              </span>
            </div>
            <div className="card">
              {group.items.map((expense) => (
                <ExpenseRow
                  key={expense.id}
                  expense={expense}
                  onClick={onEdit}
                />
              ))}
            </div>
          </section>
        ))
      )}
      {pickingMonth && (
        <MonthPicker
          value={selectedMonth}
          max={currentMonthKey()}
          onChange={setPieMonth}
          onClose={() => setPickingMonth(false)}
        />
      )}
    </div>
  )
}
