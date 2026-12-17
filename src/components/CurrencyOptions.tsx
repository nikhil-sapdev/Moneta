import { currencyOptions } from '../lib/currency'

const { common, others } = currencyOptions()

/** Option lists for a currency select: popular currencies first. */
export default function CurrencyOptions() {
  return (
    <>
      <optgroup label="Popular">
        {common.map((item) => (
          <option key={item.code} value={item.code}>
            {item.label}
          </option>
        ))}
      </optgroup>
      <optgroup label="All currencies">
        {others.map((item) => (
          <option key={item.code} value={item.code}>
            {item.label}
          </option>
        ))}
      </optgroup>
    </>
  )
}
