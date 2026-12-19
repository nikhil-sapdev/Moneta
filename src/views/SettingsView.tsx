import { useEffect, useRef, useState } from 'react'
import { makeCategory, MAX_CATEGORY_LABEL } from '../lib/categories'
import CurrencyOptions from '../components/CurrencyOptions'
import SearchField from '../components/SearchField'
import {
  currencySymbol,
  formatMoney,
  parseAmount,
  toInputAmount,
} from '../lib/currency'
import { countLabel } from '../lib/format'
import { checkForUpdates } from '../lib/updates'
import { exportState, normalizeState } from '../lib/storage'
import type { CloudSync } from '../lib/useCloudSync'
import { APP_VERSION } from '../lib/version'
import {
  BUCKETS,
  type AppState,
  type BucketId,
  type BucketLimits,
  type Category,
  type ThemePreference,
} from '../types'

type InstallEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

type Props = {
  state: AppState
  cloud: CloudSync
  onDefaultCurrencyChange: (code: string) => void
  onBudgetChange: (paise: number) => void
  onLimitsChange: (limits: BucketLimits) => void
  onAddCategory: (category: Category) => void
  onUpdateCategory: (category: Category) => void
  onDeleteCategory: (id: string) => void
  onImport: (state: AppState) => void
  onClear: () => void
  onNotify: (message: string) => void
  onThemeChange: (theme: ThemePreference) => void
}

function syncText(cloud: CloudSync): string {
  if (cloud.error) return cloud.error
  if (cloud.status === 'syncing') return 'Syncing…'
  if (cloud.status === 'offline') return 'Offline. Will sync when back online.'
  if (cloud.lastSynced) {
    return `Synced at ${new Date(cloud.lastSynced).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    })}`
  }
  return 'Waiting to sync…'
}

