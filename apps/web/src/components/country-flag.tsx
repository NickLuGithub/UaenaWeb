/// <reference types="vite/client" />
import { Globe2 } from 'lucide-react'
import { countryLabel } from '../lib/time'

const flags = import.meta.glob<string>('../../node_modules/flag-icons/flags/4x3/*.svg', {
  eager: true, import: 'default', query: '?url&no-inline',
})

export function CountryFlag({ code }: { code?: string | null }) {
  const normalized = code?.trim().toUpperCase() ?? ''
  const url = /^[A-Z]{2}$/.test(normalized) && normalized !== 'XX' && normalized !== 'ZZ'
    ? flags[`../../node_modules/flag-icons/flags/4x3/${normalized.toLowerCase()}.svg`]
    : undefined
  const label = url ? countryLabel(normalized) : '國家或地區未提供'
  return url
    ? <img className="country-flag" src={url} alt={label} title={label} width="20" height="15" />
    : <span className="country-flag country-flag-fallback" role="img" aria-label={label} title={label}>
      <Globe2 size={15} aria-hidden />
    </span>
}
