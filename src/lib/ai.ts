import { BUCKETS, type Account, type BucketId, type Category, type Expense, type TransactionKind } from '../types'
import { categoryList } from './categories'
import { fractionDigits, isCurrency } from './currency'
import { todayISO } from './format'

export type AiProviderId = 'gemini' | 'openai' | 'openrouter'

export type AiProvider = {
  id: AiProviderId
  label: string
  keyUrl: string
  keyHint: string
}

export const AI_PROVIDERS: AiProvider[] = [
  {
    id: 'gemini',
    label: 'Google Gemini (free key)',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'Make a free key in Google AI Studio.',
  },
  {
    id: 'openai',
    label: 'ChatGPT (OpenAI key)',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'Uses an OpenAI API key. This is a paid service.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (free models)',
    keyUrl: 'https://openrouter.ai/keys',
    keyHint: 'Make a free key on OpenRouter. Free models have daily limits.',
  },
]

export function providerOf(id: AiProviderId): AiProvider {
  return AI_PROVIDERS.find((item) => item.id === id) ?? AI_PROVIDERS[0]
}

export type AiSettings = {
  provider: AiProviderId
  model: string
  apiKey: string
}

/**
 * The AI settings live in their own local storage key, not in the app state.
 * So the API key and chat never go to Firestore with cloud sync.
 */
const SETTINGS_KEY = 'kharcha:ai-settings'

export function loadAiSettings(): AiSettings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<AiSettings>
    const provider = AI_PROVIDERS.find((item) => item.id === data.provider)
    if (!provider) return null
    const apiKey = typeof data.apiKey === 'string' ? data.apiKey.trim() : ''
    if (!apiKey) return null
    const model = typeof data.model === 'string' ? data.model.trim() : ''
    return { provider: provider.id, model, apiKey }
  } catch {
    return null
  }
}

export function saveAiSettings(settings: AiSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Storage can be blocked. The settings still work until the app closes.
  }
}

export function clearAiSettings(): void {
  try {
    localStorage.removeItem(SETTINGS_KEY)
  } catch {
    // Nothing to clear.
  }
}

/** The saved model is gone or wrong. The app picks a new one and tries again. */
export class ModelNotFoundError extends Error {
  constructor(model: string) {
    super(`The model "${model}" was not found.`)
    this.name = 'ModelNotFoundError'
  }
}

function isModelMissing(status: number, body: string): boolean {
  if (status === 404) return true
  if (status === 400 && !/key/i.test(body) && /model/i.test(body)) {
    return /(not found|not supported|does not exist|unknown|deprecated)/i.test(body)
  }
  return false
}

function modelsError(status: number, body: string, provider: AiProvider): string {
  if (status === 401 || status === 403) {
    return `${provider.label}: the API key is not valid or has no access. Check the key and try again.`
  }
  if (status === 429) {
    return 'The AI is busy or the limit is reached. Wait a minute and try again.'
  }
  let detail = ''
  try {
    const data = JSON.parse(body) as { error?: { message?: string } | string }
    detail = typeof data.error === 'string' ? data.error : data.error?.message ?? ''
  } catch {
    detail = ''
  }
  const short = detail.slice(0, 160)
  return short
    ? `Could not load the model list: ${short}`
    : `Could not load the model list (${status}).`
}

function versionScore(id: string): number {
  const match = id.match(/(\d+)(?:[.-](\d+))?/)
  if (!match) return 0
  return Number(match[1]) * 100 + Number(match[2] ?? 0)
}

const GEMINI_SKIP =
  /(preview|exp|experimental|image|audio|live|tts|embedding|imagen|veo|lyria|thinking|computer-use|robotics|aqa|learnlm|gemma)/i

function pickGeminiModel(ids: string[]): string {
  const usable = ids.filter((id) => !GEMINI_SKIP.test(id))
  const pool = usable.length > 0 ? usable : ids
  const score = (id: string) => {
    const flash = /flash/i.test(id)
    const lite = /lite/i.test(id)
    const tier = flash ? (lite ? 1 : 2) : 0
    return tier * 100000 + versionScore(id)
  }
  return [...pool].sort((a, b) => score(b) - score(a))[0] ?? ''
}

