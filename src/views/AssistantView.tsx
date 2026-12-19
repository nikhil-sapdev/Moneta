import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  AI_PROVIDERS,
  askAssistant,
  clearAiSettings,
  connectAi,
  describeAiError,
  fileKind,
  fileMime,
  loadAiSettings,
  ModelNotFoundError,
  providerOf,
  refreshAiModel,
  saveAiSettings,
  type AiProviderId,
  type AiSettings,
  type AssistantContext,
  type AssistantResult,
  type ChatFile,
  type ChatFileKind,
  type ChatMessage,
  type ChatTurn,
} from '../lib/ai'
import { categoryOf } from '../lib/categories'
import { formatMoney } from '../lib/currency'
import { todayISO } from '../lib/format'
import { APP_VERSION } from '../lib/version'
import type { AppState, Expense } from '../types'

type Props = {
  active: boolean
  state: AppState
  messages: ChatMessage[]
  onMessagesChange: (update: (current: ChatMessage[]) => ChatMessage[]) => void
  onAddExpenses: (expenses: Expense[]) => void
  onNotify: (message: string) => void
}

type PickedFile = ChatFile & { url: string }

const MAX_FILE_BYTES = 10 * 1024 * 1024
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

function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).slice(0, 5) : 'FILE'
}

function readFile(file: File, kind: ChatFileKind): Promise<PickedFile> {
  return new Promise((resolve, reject) => {
    const mime = fileMime(file.name, file.type, kind)
    const reader = new FileReader()
    const fail = () => reject(new Error('Could not read this file. Try another one.'))
    reader.onerror = fail
    if (kind === 'text') {
      reader.onload = () => {
        resolve({
          name: file.name,
          mime,
          kind: 'text',
          data: '',
          text: String(reader.result ?? ''),
          url: '',
        })
      }
      reader.readAsText(file)
      return
    }
    reader.onload = () => {
      const url = String(reader.result ?? '')
      const match = url.match(/^data:([^;]*);base64,(.*)$/s)
      if (!match) {
        fail()
        return
      }
      resolve({
        name: file.name,
        mime,
        kind,
        data: match[2],
        text: '',
        url: kind === 'image' ? url : '',
      })
    }
    reader.readAsDataURL(file)
  })
}

export default function AssistantView({
  active,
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
  const [apiKey, setApiKey] = useState(() => loadAiSettings()?.apiKey ?? '')
  const [showKey, setShowKey] = useState(false)
  const [setupError, setSetupError] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [text, setText] = useState('')
  const [file, setFile] = useState<PickedFile | null>(null)
  const [fileError, setFileError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const providerInfo = providerOf(provider)

  useEffect(() => {
    if (active) endRef.current?.scrollIntoView({ block: 'end' })
  }, [active, messages.length, busy])

  function pickProvider(next: AiProviderId) {
    setProvider(next)
    setApiKey('')
    setSetupError('')
  }

  async function saveSetup(event: FormEvent) {
    event.preventDefault()
    const key = apiKey.trim()
    if (!key) {
      setSetupError('Enter an API key.')
      return
    }
    if (connecting) return
    setConnecting(true)
    setSetupError('')
    try {
      // Read the model list from the service and pick a current model.
      const next = await connectAi(provider, key)
      saveAiSettings(next)
      setSettings(next)
      setEditing(false)
      setShowKey(false)
      setSetupError('')
      onNotify('AI connected')
    } catch (error) {
      setSetupError(describeAiError(error))
    } finally {
      setConnecting(false)
    }
  }

  function disconnect() {
    clearAiSettings()
    setSettings(null)
    setEditing(true)
    setApiKey('')
    setShowKey(false)
    setSetupError('')
    setProvider('gemini')
    onNotify('AI disconnected')
  }

  async function pickFile(picked: File | undefined) {
    setFileError('')
    if (!picked) return
    const kind = fileKind(picked.name, picked.type)
    if (kind === 'video') {
      setFileError('Videos are not supported. Pick another file.')
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    if (picked.size > MAX_FILE_BYTES) {
      setFileError('This file is too large. Use one under 10 MB.')
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    try {
      setFile(await readFile(picked, kind))
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Could not read this file.')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function send(content: string) {
    const trimmed = content.trim()
    if (!settings || busy) return
    if (trimmed === '' && !file) return

    const userText = trimmed || 'Read this file and add the expenses.'
    const fileForRequest: ChatFile | null = file
      ? { name: file.name, mime: file.mime, kind: file.kind, data: file.data, text: file.text }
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
    // The file leaves the screen now. It goes only with this request and
    // is not saved in the chat, the app state or Firebase.
    setFile(null)
    setFileError('')
    setBusy(true)
    try {
      let result: AssistantResult
      try {
        result = await askAssistant({
          settings,
          history,
          message: userText,
          file: fileForRequest,
          context,
        })
      } catch (error) {
        if (!(error instanceof ModelNotFoundError)) throw error
        // The saved model is no longer there. Pick a current model and retry.
        const next = await refreshAiModel(settings)
        saveAiSettings(next)
        setSettings(next)
        result = await askAssistant({
          settings: next,
          history,
          message: userText,
          file: fileForRequest,
          context,
        })
      }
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
          Add expenses from chat text or a file. Any file works, except a video.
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
            Moneta picks the model for you. It reads the model list from your AI
            service.
          </p>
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
            <button type="submit" className="btn primary" disabled={connecting}>
              {connecting ? 'Checking…' : 'Save and connect'}
            </button>
            {settings && (
              <button
                type="button"
                className="btn"
                disabled={connecting}
                onClick={() => {
                  setProvider(settings.provider)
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
                <p>Ask in your own words. Send a receipt, bill, PDF or any other file too.</p>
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
                  Files go only to the AI service for this reply, then they are
                  removed. Videos are not accepted. Files are not saved to Firebase.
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
            {file && (
              <div className="ai-attach-preview">
                {file.kind === 'image' && file.url ? (
                  <img src={file.url} alt={`Attached image ${file.name}`} />
                ) : (
                  <span className="ai-file-badge" aria-hidden="true">
                    {fileExtension(file.name)}
                  </span>
                )}
                <div>
                  <p className="row-title ai-file-name">{file.name}</p>
                  <p className="row-sub">
                    File ready. It is removed after the reply.
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Remove file"
                  onClick={() => setFile(null)}
                >
                  ×
                </button>
              </div>
            )}
            {fileError && <p className="form-error">{fileError}</p>}
            <div className="ai-composer-row">
              <button
                type="button"
                className="icon-btn ai-attach-btn"
                aria-label="Attach a file"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" width="21" height="21">
                  <path
                    d="M20 11.5 11.6 19.9a4.2 4.2 0 0 1-6-6l8.8-8.8a2.8 2.8 0 0 1 4 4l-8.8 8.8a1.4 1.4 0 0 1-2-2l8-8"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <input
                ref={fileRef}
                type="file"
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
                disabled={busy || (text.trim() === '' && !file)}
              >
                Send
              </button>
            </div>
            <p className="hint ai-privacy">
              <ChatIcon /> The file is sent only to the AI and then removed.
              Moneta does not upload it to Firebase. Videos are not accepted.
            </p>
          </form>
        </>
      )}
    </div>
  )
}
