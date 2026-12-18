import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  AI_PROVIDERS,
  askAssistant,
  clearAiSettings,
  describeAiError,
  loadAiSettings,
  providerOf,
  saveAiSettings,
  type AiProviderId,
  type AiSettings,
  type AssistantContext,
  type ChatImage,
  type ChatMessage,
  type ChatTurn,
} from '../lib/ai'
import { categoryOf } from '../lib/categories'
import { formatMoney } from '../lib/currency'
import { todayISO } from '../lib/format'
import { APP_VERSION } from '../lib/version'
import type { AppState, Expense } from '../types'

type Props = {
  state: AppState
  messages: ChatMessage[]
  onMessagesChange: (update: (current: ChatMessage[]) => ChatMessage[]) => void
  onAddExpenses: (expenses: Expense[]) => void
  onNotify: (message: string) => void
}

type PickedImage = ChatImage & { url: string; name: string }

const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const SUGGESTIONS = [
  'Spent ₹120 on coffee',
  'Auto to office ₹85 yesterday',
  'Salary credited ₹45,000',
]

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" width="20" height="20">
      <path
        d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5H4.5v-10Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M8.5 9h7M8.5 12h4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function readImage(file: File): Promise<PickedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const url = String(reader.result ?? '')
      const match = url.match(/^data:([^;]+);base64,(.*)$/s)
      if (!match) {
        reject(new Error('Could not read this photo. Try another one.'))
        return
      }
      resolve({ mime: match[1], data: match[2], url, name: file.name })
    }
    reader.onerror = () => reject(new Error('Could not read this photo. Try another one.'))
    reader.readAsDataURL(file)
  })
}

