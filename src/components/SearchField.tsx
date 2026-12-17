type Props = {
  id: string
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
}

export default function SearchField({
  id,
  label,
  placeholder,
  value,
  onChange,
}: Props) {
  return (
    <div className="search-field">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10.8" cy="10.8" r="6.3" />
        <path d="m15.5 15.5 4.2 4.2" />
      </svg>
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          aria-label={`Clear ${label.toLowerCase()}`}
          onClick={() => onChange('')}
        >
          ✕
        </button>
      )}
    </div>
  )
}