const OPENAI_SKIP =
  /(embedding|tts|whisper|transcribe|dall|image|sora|realtime|audio|search|moderation|codex|instruct)/i

function pickOpenAiModel(ids: string[]): string {
  const usable = ids.filter(
    (id) => /^(gpt-|o\d)/i.test(id) && !OPENAI_SKIP.test(id),
  )
  const pool = usable.length > 0 ? usable : ids
  const score = (id: string) => {
    const dated = /-(20\d\d-\d\d-\d\d)$/.test(id) ? -1000 : 0
    const tier = /(luna|mini|nano)/i.test(id)
      ? 2
      : /(sol|terra)/i.test(id)
        ? 1
        : 0
    return dated + tier * 100000 + versionScore(id)
  }
  return [...pool].sort((a, b) => score(b) - score(a))[0] ?? ''
}

type OpenRouterModel = {
  id?: string
  created?: number
  pricing?: { prompt?: string; completion?: string }
  architecture?: { input_modalities?: string[] }
}

function pickOpenRouterModel(models: OpenRouterModel[]): string {
  const ids = models.map((item) => item.id ?? '').filter((id) => id !== '')
  if (ids.includes('openrouter/free')) return 'openrouter/free'
  const free = models.filter((item) => {
    const id = item.id ?? ''
    if (id === '' || id.startsWith('openrouter/')) return false
    const zero =
      String(item.pricing?.prompt ?? '') === '0' &&
      String(item.pricing?.completion ?? '') === '0'
    return id.endsWith(':free') || zero
  })
  const withImage = free.filter((item) =>
    item.architecture?.input_modalities?.includes('image'),
  )
  const pool = withImage.length > 0 ? withImage : free
  const sorted = [...pool].sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
  return sorted[0]?.id ?? ''
}

async function fetchModelJson(
  url: string,
  init: RequestInit,
  provider: AiProvider,
): Promise<unknown> {
  const response = await fetch(url, init)
  if (!response.ok) {
    throw new Error(modelsError(response.status, await response.text(), provider))
  }
  return response.json()
}

