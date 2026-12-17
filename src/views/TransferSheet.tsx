import { useEffect, useState, type FormEvent } from 'react'
import CurrencyOptions from '../components/CurrencyOptions'
import {
  currencySymbol,
  parseAmount,
  toInputAmount,
} from '../lib/currency'
import { todayISO } from '../lib/format'
import type { Account, Transfer } from '../types'

type Props = {
  transfer: Transfer | null
  accounts: Account[]
  defaultCurrency: string
  onClose: () => void
  onSave: (transfer: Transfer) => void
  onDelete: (id: string) => void
}

export default function TransferSheet({
  transfer,
  accounts,
  defaultCurrency,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const [fromAccountId, setFromAccountId] = useState(
    transfer?.fromAccountId ?? accounts[0].id,
  )
  const [toAccountId, setToAccountId] = useState(
    transfer?.toAccountId ?? accounts.find((account) => account.id !== accounts[0].id)?.id ?? accounts[0].id,
  )
  const [amount, setAmount] = useState(
    transfer ? toInputAmount(transfer.amountPaise, transfer.currency) : '',
  )
  const [currency, setCurrency] = useState(transfer?.currency ?? defaultCurrency)
  const [date, setDate] = useState(transfer?.date ?? todayISO())
  const [note, setNote] = useState(transfer?.note ?? '')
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
    if (fromAccountId === toAccountId) {
      setError('Choose two different accounts.')
      return
    }
    if (minor === null) {
      setError('Enter an amount above zero.')
      return
    }
    if (!date) {
      setError('Pick a transfer date.')
      return
    }
    onSave({
      id: transfer?.id ?? crypto.randomUUID(),
      amountPaise: minor,
      currency,
      fromAccountId,
      toAccountId,
      date,
      note: note.trim(),
      createdAt: transfer?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    })
  }

  function remove() {
    if (!transfer) return
    if (window.confirm('Delete this transfer?')) onDelete(transfer.id)
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={transfer ? 'Edit transfer' : 'New transfer'}
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <h2>{transfer ? 'Edit transfer' : 'Transfer between accounts'}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <label className="sr-only" htmlFor="transfer-amount">Amount</label>
        <div className="amount-field">
          <span className="prefix" aria-hidden="true">{currencySymbol(currency)}</span>
          <input id="transfer-amount" value={amount} inputMode="decimal" placeholder="0" autoFocus onChange={(event) => setAmount(event.target.value)} />
        </div>

        <label className="field-label" htmlFor="transfer-currency">Currency</label>
        <select id="transfer-currency" className="input" value={currency} onChange={(event) => setCurrency(event.target.value)}>
          <CurrencyOptions />
        </select>

        <div className="field-row transfer-account-fields">
          <div>
            <label className="field-label" htmlFor="transfer-from">From</label>
            <select id="transfer-from" className="input" value={fromAccountId} onChange={(event) => setFromAccountId(event.target.value)}>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="transfer-to">To</label>
            <select id="transfer-to" className="input" value={toAccountId} onChange={(event) => setToAccountId(event.target.value)}>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
            </select>
          </div>
        </div>

        <div className="field-row transfer-account-fields">
          <div>
            <label className="field-label" htmlFor="transfer-date">Date</label>
            <input id="transfer-date" className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="transfer-note">Note <span className="optional">(optional)</span></label>
            <input id="transfer-note" className="input" value={note} maxLength={120} placeholder="Move to savings" onChange={(event) => setNote(event.target.value)} />
          </div>
        </div>
        <p className="hint">Transfers move money between accounts and do not count as spending or income.</p>
        {error && <p className="form-error">{error}</p>}
        <div className="sheet-actions">
          {transfer && <button type="button" className="btn danger" onClick={remove}>Delete</button>}
          <button type="submit" className="btn primary">{transfer ? 'Save changes' : 'Transfer money'}</button>
        </div>
      </form>
    </div>
  )
}
