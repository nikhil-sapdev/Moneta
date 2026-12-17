import { getDefaultCurrency, type Priced } from '../lib/currency'
import { countLabel } from '../lib/format'

/** Explains how expenses in other currencies are counted in totals. */
export default function CurrencyNote({ expenses }: { expenses: Priced[] }) {
  const code = getDefaultCurrency()
  const other = expenses.filter((e) => e.currency !== code)
  if (other.length === 0) return null
  const unknown = other.filter((e) => e.baseMinor === null).length
  return (
    <p className="currency-note">
      {unknown > 0
        ? `${countLabel(unknown, 'expense')} in other currencies ${
            unknown === 1 ? 'is' : 'are'
          } not counted until exchange rates load.`
        : `Expenses in other currencies are counted in ${code} at recent exchange rates.`}
    </p>
  )
}
