import { useRef } from 'react'
import { ChevronDown, Check, Globe2 } from 'lucide-react'
import { countryLabel } from '../../lib/time'
import { CountryFlag } from '../country-flag'

export function CountryFilter({ value, countries, onChange }: {
  value: string; countries: string[]; onChange: (value: string) => void
}) {
  const disclosure = useRef<HTMLDetailsElement>(null)
  const trigger = useRef<HTMLElement>(null)

  function close() {
    if (disclosure.current) disclosure.current.open = false
    trigger.current?.focus()
  }

  return <details className="concert-country-filter" ref={disclosure}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
    }}
    onKeyDown={event => {
      if (event.key === 'Escape' && event.currentTarget.open) {
        event.preventDefault()
        close()
      }
    }}>
    <summary ref={trigger} className="concert-country-trigger" aria-label={`國家或地區 · ${value ? countryLabel(value) : '全部國家'}`}>
      {value ? <CountryFlag code={value} /> : <Globe2 size={16} aria-hidden />}
      <span>{value ? countryLabel(value) : '全部國家'}</span><ChevronDown size={14} aria-hidden />
    </summary>
    <div className="concert-country-options" role="group" aria-label="國家或地區">
      {['', ...countries].map(code => <button type="button" key={code} aria-pressed={value === code} onClick={() => {
        onChange(code)
        close()
      }}>
        {code ? <CountryFlag code={code} /> : <Globe2 size={16} aria-hidden />}
        <span>{code ? countryLabel(code) : '全部國家'}</span>
        {value === code && <Check size={15} aria-hidden />}
      </button>)}
    </div>
  </details>
}