export default function SettingsView({
  state,
  cloud,
  onDefaultCurrencyChange,
  onBudgetChange,
  onLimitsChange,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onImport,
  onClear,
  onNotify,
  onThemeChange,
}: Props) {
  const currency = state.defaultCurrency
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [budget, setBudget] = useState(
    toInputAmount(state.monthlyBudgetPaise, currency),
  )
  const [budgetError, setBudgetError] = useState('')
  const [limits, setLimits] = useState<Record<BucketId, string>>({
    need: toInputAmount(state.bucketLimits.need, currency),
    want: toInputAmount(state.bucketLimits.want, currency),
    savings: toInputAmount(state.bucketLimits.savings, currency),
  })
  const [limitsError, setLimitsError] = useState('')
  const [limitsSaved, setLimitsSaved] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [editLabel, setEditLabel] = useState('')
  const [editEmoji, setEditEmoji] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [newEmoji, setNewEmoji] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [categoryOk, setCategoryOk] = useState('')
  const [saved, setSaved] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null)
  const [installed, setInstalled] = useState(
    window.matchMedia('(display-mode: standalone)').matches,
  )
  const fileRef = useRef<HTMLInputElement>(null)
  const [importMessage, setImportMessage] = useState('')
  const [settingSearch, setSettingSearch] = useState('')
  const { configured: cloudConfigured, preload: preloadCloud } = cloud

  useEffect(() => {
    if (cloudConfigured) preloadCloud()
  }, [cloudConfigured, preloadCloud])

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as InstallEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setInstallEvent(null)
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  function saveBudget() {
    const paise = parseAmount(budget, currency)
    if (paise === null) {
      setBudgetError('Enter a budget above zero.')
      setSaved(false)
      return
    }
    setBudgetError('')
    onBudgetChange(paise)
    onNotify('Monthly budget updated')
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2000)
  }

  function saveLimits() {
    const next = { need: 0, want: 0, savings: 0 } as BucketLimits
    for (const bucket of BUCKETS) {
      const paise = parseAmount(limits[bucket.id], currency)
      if (paise === null) {
        setLimitsError('Enter a limit above zero for each sub category.')
        setLimitsSaved(false)
        return
      }
      next[bucket.id] = paise
    }
    setLimitsError('')
    onLimitsChange(next)
    onNotify('Subcategory limits updated')
    setLimitsSaved(true)
    window.setTimeout(() => setLimitsSaved(false), 2000)
  }

  function addCategory() {
    const label = newLabel.trim()
    if (label === '') {
      setCategoryError('Enter a category name.')
      setCategoryOk('')
      return
    }
    if (
      state.categories.some(
        (item) => item.label.toLowerCase() === label.toLowerCase(),
      )
    ) {
      setCategoryError('This category already exists.')
      setCategoryOk('')
      return
    }
    setCategoryError('')
    onAddCategory(makeCategory(label, newEmoji.trim(), state.categories))
    onNotify('Category added')
    setNewLabel('')
    setNewEmoji('')
    setCategoryOk('Category added.')
    window.setTimeout(() => setCategoryOk(''), 2000)
  }

  const selected = state.categories.find((item) => item.id === selectedId)

  function pickCategory(item: Category) {
    setSelectedId(item.id)
    setEditLabel(item.label)
    setEditEmoji(item.emoji)
    setCategoryError('')
    setCategoryOk('')
  }

  function saveCategory() {
    if (!selected) return
    const label = editLabel.trim()
    if (label === '') {
      setCategoryError('Enter a category name.')
      setCategoryOk('')
      return
    }
    if (
      state.categories.some(
        (item) =>
          item.id !== selected.id &&
          item.label.toLowerCase() === label.toLowerCase(),
      )
    ) {
      setCategoryError('This category already exists.')
      setCategoryOk('')
      return
    }
    setCategoryError('')
    onUpdateCategory({
      ...selected,
      label,
      emoji: editEmoji.trim() || selected.emoji,
    })
    onNotify('Category updated')
    setCategoryOk('Category saved.')
    window.setTimeout(() => setCategoryOk(''), 2000)
  }

  function removeCategory() {
    if (!selected) return
    if (
      window.confirm(
        `Delete "${selected.label}"? Expenses in it move to another category.`,
      )
    ) {
      onDeleteCategory(selected.id)
      onNotify('Category deleted')
      setSelectedId('')
      setEditLabel('')
      setEditEmoji('')
      setCategoryError('')
      setCategoryOk('Category deleted.')
      window.setTimeout(() => setCategoryOk(''), 2000)
    }
  }

  async function install() {
    if (!installEvent) return
    await installEvent.prompt()
    const choice = await installEvent.userChoice
    if (choice.outcome === 'accepted') {
      setInstalled(true)
      onNotify('Moneta installed')
    }
    setInstallEvent(null)
  }

  function pickFile() {
    fileRef.current?.click()
  }

  async function importFile(file: File | undefined) {
    if (!file) return
    setImportMessage('')
    try {
      const text = await file.text()
      const next = normalizeState(JSON.parse(text))
      if (!next) {
        setImportMessage('This file is not a Moneta backup.')
        return
      }
      const label = countLabel(next.expenses.length, 'expense')
      if (!window.confirm(`Replace your data with this backup? It has ${label}.`)) {
        return
      }
      onImport(next)
      onNotify('Backup imported')
      setBudget(toInputAmount(next.monthlyBudgetPaise, next.defaultCurrency))
      setLimits({
        need: toInputAmount(next.bucketLimits.need, next.defaultCurrency),
        want: toInputAmount(next.bucketLimits.want, next.defaultCurrency),
        savings: toInputAmount(next.bucketLimits.savings, next.defaultCurrency),
      })
      setImportMessage(`Imported ${label}.`)
    } catch {
      setImportMessage('Could not read this file.')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  function clearAll() {
    if (
      window.confirm(
        `Delete all expenses, income, transfers and recurring records? ${
          cloud.user ? 'They are also deleted from your cloud account. ' : ''
        }This cannot be undone. Export a backup first if you need one.`,
      )
    ) {
      onClear()
      onNotify('All expense data deleted')
    }
  }

  const normalizedSearch = settingSearch.trim().toLowerCase()
  const matches = (...terms: string[]) =>
    normalizedSearch === '' ||
    terms.some((term) => term.toLowerCase().includes(normalizedSearch))
  const showAppearance = matches('appearance theme dark light system mode')
  const showCurrency = matches(
    'default currency currency exchange rates money',
  )
  const showBudget = matches('monthly budget spending money')
  const showLimits = matches('sub category limits need want savings')
  const showCategories = matches('categories category emoji add edit delete')
  const showApp = matches('app install status online offline device')
  const showCloud = cloud.configured && matches('cloud sync sign in backup google account')
  const showData = matches('your data export import backup restore delete')
  const hasMatches = [
    showAppearance,
    showCurrency,
    showBudget,
    showLimits,
    showCategories,
    showApp,
    showCloud,
    showData,
  ].some(Boolean)

  return (
    <div className="view">
      <header className="topbar">
        <div className="brand-row">
          <p className="eyebrow">Moneta</p>
          <span className="app-version">v{APP_VERSION}</span>
        </div>
        <h1>Settings</h1>
        <p className="page-sub">
          {countLabel(state.expenses.length, 'expense')} saved · {currency} ·{' '}
          {online ? 'online' : 'offline'}
        </p>
      </header>

      <SearchField
        id="settings-search"
        label="Search settings"
        placeholder="Search currency, budget, categories, backup…"
        value={settingSearch}
        onChange={setSettingSearch}
      />

      {!hasMatches && (
        <section className="card empty">
          <p>No settings match “{settingSearch.trim()}”.</p>
          <button
            type="button"
            className="btn"
            onClick={() => setSettingSearch('')}
          >
            Clear search
          </button>
        </section>
      )}

      {showAppearance && (
        <>
          <div className="section-head">
            <h2>Appearance</h2>
          </div>
          <section className="card pad">
            <label className="field-label">Color mode</label>
            <div className="appearance-options" role="group" aria-label="Color mode">
              {([
                ['system', 'System'],
                ['light', 'Light'],
                ['dark', 'Dark'],
              ] as [ThemePreference, string][]).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="chip"
                  aria-pressed={state.theme === value}
                  onClick={() => onThemeChange(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="hint">
              System follows this device. Your choice is saved for this app.
            </p>
          </section>
        </>
      )}

      {showCurrency && (
        <>
      <div className="section-head">
        <h2>Default currency</h2>
      </div>
      <section className="card pad">
        <label className="field-label" htmlFor="default-currency">
          Currency for new expenses
        </label>
        <select
          id="default-currency"
          className="input"
          value={currency}
          onChange={(event) => onDefaultCurrencyChange(event.target.value)}
        >
          <CurrencyOptions />
        </select>
        <p className="hint">
          You can pick another currency on any expense. Totals, charts, your
          budget and limits use this currency, and other currencies are
          converted at recent exchange rates. After you change it, check your
          budget and limits.
        </p>
        <p className="hint">
          Exchange rates by{' '}
          <a
            href="https://www.exchangerate-api.com"
            target="_blank"
            rel="noreferrer"
          >
            Exchange Rate API
          </a>
          .
        </p>
      </section>
        </>
      )}

      {showBudget && (
        <>
      <div className="section-head">
        <h2>Monthly budget</h2>
      </div>
      <section className="card pad">
        <label className="field-label" htmlFor="budget">
          Budget in {currency}
        </label>
        <div className="budget-edit">
          <span className="prefix" aria-hidden="true">
            {currencySymbol(currency)}
          </span>
          <input
            id="budget"
            className="input"
            value={budget}
            inputMode="decimal"
            onChange={(event) => {
              setBudget(event.target.value)
              setSaved(false)
            }}
          />
          <button type="button" className="btn primary" onClick={saveBudget}>
            Save
          </button>
        </div>
        {budgetError && <p className="form-error">{budgetError}</p>}
        {saved && <p className="form-ok">Budget saved: {formatMoney(state.monthlyBudgetPaise)}</p>}
        <p className="hint">
          The budget resets each calendar month. Spending stays in your history.
        </p>
      </section>
        </>
      )}

      {showLimits && (
        <>
      <div className="section-head">
        <h2>Sub category limits</h2>
      </div>
      <section className="card pad">
        {BUCKETS.map((bucket) => (
          <div className="limit-row" key={bucket.id}>
            <label htmlFor={`limit-${bucket.id}`}>{bucket.label}</label>
            <div className="budget-edit">
              <span className="prefix" aria-hidden="true">
                {currencySymbol(currency)}
              </span>
              <input
                id={`limit-${bucket.id}`}
                className="input"
                value={limits[bucket.id]}
                inputMode="decimal"
                onChange={(event) => {
                  setLimits((current) => ({
                    ...current,
                    [bucket.id]: event.target.value,
                  }))
                  setLimitsSaved(false)
                }}
              />
            </div>
          </div>
        ))}
        {limitsError && <p className="form-error">{limitsError}</p>}
        <div className="limits-actions">
          <button type="button" className="btn primary" onClick={saveLimits}>
            Save limits
          </button>
          {limitsSaved && <span className="form-ok">Limits saved.</span>}
        </div>
        <p className="hint">
          Each limit resets each month. Pick a sub category on every expense.
          Savings is a goal to reach, not spending.
        </p>
      </section>
        </>
      )}

      {showCategories && (
        <>
      <div className="section-head">
        <h2>Categories</h2>
        <span>
          {state.categories.length === 1
            ? '1 category'
            : `${state.categories.length} categories`}
        </span>
      </div>
      <section className="card pad">
        <div className="cat-pills" role="group" aria-label="Categories">
          {state.categories.map((item) => (
            <button
              type="button"
              className="chip"
              key={item.id}
              aria-pressed={selectedId === item.id}
              onClick={() => pickCategory(item)}
            >
              <span className="emoji" aria-hidden="true">
                {item.emoji}
              </span>
              {item.label}
            </button>
          ))}
        </div>
        <p className="hint">
          Tap a category to change its name or emoji, or to delete it.
        </p>

        {selected && (
          <div className="cat-edit">
            <label className="field-label" htmlFor="edit-category">
              Edit category
            </label>
            <div className="cat-add">
              <input
                className="input emoji-input"
                value={editEmoji}
                maxLength={8}
                aria-label="Category emoji"
                placeholder="🏷️"
                onChange={(event) => {
                  setEditEmoji(event.target.value)
                  setCategoryOk('')
                }}
              />
              <input
                id="edit-category"
                className="input"
                value={editLabel}
                maxLength={MAX_CATEGORY_LABEL}
                onChange={(event) => {
                  setEditLabel(event.target.value)
                  setCategoryOk('')
                }}
              />
              <button
                type="button"
                className="btn primary"
                onClick={saveCategory}
              >
                Save
              </button>
            </div>
            <div className="cat-edit-actions">
              <button
                type="button"
                className="btn danger"
                onClick={removeCategory}
                disabled={state.categories.length <= 1}
              >
                Delete category
              </button>
              {state.categories.length <= 1 && (
                <span className="hint">Keep at least one category.</span>
              )}
            </div>
          </div>
        )}

        <label className="field-label" htmlFor="new-category">
          New category
        </label>
        <div className="cat-add">
          <input
            className="input emoji-input"
            value={newEmoji}
            maxLength={8}
            aria-label="Category emoji"
            placeholder="🏷️"
            onChange={(event) => {
              setNewEmoji(event.target.value)
              setCategoryOk('')
            }}
          />
          <input
            id="new-category"
            className="input"
            value={newLabel}
            maxLength={MAX_CATEGORY_LABEL}
            placeholder="Gifts"
            onChange={(event) => {
              setNewLabel(event.target.value)
              setCategoryOk('')
            }}
          />
          <button type="button" className="btn primary" onClick={addCategory}>
            Add
          </button>
        </div>
        {categoryError && <p className="form-error">{categoryError}</p>}
        {categoryOk && <p className="form-ok">{categoryOk}</p>}
        <p className="hint">
          New categories show up in the expense sheet. You can also pick an
          emoji for each one. When you delete a category, its expenses move to
          another category.
        </p>
      </section>
        </>
      )}

      {showApp && (
        <>
      <div className="section-head">
        <h2>App</h2>
      </div>
      <section className="card">
        {installed ? (
          <div className="row">
            <div>
              <p className="row-title">Installed</p>
              <p className="row-sub">Moneta runs as an app on this device.</p>
            </div>
            <span className="pill">Ready</span>
          </div>
        ) : (
          <div className="row">
            <div>
              <p className="row-title">Install on this device</p>
              <p className="row-sub">
                {installEvent
                  ? 'Opens full screen and works offline.'
                  : 'Open the browser menu and choose Install app.'}
              </p>
            </div>
            {installEvent && (
              <button type="button" className="btn" onClick={install}>
                Install
              </button>
            )}
          </div>
        )}
        <div className="row">
          <div>
            <p className="row-title">Status</p>
            <p className="row-sub">
              {online
                ? cloud.user
                  ? 'Online. Data is backed up to your account.'
                  : 'Online. Data stays on this device.'
                : 'Offline. You can still add expenses.'}
            </p>
          </div>
        </div>
      </section>
        </>
      )}

      {showCloud && cloud.configured && (
        <>
          <div className="section-head">
            <h2>Cloud sync</h2>
          </div>
          <section className="card">
            {cloud.user ? (
              <>
                <div className="row">
                  <div>
                    <p className="row-title">{cloud.user.email ?? 'Signed in'}</p>
                    <p className="row-sub">{syncText(cloud)}</p>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    disabled={cloud.status === 'syncing'}
                    onClick={() => {
                      cloud.syncNow()
                      onNotify('Cloud sync started')
                    }}
                  >
                    Sync now
                  </button>
                </div>
                <div className="row">
                  <div>
                    <p className="row-title">Sign out</p>
                    <p className="row-sub">
                      Stops syncing. Your data stays here and in the cloud.
                    </p>
                  </div>
                  <button type="button" className="btn" onClick={cloud.signOut}>
                    Sign out
                  </button>
                </div>
              </>
            ) : (
              <div className="row">
                <div>
                  <p className="row-title">Back up and sync</p>
                  <p className="row-sub">
                    {cloud.error ||
                      'Sign in with Google to keep expenses in your own cloud account and share them across devices.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn primary"
                  disabled={cloud.checking}
                  onClick={cloud.signIn}
                >
                  Sign in
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {showData && (
        <>
      <div className="section-head">
        <h2>Your data</h2>
      </div>
      <section className="card">
        <div className="row">
          <div>
            <p className="row-title">Export backup</p>
            <p className="row-sub">Download a JSON file of all expenses.</p>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => {
              exportState(state)
              onNotify('Backup exported')
            }}
          >
            Export
          </button>
        </div>
        <div className="row">
          <div>
            <p className="row-title">Import backup</p>
            <p className="row-sub">
              {importMessage || 'Restore from a Moneta JSON file.'}
            </p>
          </div>
          <button type="button" className="btn" onClick={pickFile}>
            Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => importFile(event.target.files?.[0])}
          />
        </div>
        <div className="row">
          <div>
            <p className="row-title">Delete all data</p>
            <p className="row-sub">Removes expenses, income, transfers and recurring records.</p>
          </div>
          <button type="button" className="btn danger" onClick={clearAll}>
            Delete
          </button>
        </div>
      </section>
        </>
      )}

      {!normalizedSearch && (
        <section className="card">
          <div className="row">
            <div>
              <p className="row-title">Check for updates</p>
              <p className="row-sub">You are on v{APP_VERSION}.</p>
            </div>
            <button
              type="button"
              className="btn"
              disabled={checkingUpdate}
              onClick={async () => {
                setCheckingUpdate(true)
                const result = await checkForUpdates()
                setCheckingUpdate(false)
                onNotify(
                  result === 'updating'
                    ? 'Update found, installing…'
                    : result === 'current'
                      ? 'You have the latest version'
                      : 'Could not check for updates',
                )
              }}
            >
              {checkingUpdate ? 'Checking…' : 'Check'}
            </button>
          </div>
        </section>
      )}

      {!normalizedSearch && <p className="footnote">
        Moneta keeps everything in this browser. Clearing browser data or
        uninstalling the app removes your expenses unless cloud sync is on.
        Export a backup to keep them safe.
      </p>}
    </div>
  )
}