export default function AssistantView({
  state,
  messages,
  onMessagesChange,
  onAddExpenses,
  onNotify,
}: Props) {
  const [settings, setSettings] = useState<AiSettings | null>(loadAiSettings)
  const [editing, setEditing] = useState(() => loadAiSettings() === null)
  const [provider, setProvider] = useState<AiProviderId>(
    () => loadAiSettings()?.provider ?? 'gemini',
  )
  const [model, setModel] = useState(
    () => loadAiSettings()?.model ?? AI_PROVIDERS[0].defaultModel,
  )
  const [apiKey, setApiKey] = useState(() => loadAiSettings()?.apiKey ?? '')
  const [showKey, setShowKey] = useState(false)
  const [setupError, setSetupError] = useState('')
  const [text, setText] = useState('')
  const [image, setImage] = useState<PickedImage | null>(null)
  const [imageError, setImageError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const providerInfo = providerOf(provider)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, busy])

  function pickProvider(next: AiProviderId) {
    const previousDefault = providerOf(provider).defaultModel
    setProvider(next)
    if (model === '' || model === previousDefault) {
      setModel(providerOf(next).defaultModel)
    }
    setApiKey('')
    setSetupError('')
  }

  function saveSetup(event: FormEvent) {
    event.preventDefault()
    const key = apiKey.trim()
    const chosen = model.trim() || providerInfo.defaultModel
    if (!key) {
      setSetupError('Enter an API key.')
      return
    }
    const next: AiSettings = { provider, model: chosen, apiKey: key }
    saveAiSettings(next)
    setSettings(next)
    setEditing(false)
    setSetupError('')
    onNotify('AI connected')
  }

  function disconnect() {
    clearAiSettings()
    setSettings(null)
    setEditing(true)
    setApiKey('')
    setShowKey(false)
    setSetupError('')
    setProvider('gemini')
    setModel(AI_PROVIDERS[0].defaultModel)
    onNotify('AI disconnected')
  }

  async function pickFile(file: File | undefined) {
    setImageError('')
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setImageError('Pick an image file.')
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError('This photo is too large. Use one under 8 MB.')
      return
    }
    try {
      setImage(await readImage(file))
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'Could not read this photo.')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function send(content: string) {
    const trimmed = content.trim()
    if (!settings || busy) return
    if (trimmed === '' && !image) return

    const userText = trimmed || 'Read this photo and add the expenses.'
    const imageForRequest: ChatImage | null = image
      ? { mime: image.mime, data: image.data }
      : null
    const history: ChatTurn[] = messages
      .filter((item) => !item.error)
      .map(({ role, text: turnText }) => ({ role, text: turnText }))
    const context: AssistantContext = {
      categories: state.categories,
      accounts: state.accounts,
      defaultCurrency: state.defaultCurrency,
      today: todayISO(),
    }

    onMessagesChange((current) => [
      ...current,
      { id: crypto.randomUUID(), role: 'user', text: userText },
    ])
    setText('')
    // The photo leaves the screen now. It goes only with this request and
    // is not saved in the chat, the app state or Firebase.
    setImage(null)
    setImageError('')
    setBusy(true)
    try {
      const result = await askAssistant({
        settings,
        history,
        message: userText,
        image: imageForRequest,
        context,
      })
      if (result.expenses.length > 0) onAddExpenses(result.expenses)
      const added = result.expenses.map((expense) => {
        const category = categoryOf(expense.category)
        return `${category.emoji} ${category.label} · ${formatMoney(expense.amountPaise, expense.currency)}`
      })
      onMessagesChange((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: result.reply,
          added,
        },
      ])
    } catch (error) {
      onMessagesChange((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: describeAiError(error),
          error: true,
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void send(text)
  }

  return (
    <div className="view">
      <header className="topbar">
        <div className="brand-row">
          <p className="eyebrow">Moneta</p>
          <span className="app-version">v{APP_VERSION}</span>
        </div>
        <h1>AI assistant</h1>
        <p className="page-sub">
          Add expenses from chat text or a photo.
        </p>
      </header>

      {settings && !editing && (
        <section className="card pad ai-status">
          <div>
            <p className="row-title">{providerOf(settings.provider).label}</p>
            <p className="row-sub">{settings.model}</p>
          </div>
          <div className="ai-status-actions">
            <button
              type="button"
              className="btn ai-small-btn"
              onClick={() => {
                setProvider(settings.provider)
                setModel(settings.model)
                setApiKey(settings.apiKey)
                setSetupError('')
                setEditing(true)
              }}
            >
              Change
            </button>
            <button type="button" className="btn ai-small-btn" onClick={disconnect}>
              Disconnect
            </button>
          </div>
        </section>
      )}

      {(editing || !settings) && (
        <form className="card pad ai-setup" onSubmit={saveSetup}>
          <p className="field-label ai-setup-title">Connect an AI</p>
          <label className="field-label" htmlFor="ai-provider">
            AI service
          </label>
          <select
            id="ai-provider"
            className="input"
            value={provider}
            onChange={(event) => pickProvider(event.target.value as AiProviderId)}
          >
            {AI_PROVIDERS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <label className="field-label" htmlFor="ai-model">
            Model
          </label>
          <input
            id="ai-model"
            className="input"
            value={model}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={providerInfo.defaultModel}
            onChange={(event) => setModel(event.target.value)}
          />
          <label className="field-label" htmlFor="ai-key">
            API key
          </label>
          <div className="ai-key-row">
            <input
              id="ai-key"
              className="input"
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Paste your key"
              onChange={(event) => {
                setApiKey(event.target.value)
                setSetupError('')
              }}
            />
            <button
              type="button"
              className="btn"
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              onClick={() => setShowKey((value) => !value)}
            >
              {showKey ? 'Hide' : 'Show'}
            </button>
          </div>
          {setupError && <p className="form-error">{setupError}</p>}
          <p className="hint">
            {providerInfo.keyHint}{' '}
            <a href={providerInfo.keyUrl} target="_blank" rel="noreferrer">
              Get a key
            </a>
          </p>
          <p className="hint">
            The key stays on this device. It is not saved to Firebase or cloud
            sync.
          </p>
          <div className="ai-setup-actions">
            <button type="submit" className="btn primary">
              Save and connect
            </button>
            {settings && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setProvider(settings.provider)
                  setModel(settings.model)
                  setApiKey(settings.apiKey)
                  setSetupError('')
                  setEditing(false)
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {settings && !editing && (
        <>
          <section className="ai-chat" aria-live="polite">
            {messages.length === 0 && (
              <div className="ai-empty">
                <p>Ask in your own words. Send a receipt or payment photo too.</p>
                <div className="ai-suggestions">
                  {SUGGESTIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className="chip"
                      onClick={() => {
                        setText(item)
                      }}
                    >
                      {item}
                    </button>
                  ))}
                </div>
                <p className="hint">
                  Photos go only to the AI service for this reply, then they are
                  removed. They are not saved to Firebase.
                </p>
              </div>
            )}
            {messages.map((item) => (
              <div
                key={item.id}
                className={`ai-bubble ${item.role}${item.error ? ' error' : ''}`}
              >
                <p>{item.text}</p>
                {item.added && item.added.length > 0 && (
                  <ul className="ai-added">
                    {item.added.map((line, index) => (
                      <li key={index}>
                        <span aria-hidden="true">✓</span> {line}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            {busy && (
              <div className="ai-bubble assistant ai-thinking">
                <span className="ai-dot" />
                <span className="ai-dot" />
                <span className="ai-dot" />
                Thinking…
              </div>
            )}
            <div ref={endRef} />
          </section>

          <form className="ai-composer" onSubmit={submit}>
            {image && (
              <div className="ai-attach-preview">
                <img src={image.url} alt={`Attached photo ${image.name}`} />
                <div>
                  <p className="row-sub">
                    Photo ready. It is removed after the reply.
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Remove photo"
                  onClick={() => setImage(null)}
                >
                  ×
                </button>
              </div>
            )}
            {imageError && <p className="form-error">{imageError}</p>}
            <div className="ai-composer-row">
              <button
                type="button"
                className="icon-btn ai-attach-btn"
                aria-label="Attach a photo"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" width="21" height="21">
                  <path
                    d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.6h6.6l1 1.6h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                  <circle cx="12" cy="12.3" r="3.2" stroke="currentColor" strokeWidth="1.7" />
                </svg>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => {
                  void pickFile(event.target.files?.[0])
                }}
              />
              <textarea
                className="ai-input"
                rows={1}
                value={text}
                placeholder="Type an expense, like “Tea 40”"
                aria-label="Message the AI"
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void send(text)
                  }
                }}
              />
              <button
                type="submit"
                className="btn primary ai-send-btn"
                disabled={busy || (text.trim() === '' && !image)}
              >
                Send
              </button>
            </div>
            <p className="hint ai-privacy">
              <ChatIcon /> The photo is sent only to the AI and then removed.
              Moneta does not upload it to Firebase.
            </p>
          </form>
        </>
      )}
    </div>
  )
}
