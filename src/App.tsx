import { useEffect, useMemo, useRef, useState } from 'react'
import { currentMonthKey } from './lib/format'
import { replacementCategory, setCategoryList } from './lib/categories'
import { priceExpenses, rescale, setDefaultCurrency } from './lib/currency'
import { useRates } from './lib/rates'
import { loadState, saveState } from './lib/storage'
import { useCloudSync } from './lib/useCloudSync'
import { markVersionSeen, pendingVersion } from './lib/update'
import { type AppState, type Category, type Expense } from './types'
import UpdateNotice from './components/UpdateNotice'
import Accounts from './views/Accounts'
import ExpenseSheet from './views/ExpenseSheet'
import History from './views/History'
import Home from './views/Home'
import SettingsView from './views/SettingsView'

type Tab = 'home' | 'history' | 'accounts' | 'settings'

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 10.5 12 4l8 6.5V20h-5v-5H9v5H4v-9.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function HistoryIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 6h14M5 12h14M5 18h9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function AccountIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3.5 9.2h17M5 9.2v9.3m4.7-9.3v9.3m4.6-9.3v9.3M19 9.2v9.3M3 20h18M12 3l9 5H3l9-5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState())
  const [tab, setTab] = useState<Tab>('home')
  const [month, setMonth] = useState(currentMonthKey)
  const [sheet, setSheet] = useState<{ expense: Expense | null } | null>(null)
  const [toast, setToast] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [updateVersion, setUpdateVersion] = useState<string | null>(
    pendingVersion,
  )

  const cloud = useCloudSync(state, setState)

  const hasOtherCurrency =
    state.expenses.some((e) => e.currency !== state.defaultCurrency) ||
    state.recurringPayments.some(
      (payment) => payment.currency !== state.defaultCurrency,
    )
  const rates = useRates(hasOtherCurrency)
  const priced = useMemo(
    () => priceExpenses(state.expenses, state.defaultCurrency, rates),
    [state.expenses, state.defaultCurrency, rates],
  )

  // Children read categories and the currency while they render, so this
  // runs before them.
  setCategoryList(state.categories)
  setDefaultCurrency(state.defaultCurrency)

  useEffect(() => {
    saveState(state)
  }, [state])

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const applyTheme = () => {
      const resolved =
        state.theme === 'system'
          ? media.matches
            ? 'dark'
            : 'light'
          : state.theme
      document.documentElement.dataset.theme = resolved
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', resolved === 'dark' ? '#111712' : '#0e7a4f')
    }
    applyTheme()
    media.addEventListener('change', applyTheme)
    return () => media.removeEventListener('change', applyTheme)
  }, [state.theme])

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    },
    [],
  )

  function notify(message: string) {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2200)
  }

  function addCategory(category: Category) {
    setState((current) => ({
      ...current,
      categories: [...current.categories, category],
    }))
  }

  function updateCategory(category: Category) {
    const label = category.label.trim()
    if (label === '') return
    setState((current) => ({
      ...current,
      categories: current.categories.map((item) =>
        item.id === category.id
          ? { ...item, label, emoji: category.emoji || item.emoji }
          : item,
      ),
    }))
  }

  function deleteCategory(id: string) {
    setState((current) => {
      if (current.categories.length <= 1) return current
      const remaining = current.categories.filter((item) => item.id !== id)
      const target = replacementCategory(remaining, id)
      return {
        ...current,
        categories: remaining,
        expenses: current.expenses.map((expense) =>
          expense.category === id
            ? { ...expense, category: target.id, updatedAt: Date.now() }
            : expense,
        ),
      }
    })
  }

  function changeDefaultCurrency(code: string) {
    if (code === state.defaultCurrency) return
    notify('Default currency updated')
    setState((current) => {
      if (current.defaultCurrency === code) return current
      const from = current.defaultCurrency
      return {
        ...current,
        defaultCurrency: code,
        monthlyBudgetPaise: rescale(current.monthlyBudgetPaise, from, code),
        bucketLimits: {
          need: rescale(current.bucketLimits.need, from, code),
          want: rescale(current.bucketLimits.want, from, code),
          savings: rescale(current.bucketLimits.savings, from, code),
        },
      }
    })
  }

  function closeUpdateNotice() {
    if (updateVersion) markVersionSeen(updateVersion)
    setUpdateVersion(null)
  }

  function saveExpense(expense: Expense) {
    const exists = state.expenses.some((item) => item.id === expense.id)
    notify(exists ? 'Expense updated' : 'Expense added')
    setState((current) => {
      const existing = current.expenses.some((e) => e.id === expense.id)
      return {
        ...current,
        expenses: existing
          ? current.expenses.map((e) => (e.id === expense.id ? expense : e))
          : [...current.expenses, expense],
      }
    })
    setMonth(expense.date.slice(0, 7))
    setSheet(null)
  }

  function deleteExpense(id: string) {
    notify('Expense deleted')
    setState((current) => ({
      ...current,
      expenses: current.expenses.filter((e) => e.id !== id),
    }))
    setSheet(null)
  }

  return (
    <div className="app">
      {tab === 'home' && (
        <Home
          expenses={priced}
          month={month}
          budgetPaise={state.monthlyBudgetPaise}
          bucketLimits={state.bucketLimits}
          recurringPayments={state.recurringPayments}
          accounts={state.accounts}
          defaultCurrency={state.defaultCurrency}
          rates={rates}
          onMonthChange={setMonth}
          onEdit={(expense) => setSheet({ expense })}
          onAdd={() => setSheet({ expense: null })}
          onSaveRecurring={(payment) => {
            const exists = state.recurringPayments.some(
              (item) => item.id === payment.id,
            )
            setState((current) => ({
              ...current,
              recurringPayments: exists
                ? current.recurringPayments.map((item) =>
                    item.id === payment.id ? payment : item,
                  )
                : [...current.recurringPayments, payment],
            }))
            notify(
              exists ? 'Recurring payment updated' : 'Recurring payment added',
            )
          }}
          onDeleteRecurring={(id) => {
            setState((current) => ({
              ...current,
              recurringPayments: current.recurringPayments.filter(
                (payment) => payment.id !== id,
              ),
            }))
            notify('Recurring payment deleted')
          }}
        />
      )}

      {tab === 'history' && (
        <History
          expenses={priced}
          accounts={state.accounts}
          onEdit={(expense) => setSheet({ expense })}
          onAdd={() => setSheet({ expense: null })}
          onPickMonth={(next) => {
            setMonth(next)
            setTab('home')
          }}
        />
      )}

      {tab === 'accounts' && (
        <Accounts
          accounts={state.accounts}
          expenses={priced}
          onAdd={(account) => {
            setState((current) => ({
              ...current,
              accounts: [...current.accounts, account],
            }))
            notify('Account added')
          }}
          onUpdate={(account) => {
            setState((current) => ({
              ...current,
              accounts: current.accounts.map((item) =>
                item.id === account.id ? account : item,
              ),
            }))
            notify('Account updated')
          }}
        />
      )}

      {tab === 'settings' && (
        <SettingsView
          state={state}
          cloud={cloud}
          onNotify={notify}
          onThemeChange={(theme) => {
            setState((current) => ({ ...current, theme }))
            notify('Appearance updated')
          }}
          onDefaultCurrencyChange={changeDefaultCurrency}
          onBudgetChange={(paise) => {
            setState((current) => ({ ...current, monthlyBudgetPaise: paise }))
          }}
          onLimitsChange={(limits) =>
            setState((current) => ({ ...current, bucketLimits: limits }))
          }
          onAddCategory={addCategory}
          onUpdateCategory={updateCategory}
          onDeleteCategory={deleteCategory}
          onImport={(next) => setState(next)}
          onClear={() =>
            setState((current) => ({
              ...current,
              expenses: [],
              recurringPayments: [],
            }))
          }
        />
      )}

      <nav className="nav" aria-label="Main">
        <button
          type="button"
          className={tab === 'home' ? 'active' : ''}
          aria-current={tab === 'home' ? 'page' : undefined}
          onClick={() => setTab('home')}
        >
          <HomeIcon />
          Home
        </button>
        <button
          type="button"
          className={tab === 'history' ? 'active' : ''}
          aria-current={tab === 'history' ? 'page' : undefined}
          onClick={() => setTab('history')}
        >
          <HistoryIcon />
          History
        </button>

        <button
          type="button"
          className={tab === 'accounts' ? 'active' : ''}
          aria-current={tab === 'accounts' ? 'page' : undefined}
          onClick={() => setTab('accounts')}
        >
          <AccountIcon />
          Accounts
        </button>
        <button
          type="button"
          className={tab === 'settings' ? 'active' : ''}
          aria-current={tab === 'settings' ? 'page' : undefined}
          onClick={() => setTab('settings')}
        >
          <SettingsIcon />
          Settings
        </button>
      </nav>

      <button
        type="button"
        className="fab"
        aria-label="Add expense"
        onClick={() => setSheet({ expense: null })}
      >
        <span aria-hidden="true">+</span>
      </button>

      <div className={`toast${toast ? ' show' : ''}`} role="status" aria-live="polite">
        {toast && (
          <>
            <span className="toast-check" aria-hidden="true">✓</span>
            {toast}
          </>
        )}
      </div>

      {updateVersion && (
        <UpdateNotice
          version={updateVersion}
          onClose={closeUpdateNotice}
        />
      )}

      {sheet && (
        <ExpenseSheet
          expense={sheet.expense}
          defaultCurrency={state.defaultCurrency}
          accounts={state.accounts}
          onClose={() => setSheet(null)}
          onSave={saveExpense}
          onDelete={deleteExpense}
        />
      )}
    </div>
  )
}
