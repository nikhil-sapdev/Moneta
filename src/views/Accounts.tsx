import { useEffect, useMemo, useState, type FormEvent } from 'react'
import CurrencyOptions from '../components/CurrencyOptions'
import {
  baseOf,
  formatMoney,
  getDefaultCurrency,
  type Priced,
  parseAmount,
  toInputAmount,
} from '../lib/currency'
import { currentMonthKey, monthLabel } from '../lib/format'
import {
  ACCOUNT_TYPES,
  accountTypeOf,
  type Account,
  type AccountType,
} from '../types'
import { APP_VERSION } from '../lib/version'

const MAX_ACCOUNT_NAME = 40

type Props = {
  accounts: Account[]
  expenses: Priced[]
  defaultCurrency: string
  onAdd: (account: Account) => void
  onUpdate: (account: Account) => void
}

type FormMode = { account: Account | null }

export default function Accounts({
  accounts,
  expenses,
  defaultCurrency,
  onAdd,
  onUpdate,
}: Props) {
  const [formMode, setFormMode] = useState<FormMode | null>(null)
  const [name, setName] = useState('')
  const [type, setType] = useState<AccountType>('checking')
  const [balance, setBalance] = useState('0')
  const [balanceCurrency, setBalanceCurrency] = useState(defaultCurrency)
  const [error, setError] = useState('')
  const month = currentMonthKey()
  const currency = getDefaultCurrency()

  const stats = useMemo(() => {
    const totals = new Map<string, { spent: number; count: number }>()
    for (const account of accounts) {
      totals.set(account.id, { spent: 0, count: 0 })
    }
    for (const expense of expenses) {
      if (!expense.date.startsWith(month) || expense.bucket === 'savings') {
        continue
      }
      const current = totals.get(expense.accountId)
      if (!current) continue
      current.spent += baseOf(expense)
      current.count++
    }
    return totals
  }, [accounts, expenses, month])

  useEffect(() => {
    if (!formMode) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFormMode(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [formMode])

  function openAdd() {
    setName('')
    setType('checking')
    setBalance('0')
    setBalanceCurrency(defaultCurrency)
    setError('')
    setFormMode({ account: null })
  }

  function openEdit(account: Account) {
    setName(account.name)
    setType(account.type)
    setBalance(toInputAmount(account.balancePaise, account.currency))
    setBalanceCurrency(account.currency)
    setError('')
    setFormMode({ account })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Enter an account name.')
      return
    }
    const openingBalance =
      balance.trim() === '' || Number(balance.replace(',', '.')) === 0
        ? 0
        : parseAmount(balance, balanceCurrency)
    if (openingBalance === null) {
      setError('Enter a valid starting balance.')
      return
    }
    if (
      accounts.some(
        (account) =>
          account.id !== formMode?.account?.id &&
          account.name.toLowerCase() === trimmed.toLowerCase(),
      )
    ) {
      setError('An account with that name already exists.')
      return
    }

    if (formMode?.account) {
      onUpdate({
        ...formMode.account,
        name: trimmed,
        type,
        balancePaise: openingBalance,
        currency: balanceCurrency,
      })
    } else {
      onAdd({
        id: crypto.randomUUID(),
        name: trimmed,
        type,
        balancePaise: openingBalance,
        currency: balanceCurrency,
      })
    }
    setFormMode(null)
  }

  return (
    <div className="view">
      <header className="topbar">
        <div className="brand-row">
          <p className="eyebrow">Moneta</p>
          <span className="app-version">v{APP_VERSION}</span>
        </div>
        <h1>Accounts</h1>
        <p className="page-sub">
          {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'} ·{' '}
          {monthLabel(month)}
        </p>
      </header>

      <div className="section-head">
        <h2>Your accounts</h2>
        <button type="button" className="btn primary account-new" onClick={openAdd}>
          + Add account
        </button>
      </div>
      <section className="card accounts-list">
        {accounts.map((account) => {
          const kind = accountTypeOf(account.type)
          const total = stats.get(account.id) ?? { spent: 0, count: 0 }
          return (
            <div className="account-row" key={account.id}>
              <span className="account-icon" aria-hidden="true">
                {kind.icon}
              </span>
              <span className="account-copy">
                <span className="account-name">{account.name}</span>
                <span className="account-type">
                  {kind.label} · {total.count}{' '}
                  {total.count === 1 ? 'expense' : 'expenses'} this month
                  <br />
                  Starting balance: {formatMoney(account.balancePaise, account.currency)}
                </span>
              </span>
              <span className="account-total">
                {formatMoney(total.spent, currency)}
              </span>
              <button
                type="button"
                className="account-edit"
                aria-label={`Edit ${account.name}`}
                onClick={() => openEdit(account)}
              >
                Edit
              </button>
            </div>
          )
        })}
      </section>

      <p className="footnote">
        Pick an account whenever you add or edit an expense. Cash, savings,
        bank accounts and credit cards stay organized separately.
      </p>

      {formMode && (
        <div className="overlay center" onClick={() => setFormMode(null)}>
          <form
            className="account-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-form-title"
            onClick={(event) => event.stopPropagation()}
            onSubmit={submit}
          >
            <div className="sheet-head">
              <h2 id="account-form-title">
                {formMode.account ? 'Edit account' : 'Add account'}
              </h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close"
                onClick={() => setFormMode(null)}
              >
                ✕
              </button>
            </div>
            <label className="field-label" htmlFor="account-name">
              Account name
            </label>
            <input
              id="account-name"
              className="input"
              value={name}
              maxLength={MAX_ACCOUNT_NAME}
              placeholder="Main savings"
              autoFocus
              onChange={(event) => {
                setName(event.target.value)
                setError('')
              }}
            />
            <label className="field-label" htmlFor="account-type">
              Account type
            </label>
            <select
              id="account-type"
              className="input"
              value={type}
              onChange={(event) => setType(event.target.value as AccountType)}
            >
              {ACCOUNT_TYPES.map((kind) => (
                <option key={kind.id} value={kind.id}>
                  {kind.label}
                </option>
              ))}
            </select>
            <div className="field-row recurring-fields">
              <div>
                <label className="field-label" htmlFor="account-balance-currency">
                  Balance currency
                </label>
                <select
                  id="account-balance-currency"
                  className="input"
                  value={balanceCurrency}
                  onChange={(event) => setBalanceCurrency(event.target.value)}
                >
                  <CurrencyOptions />
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="account-opening-balance">
                  Starting balance
                </label>
                <input
                  id="account-opening-balance"
                  className="input"
                  inputMode="decimal"
                  value={balance}
                  onChange={(event) => setBalance(event.target.value)}
                />
              </div>
            </div>
            <p className="hint">
              For a credit card, enter the amount owed. Opening balances are
              used to estimate net worth.
            </p>
            {error && <p className="form-error">{error}</p>}
            <div className="account-form-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setFormMode(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn primary">
                {formMode.account ? 'Save changes' : 'Add account'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
