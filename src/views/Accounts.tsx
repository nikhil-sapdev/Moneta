import { useEffect, useMemo, useState, type FormEvent } from 'react'
import CurrencyOptions from '../components/CurrencyOptions'
import {
  baseOf,
  convertMinor,
  formatMoney,
  type Priced,
  parseAmount,
  toInputAmount,
} from '../lib/currency'
import { addMonths, currentMonthKey, formatDay, monthLabel } from '../lib/format'
import type { Rates } from '../lib/rates'
import {
  ACCOUNT_TYPES,
  accountTypeOf,
  type Account,
  type AccountType,
  type Transfer,
} from '../types'
import { APP_VERSION } from '../lib/version'
import TransferSheet from './TransferSheet'

const MAX_ACCOUNT_NAME = 40

type Props = {
  accounts: Account[]
  expenses: Priced[]
  transfers: Transfer[]
  defaultCurrency: string
  rates: Rates | null
  onAdd: (account: Account) => void
  onUpdate: (account: Account) => void
  onSaveTransfer: (transfer: Transfer) => void
  onDeleteTransfer: (id: string) => void
}

type FormMode = { account: Account | null }

export default function Accounts({
  accounts,
  expenses,
  transfers,
  defaultCurrency,
  rates,
  onAdd,
  onUpdate,
  onSaveTransfer,
  onDeleteTransfer,
}: Props) {
  const [formMode, setFormMode] = useState<FormMode | null>(null)
  const [name, setName] = useState('')
  const [type, setType] = useState<AccountType>('checking')
  const [balance, setBalance] = useState('0')
  const [balanceCurrency, setBalanceCurrency] = useState(defaultCurrency)
  const [error, setError] = useState('')
  const [transferSheet, setTransferSheet] = useState<Transfer | null | undefined>(undefined)
  const [transferMonth, setTransferMonth] = useState(currentMonthKey)
  const month = currentMonthKey()

  const stats = useMemo(() => {
    const totals = new Map<
      string,
      { spent: number; count: number; balance: number; missingRate: boolean }
    >()
    for (const account of accounts) {
      totals.set(account.id, {
        spent: 0,
        count: 0,
        balance: account.balancePaise,
        missingRate: false,
      })
    }
    for (const expense of expenses) {
      const current = totals.get(expense.accountId)
      const account = accounts.find((item) => item.id === expense.accountId)
      if (!current || !account) continue
      const amount = convertMinor(
        expense.amountPaise,
        expense.currency,
        account.currency,
        rates,
      )
      if (amount === null) {
        current.missingRate = true
      } else if (account.type === 'credit') {
        current.balance += expense.kind === 'income' ? -amount : amount
      } else {
        current.balance += expense.kind === 'income' ? amount : -amount
      }
      if (
        expense.date.startsWith(month) &&
        expense.kind === 'expense' &&
        expense.bucket !== 'savings'
      ) {
        current.spent += baseOf(expense)
        current.count++
      }
    }
    for (const transfer of transfers) {
      const from = totals.get(transfer.fromAccountId)
      const fromAccount = accounts.find(
        (account) => account.id === transfer.fromAccountId,
      )
      const to = totals.get(transfer.toAccountId)
      const toAccount = accounts.find(
        (account) => account.id === transfer.toAccountId,
      )
      if (!from || !to || !fromAccount || !toAccount) continue
      const outgoing = convertMinor(
        transfer.amountPaise,
        transfer.currency,
        fromAccount.currency,
        rates,
      )
      const incoming = convertMinor(
        transfer.amountPaise,
        transfer.currency,
        toAccount.currency,
        rates,
      )
      if (outgoing === null) from.missingRate = true
      else from.balance += fromAccount.type === 'credit' ? outgoing : -outgoing
      if (incoming === null) to.missingRate = true
      else to.balance += toAccount.type === 'credit' ? -incoming : incoming
    }
    return totals
  }, [accounts, expenses, month, rates, transfers])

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
          const total = stats.get(account.id) ?? {
            spent: 0,
            count: 0,
            balance: account.balancePaise,
            missingRate: false,
          }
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
                  {total.missingRate && ' · Rate unavailable'}
                </span>
              </span>
              <span className="account-total account-current">
                <span>{account.type === 'credit' ? 'Owed' : 'Balance'}</span>
                {formatMoney(total.balance, account.currency)}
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

      <div className="section-head transfers-head">
        <h2>Transfers</h2>
        <button
          type="button"
          className="btn primary account-new"
          disabled={accounts.length < 2}
          onClick={() => setTransferSheet(null)}
        >
          ⇄ Transfer
        </button>
      </div>
      {accounts.length < 2 && (
        <p className="hint transfer-hint">Add another account before transferring money.</p>
      )}
      <div className="transfer-month-nav">
        <button type="button" className="month-btn" aria-label="Previous transfer month" onClick={() => setTransferMonth(addMonths(transferMonth, -1))}>‹</button>
        <strong>{monthLabel(transferMonth)}</strong>
        <button type="button" className="month-btn" aria-label="Next transfer month" onClick={() => setTransferMonth(addMonths(transferMonth, 1))}>›</button>
      </div>
      <section className="card transfers-list">
        {transfers.filter((transfer) => transfer.date.startsWith(transferMonth)).length === 0 ? (
          <div className="empty compact"><p>No transfers in {monthLabel(transferMonth)}.</p></div>
        ) : transfers
          .filter((transfer) => transfer.date.startsWith(transferMonth))
          .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
          .map((transfer) => {
            const from = accounts.find((account) => account.id === transfer.fromAccountId)?.name ?? 'Account'
            const to = accounts.find((account) => account.id === transfer.toAccountId)?.name ?? 'Account'
            return (
              <button type="button" className="transfer-row" key={transfer.id} onClick={() => setTransferSheet(transfer)}>
                <span className="transfer-icon" aria-hidden="true">⇄</span>
                <span className="expense-text">
                  <span className="expense-title">{from} → {to}</span>
                  <span className="expense-sub">{transfer.note ? `${transfer.note} · ` : ''}{formatDay(transfer.date)}</span>
                </span>
                <span className="expense-amount">{formatMoney(transfer.amountPaise, transfer.currency)}</span>
              </button>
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
      {transferSheet !== undefined && (
        <TransferSheet
          transfer={transferSheet}
          accounts={accounts}
          defaultCurrency={defaultCurrency}
          onClose={() => setTransferSheet(undefined)}
          onSave={(transfer) => {
            onSaveTransfer(transfer)
            setTransferSheet(undefined)
          }}
          onDelete={(id) => {
            onDeleteTransfer(id)
            setTransferSheet(undefined)
          }}
        />
      )}

    </div>
  )
}