/** Ask the AI service for its model list and pick a current model. */
export async function discoverModel(
  providerId: AiProviderId,
  apiKey: string,
): Promise<string> {
  const provider = providerOf(providerId)
  if (providerId === 'gemini') {
    const data = (await fetchModelJson(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
      { headers: { 'x-goog-api-key': apiKey } },
      provider,
    )) as {
      models?: {
        name?: string
        supportedGenerationMethods?: string[]
        supportedActions?: string[]
      }[]
    }
    const ids = (data.models ?? [])
      .filter((item) => {
        const methods = item.supportedGenerationMethods ?? item.supportedActions
        return !methods || methods.includes('generateContent')
      })
      .map((item) => (item.name ?? '').replace(/^models\//, ''))
      .filter((id) => id !== '')
    const model = pickGeminiModel(ids)
    if (!model) {
      throw new Error('No usable Gemini model was found. Check the key and try again.')
    }
    return model
  }
  if (providerId === 'openai') {
    const data = (await fetchModelJson(
      'https://api.openai.com/v1/models',
      { headers: { Authorization: `Bearer ${apiKey}` } },
      provider,
    )) as { data?: { id?: string }[] }
    const ids = (data.data ?? [])
      .map((item) => item.id ?? '')
      .filter((id) => id !== '')
    const model = pickOpenAiModel(ids)
    if (!model) {
      throw new Error('No usable OpenAI model was found. Check the key and try again.')
    }
    return model
  }
  // OpenRouter: check the key, then read the public model list.
  const keyCheck = await fetch('https://openrouter.ai/api/v1/key', {
    headers: { Authorization: `Bearer ${apiKey}` },
  })
  if (keyCheck.status === 401 || keyCheck.status === 403) {
    throw new Error(modelsError(keyCheck.status, '', provider))
  }
  const data = (await fetchModelJson(
    'https://openrouter.ai/api/v1/models',
    { headers: { Authorization: `Bearer ${apiKey}` } },
    provider,
  )) as { data?: OpenRouterModel[] }
  const model = pickOpenRouterModel(data.data ?? [])
  if (!model) {
    throw new Error('No free OpenRouter model was found. Try again later.')
  }
  return model
}

/** Pick a current model for the key and return ready settings. */
export async function connectAi(
  provider: AiProviderId,
  apiKey: string,
): Promise<AiSettings> {
  const model = await discoverModel(provider, apiKey)
  return { provider, model, apiKey }
}

/** Pick a new model after the saved model stops working. */
export async function refreshAiModel(settings: AiSettings): Promise<AiSettings> {
  return connectAi(settings.provider, settings.apiKey)
}

export type ChatTurn = { role: 'user' | 'assistant'; text: string }

export type ChatMessage = ChatTurn & {
  id: string
  /** Short labels of the expenses this reply added. */
  added?: string[]
  /** True when the message shows an error, not a reply from the AI. */
  error?: boolean
}

export type ChatFileKind = 'image' | 'pdf' | 'audio' | 'text' | 'binary'

/**
 * One attached file for one request only. It is never saved to state,
 * storage or the chat history. Video files are not accepted.
 */
export type ChatFile = {
  name: string
  mime: string
  kind: ChatFileKind
  /** Base64 data for binary files. Empty for text files. */
  data: string
  /** Text content for text files. Empty for binary files. */
  text: string
}

const VIDEO_EXT = /\.(mp4|m4v|mov|avi|mkv|webm|wmv|flv|3gp|3g2|mpg|mpeg|ogv)$/i
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|avif|heic|heif|svg|ico)$/i
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|aiff?|wma|amr)$/i
const TEXT_EXT =
  /\.(txt|text|md|markdown|csv|tsv|json|jsonl|xml|yaml|yml|html?|css|scss|less|js|mjs|cjs|jsx|ts|tsx|py|java|kt|swift|c|h|cc|cpp|hpp|cs|go|rb|php|sh|bash|zsh|sql|log|ini|cfg|conf|toml|env|rst|srt|vtt|tex)$/i

/** Classify a picked file. "video" means the app must refuse it. */
export function fileKind(name: string, mime: string): ChatFileKind | 'video' {
  const type = (mime || '').toLowerCase()
  if (type.startsWith('video/') || VIDEO_EXT.test(name)) return 'video'
  if (type.startsWith('image/') || IMAGE_EXT.test(name)) return 'image'
  if (type === 'application/pdf' || /\.pdf$/i.test(name)) return 'pdf'
  if (type.startsWith('audio/') || AUDIO_EXT.test(name)) return 'audio'
  if (
    type.startsWith('text/') ||
    /[/+](json|xml)$/.test(type) ||
    TEXT_EXT.test(name)
  ) {
    return 'text'
  }
  return 'binary'
}

/** Guess a MIME type when the browser gives none. */
export function fileMime(name: string, mime: string, kind: ChatFileKind): string {
  if (mime) return mime.toLowerCase()
  const ext = name.toLowerCase().split('.').pop() ?? ''
  const byExt: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    bmp: 'image/bmp',
    heic: 'image/heic',
    heif: 'image/heif',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
    tsv: 'text/tab-separated-values',
    json: 'application/json',
    xml: 'application/xml',
    html: 'text/html',
    htm: 'text/html',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    ogg: 'audio/ogg',
    oga: 'audio/ogg',
    opus: 'audio/ogg',
    flac: 'audio/flac',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    rtf: 'application/rtf',
    zip: 'application/zip',
  }
  if (byExt[ext]) return byExt[ext]
  if (kind === 'text') return 'text/plain'
  return 'application/octet-stream'
}

export type AssistantContext = {
  categories: Category[]
  accounts: Account[]
  defaultCurrency: string
  today: string
}

