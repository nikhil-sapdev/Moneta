import { useMemo, useState } from 'react'
import SearchField from '../components/SearchField'
import CategoryPie from '../components/CategoryPie'
import ExpenseRow from '../components/ExpenseRow'
import MonthChart from '../components/MonthChart'
import CurrencyNote from '../components/CurrencyNote'
import { baseOf, formatMoney, type Priced } from '../lib/currency'
import { categoryOf } from '../lib/categories'
import { countLabel, monthLabel } from '../lib/format'
import { APP_VERSION } from '../lib/version'
import type { Account, Expense } from '../types'

type Props = {
  expenses: Priced[]
  accounts: Account[]
  onEdit: (expense: Expense) => void
  onAdd: () => void
  onPickMonth: (month: string) => void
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
  onPickMonth,
}: Props) {
  const [query, setQuery] = useState('')
  const [pieMonth, setPieMonth] = useState('')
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
  const foundPieIndex = groups.findIndex((group) => group.month === pieMonth)
  const pieIndex = foundPieIndex >= 0 ? foundPieIndex : 0
  const pieGroup = groups[pieIndex]
  const visibleGroups = query.trim()
    ? groups
    : pieGroup
      ? [pieGroup]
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
          <MonthChart expenses={filtered} onPickMonth={onPickMonth} />
        </>
      )}

      {query.trim() === '' && pieGroup && (
        <>
          <div className="pie-month-nav" aria-label="Pie chart month">
            <button
              type="button"
              className="month-btn"
              aria-label="Previous month in pie chart"
              disabled={pieIndex >= groups.length - 1}
              onClick={() => setPieMonth(groups[pieIndex + 1].month)}
            >
              ‹
            </button>
            <div>
              <span>Subcategory breakdown</span>
              <strong>{monthLabel(pieGroup.month)}</strong>
            </div>
            <button
              type="button"
              className="month-btn"
              aria-label="Next month in pie chart"
              disabled={pieIndex <= 0}
              onClick={() => setPieMonth(groups[pieIndex - 1].month)}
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

      {groups.length === 0 ? (
        <section className="card empty">
          <p>
            {query.trim()
              ? `No expenses match “${query.trim()}”.`
              : 'Add your first expense. It shows up here.'}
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
    </div>
  )
}
