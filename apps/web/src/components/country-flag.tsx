'use client'

import { Globe2 } from 'lucide-react'
import { useState } from 'react'
import { flagCode } from '../lib/flags'
import { countryLabel } from '../lib/time'

function Flag({ code }: { code?: string }) {
  const [failed, setFailed] = useState(false)
  if (code && !failed) {
    const label = countryLabel(code)
    return <img className="country-flag" src={`/flags/${code}.svg`} alt={label} title={label}
      width="20" height="15" onError={() => setFailed(true)} />
  }
  const label = '國家或地區未提供'
  return <span className="country-flag country-flag-fallback" role="img" aria-label={label} title={label}>
    <Globe2 size={15} aria-hidden />
  </span>
}

export function CountryFlag({ code }: { code?: string | null }) {
  const normalized = flagCode(code)
  return <Flag code={normalized} key={normalized} />
}