export type AssistantResult = {
  reply: string
  expenses: Expense[]
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function buildSystemPrompt(context: AssistantContext): string {
  const categories = context.categories
    .map((item) => `- ${item.id}: ${item.label}`)
    .join('\n')
  const accounts = context.accounts
    .map((item) => `- ${item.id}: ${item.name}`)
    .join('\n')
  return [
    "You are the expense assistant inside Moneta, a personal money tracker.",
    `Today is ${context.today}. The default currency is ${context.defaultCurrency}.`,
    '',
    'User accounts (use the exact id):',
    accounts,
    '',
    'User categories (use the exact id):',
    categories,
    '',
    'Buckets for an expense: need, want, savings. "savings" means money kept for a goal, not spending.',
    '',
    'Read the text and any attached file (receipt, bill, payment screen, SMS, PDF, text file or other document). Find each clear expense or income.',
    'Answer ONLY with JSON in this shape, with no other text:',
    '{"reply":"one short friendly sentence","expenses":[{"kind":"expense","amount":250,"currency":"INR","category":"food","bucket":"need","date":"YYYY-MM-DD","note":"short note","account":"cash"}]}',
    '',
    'Rules:',
    '- "amount" is a positive number in main units, for example 250 or 99.50. Do not add a currency symbol.',
    '- "kind" is "expense" or "income". Use "income" for salary, refunds and money received.',
    '- Use the default currency, unless the text clearly shows another currency.',
    '- Use a category id from the list above. Use "other" if no category fits.',
    '- "date" is YYYY-MM-DD. Use today when the text has no date. Work out words like yesterday or Monday.',
    '- "note" is a short description, at most 80 characters.',
    '- Use an account id from the list above when the text names one. Else use the first account.',
    '- If the text is a question or has no clear amount, return an empty "expenses" list and answer in "reply".',
    '- Do not invent expenses. If the file or text is not clear, ask a short question in "reply".',
  ].join('\n')
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function findCategory(raw: string, categories: Category[], kind: TransactionKind): Category {
  const wanted = raw.trim().toLowerCase()
  const list = categories.length > 0 ? categories : categoryList()
  const match =
    list.find((item) => item.id.toLowerCase() === wanted) ??
    list.find((item) => item.label.toLowerCase() === wanted)
  if (match) return match
  if (kind === 'income') {
    return (
      list.find((item) => item.id === 'salary') ??
      list.find((item) => ['freelance', 'investment', 'refund', 'gift-income'].includes(item.id)) ??
      list.find((item) => item.id === 'other') ??
      list[0]
    )
  }
  return list.find((item) => item.id === 'other') ?? list[0]
}

/** Check one item from the AI and turn it into an app expense. */
function toExpense(
  raw: unknown,
  context: AssistantContext,
): Expense | null {
  if (typeof raw !== 'object' || raw === null) return null
  const item = raw as Record<string, unknown>
  const amount = Number(
    typeof item.amount === 'string' ? item.amount.replace(/[^\d.]/g, '') : item.amount,
  )
  if (!Number.isFinite(amount) || amount <= 0) return null
  const currency = isCurrency(item.currency) ? item.currency : context.defaultCurrency
  const amountPaise = Math.round(amount * 10 ** fractionDigits(currency))
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) return null
  const kind: TransactionKind = item.kind === 'income' ? 'income' : 'expense'
  const category = findCategory(cleanText(item.category), context.categories, kind)
  const rawBucket = cleanText(item.bucket) as BucketId
  const bucket: BucketId = BUCKETS.some((b) => b.id === rawBucket)
    ? rawBucket
    : kind === 'expense' && category.id === 'investment'
      ? 'savings'
      : 'need'
  const rawDate = cleanText(item.date)
  const date = DATE_RE.test(rawDate) && rawDate <= todayISO() ? rawDate : context.today
  const rawAccount = cleanText(item.account)
  const account =
    context.accounts.find((a) => a.id === rawAccount) ??
    context.accounts.find((a) => a.name.toLowerCase() === rawAccount.toLowerCase()) ??
    context.accounts[0]
  if (!account) return null
  const note = cleanText(item.note).slice(0, 200) || category.label
  return {
    id: crypto.randomUUID(),
    kind,
    amountPaise,
    currency,
    accountId: account.id,
    category: category.id,
    bucket,
    date,
    note,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

/** Read the AI reply as JSON. Plain text replies are kept as the message. */
export function parseAssistantReply(
  raw: string,
  context: AssistantContext,
): AssistantResult {
  let text = raw.trim()
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) text = fenced[1].trim()
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  let data: Record<string, unknown> | null = null
  if (start !== -1 && end > start) {
    try {
      const parsed = JSON.parse(text.slice(start, end + 1)) as unknown
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>
      }
    } catch {
      data = null
    }
  }
  if (!data) {
    return { reply: raw.trim() || 'I could not read that. Please try again.', expenses: [] }
  }
  const expenses = (Array.isArray(data.expenses) ? data.expenses : [])
    .map((item) => toExpense(item, context))
    .filter((item): item is Expense => item !== null)
  const reply =
    cleanText(data.reply) ||
    (expenses.length > 0 ? 'Done. I added the expenses.' : 'I need a little more detail.')
  return { reply, expenses }
}

const MAX_TEXT_CHARS = 20000

/** Text block for a text file. It goes in the message, not in the chat history. */
function textBlock(file: ChatFile): string {
  const body =
    file.text.length > MAX_TEXT_CHARS
      ? `${file.text.slice(0, MAX_TEXT_CHARS)}\n[File cut after ${MAX_TEXT_CHARS} characters.]`
      : file.text
  return `Attached file "${file.name}":\n<<<FILE\n${body}\nFILE>>>`
}

function binaryData(file: ChatFile): { mime: string; data: string } {
  let data = file.data
  let mime = file.mime
  const match = data.match(/^data:([^;]+);base64,(.*)$/s)
  if (match) {
    mime = match[1]
    data = match[2]
  }
  return { mime: mime || 'application/octet-stream', data }
}

/** Audio formats that OpenAI-style chat accepts. Null for other audio. */
function audioFormat(file: ChatFile): 'wav' | 'mp3' | null {
  const mime = (file.mime || '').toLowerCase()
  if (
    mime === 'audio/wav' ||
    mime === 'audio/x-wav' ||
    mime === 'audio/wave' ||
    mime === 'audio/vnd.wave'
  ) {
    return 'wav'
  }
  if (mime === 'audio/mpeg' || mime === 'audio/mp3') return 'mp3'
  const ext = file.name.toLowerCase().split('.').pop() ?? ''
  if (ext === 'wav') return 'wav'
  if (ext === 'mp3') return 'mp3'
  return null
}

function httpError(status: number, body: string, provider: AiProvider, model: string): string {
  if (status === 400 && /key/i.test(body)) return 'The API key is not valid. Check it and try again.'
  if (status === 401 || status === 403) {
    return `${provider.label}: the API key is not valid or has no access. Check the key and try again.`
  }
  if (status === 404) {
    return `The model "${model}" was not found. Check the model name.`
  }
  if (status === 429) {
    return 'The AI is busy or the limit is reached. Wait a minute and try again.'
  }
  let detail = ''
  try {
    const data = JSON.parse(body) as { error?: { message?: string } | string }
    detail = typeof data.error === 'string' ? data.error : data.error?.message ?? ''
  } catch {
    detail = ''
  }
  const short = detail.slice(0, 160)
  return short
    ? `The AI service returned an error: ${short}`
    : `The AI service returned an error (${status}).`
}

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[]
  promptFeedback?: { blockReason?: string }
}

