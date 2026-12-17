import { useMemo } from 'react'
import CategoryPie from '../components/CategoryPie'
import ExpenseRow from '../components/ExpenseRow'
import MonthChart from '../components/MonthChart'
import CurrencyNote from '../components/CurrencyNote'
import { baseOf, formatMoney, type Priced } from '../lib/currency'
import { countLabel, monthLabel } from '../lib/format'
import { APP_VERSION } from '../lib/version'
import type { Expense } from '../types'

type Props = {
  expenses: Priced[]
  onEdit: (expense: Expense) => void
  onAdd: () => void
  onPickMonth: (month: string) => void
}

type Group = { month: string; spent: number; saved: number; items: Priced[] }

export default function History({ expenses, onEdit, onAdd, onPickMonth }: Props) {
  const groups = useMemo<Group[]>(() => {
    const sorted = [...expenses].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
    )
    const map = new Map<string, Group>()
    for (const expense of sorted) {
      const month = expense.date.slice(0, 7)
      const group = map.get(month) ?? { month, spent: 0, saved: 0, items: [] }
      if (expense.bucket === 'savings') group.saved += baseOf(expense)
      else group.spent += baseOf(expense)
      group.items.push(expense)
      map.set(month, group)
    }
    return [...map.values()]
  }, [expenses])

  const spent = groups.reduce((sum, g) => sum + g.spent, 0)
  const saved = groups.reduce((sum, g) => sum + g.saved, 0)

  return (
    <div className="view">
      <header className="topbar">
        <div className="brand-row">
          <p className="eyebrow">Kharcha</p>
          <span className="app-version">v{APP_VERSION}</span>
        </div>
        <h1>History</h1>
        <p className="page-sub">
          {expenses.length === 0
            ? 'Nothing saved yet'
            : `${countLabel(expenses.length, 'expense')} · ${formatMoney(spent)} spent` +
              (saved > 0 ? ` · ${formatMoney(saved)} saved` : '')}
        </p>
      </header>

      <CurrencyNote expenses={expenses} />

      {groups.length > 0 && (
        <>
          <div className="section-head">
            <h2>Spending by month</h2>
            <span>Last 6 months</span>
          </div>
          <MonthChart expenses={expenses} onPickMonth={onPickMonth} />
        </>
      )}

      {groups.length === 0 ? (
        <section className="card empty">
          <p>Add your first expense. It shows up here.</p>
          <button type="button" className="btn primary" onClick={onAdd}>
            Add an expense
          </button>
        </section>
      ) : (
        groups.map((group) => (
          <section key={group.month}>
            <div className="section-head">
              <h2>{monthLabel(group.month)}</h2>
              <span>
                {formatMoney(group.spent)}
                {group.saved > 0 ? ` · ${formatMoney(group.saved)} saved` : ''}
              </span>
            </div>
            {group.spent > 0 && <CategoryPie expenses={group.items} />}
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
