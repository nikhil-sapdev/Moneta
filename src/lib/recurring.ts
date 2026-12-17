import { addMonths } from './format'
import type { Expense, RecurringPayment } from '../types'

export type PaymentOccurrence = {
  payment: RecurringPayment
  date: string
}

function monthKey(date: string): string {
  return date.slice(0, 7)
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function compareMonth(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function dateInMonth(payment: RecurringPayment, month: string): string {
  const [year, rawMonth] = month.split('-').map(Number)
  const day = Math.min(Number(payment.startDate.slice(8, 10)), daysInMonth(year, rawMonth))
  return `${month}-${String(day).padStart(2, '0')}`
}

export function occurrenceDate(payment: RecurringPayment, month: string): string | null {
  if (compareMonth(month, monthKey(payment.startDate)) < 0) return null
  if (payment.endDate && compareMonth(month, monthKey(payment.endDate)) > 0) return null
  const date = dateInMonth(payment, month)
  return date >= payment.startDate && (!payment.endDate || date <= payment.endDate)
    ? date
    : null
}

/** Past and future monthly occurrences in the visible window. */
export function paymentOccurrences(
  payment: RecurringPayment,
  today: string,
  pastMonths = 6,
  futureMonths = 6,
): PaymentOccurrence[] {
  const start = addMonths(today.slice(0, 7), -pastMonths)
  const end = addMonths(today.slice(0, 7), futureMonths)
  const occurrences: PaymentOccurrence[] = []
  for (let month = start; compareMonth(month, end) <= 0; month = addMonths(month, 1)) {
    const date = occurrenceDate(payment, month)
    if (date) occurrences.push({ payment, date })
  }
  return occurrences
}

export function paymentProgress(payment: RecurringPayment, today: string): {
  elapsed: number
  total: number
  percent: number
} | null {
  if (!payment.endDate) return null
  const startMonth = Number(payment.startDate.slice(0, 4)) * 12 +
    Number(payment.startDate.slice(5, 7)) - 1
  const endMonth = Number(payment.endDate.slice(0, 4)) * 12 +
    Number(payment.endDate.slice(5, 7)) - 1
  const currentMonth = Number(today.slice(0, 4)) * 12 +
    Number(today.slice(5, 7)) - 1
  const total = Math.max(1, endMonth - startMonth + 1)
  const elapsed = Math.max(0, Math.min(total, currentMonth - startMonth + 1))
  return { elapsed, total, percent: Math.round((elapsed / total) * 100) }
}


/** Virtual expense records for payments due on or before today. */
export function recurringExpenses(
  payments: RecurringPayment[],
  today: string,
): Expense[] {
  const expenses: Expense[] = []
  for (const payment of payments) {
    let month = monthKey(payment.startDate)
    const last = payment.endDate
      ? monthKey(payment.endDate) < today.slice(0, 7)
        ? monthKey(payment.endDate)
        : today.slice(0, 7)
      : today.slice(0, 7)
    for (; compareMonth(month, last) <= 0; month = addMonths(month, 1)) {
      const date = occurrenceDate(payment, month)
      if (!date || date > today) continue
      expenses.push({
        id: `recurring:${payment.id}:${date}`,
        kind: payment.kind,
        amountPaise: payment.amountPaise,
        currency: payment.currency,
        accountId: payment.accountId,
        category: payment.category,
        bucket: payment.bucket,
        date,
        note: payment.name,
        createdAt: Date.parse(`${date}T12:00:00`),
        recurringPaymentId: payment.id,
      })
    }
  }
  return expenses
}