async function askGemini(
  settings: AiSettings,
  system: string,
  history: ChatTurn[],
  message: string,
  file: ChatFile | null,
  provider: AiProvider,
): Promise<string> {
  const parts: Record<string, unknown>[] = []
  if (file && file.kind !== 'text') {
    const { mime, data } = binaryData(file)
    parts.push({ inline_data: { mime_type: mime, data } })
  }
  parts.push({
    text: file && file.kind === 'text' ? `${textBlock(file)}\n\n${message}` : message,
  })
  const contents = [
    ...history.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.text }],
    })),
    { role: 'user', parts },
  ]
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': settings.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    },
  )
  if (!response.ok) {
    const body = await response.text()
    if (isModelMissing(response.status, body)) {
      throw new ModelNotFoundError(settings.model)
    }
    throw new Error(httpError(response.status, body, provider, settings.model))
  }
  const data = (await response.json()) as GeminiResponse
  if (data.promptFeedback?.blockReason) {
    throw new Error('The AI could not read this. Try another file or text.')
  }
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? '')
    .join('')
    .trim()
  if (!text) throw new Error('The AI sent an empty reply. Try again.')
  return text
}

type OpenAiResponse = {
  choices?: { message?: { content?: string | { text?: string }[] } }[]
  error?: { message?: string }
}

async function askOpenAiStyle(
  settings: AiSettings,
  system: string,
  history: ChatTurn[],
  message: string,
  file: ChatFile | null,
  provider: AiProvider,
): Promise<string> {
  const url =
    settings.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions'
  let userContent: string | Record<string, unknown>[]
  if (!file) {
    userContent = message
  } else if (file.kind === 'text') {
    userContent = `${textBlock(file)}\n\n${message}`
  } else {
    const { mime, data } = binaryData(file)
    const textPart = { type: 'text', text: message }
    const dataUrl = `data:${mime};base64,${data}`
    if (file.kind === 'image') {
      userContent = [textPart, { type: 'image_url', image_url: { url: dataUrl } }]
    } else if (file.kind === 'pdf') {
      userContent = [
        textPart,
        {
          type: 'file',
          file: { filename: file.name, file_data: `data:application/pdf;base64,${data}` },
        },
      ]
    } else if (file.kind === 'audio') {
      const format = audioFormat(file)
      if (format) {
        userContent = [textPart, { type: 'input_audio', input_audio: { data, format } }]
      } else if (settings.provider === 'openrouter') {
        userContent = [
          textPart,
          { type: 'file', file: { filename: file.name, file_data: dataUrl } },
        ]
      } else {
        throw new Error(
          'OpenAI can read only WAV or MP3 audio in chat. Use Gemini or OpenRouter for this file.',
        )
      }
    } else if (settings.provider === 'openrouter') {
      userContent = [
        textPart,
        { type: 'file', file: { filename: file.name, file_data: dataUrl } },
      ]
    } else {
      throw new Error(
        'OpenAI can read only images, PDF files and text files here. Use Gemini or OpenRouter for this file.',
      )
    }
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey}`,
      ...(settings.provider === 'openrouter'
        ? {
            'HTTP-Referer': window.location.origin,
            'X-Title': 'Moneta',
          }
        : {}),
    },
    body: JSON.stringify({
      model: settings.model,
      messages: [
        { role: 'system', content: system },
        ...history.map((turn) => ({ role: turn.role, content: turn.text })),
        { role: 'user', content: userContent },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
    }),
  })
  if (!response.ok) {
    const body = await response.text()
    if (isModelMissing(response.status, body)) {
      throw new ModelNotFoundError(settings.model)
    }
    throw new Error(httpError(response.status, body, provider, settings.model))
  }
  const data = (await response.json()) as OpenAiResponse
  const content = data.choices?.[0]?.message?.content
  const text = (
    typeof content === 'string'
      ? content
      : (content ?? []).map((part) => part.text ?? '').join('')
  ).trim()
  if (!text) throw new Error('The AI sent an empty reply. Try again.')
  return text
}

/**
 * Send one chat turn to the connected AI. The file, if any, goes only in
 * this request and is not kept in history or state.
 */
export async function askAssistant(options: {
  settings: AiSettings
  history: ChatTurn[]
  message: string
  file: ChatFile | null
  context: AssistantContext
}): Promise<AssistantResult> {
  const { settings, history, message, file, context } = options
  const provider = providerOf(settings.provider)
  const system = buildSystemPrompt(context)
  const raw =
    settings.provider === 'gemini'
      ? await askGemini(settings, system, history, message, file, provider)
      : await askOpenAiStyle(settings, system, history, message, file, provider)
  return parseAssistantReply(raw, context)
}

export function describeAiError(error: unknown): string {
  if (error instanceof TypeError) {
    return 'Could not reach the AI. Check your internet connection.'
  }
  return error instanceof Error && error.message
    ? error.message
    : 'The AI request failed. Try again.'
}
