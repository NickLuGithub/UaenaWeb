'use client'

import { useSearchParams } from 'next/navigation'

export function useSearch() {
  const search = useSearchParams()
  function changeSearch(update: (search: URLSearchParams) => void, replace: boolean) {
    const next = new URLSearchParams(window.location.search)
    update(next)
    const query = next.toString()
    const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    if (replace) window.history.replaceState(null, '', url)
    else window.history.pushState(null, '', url)
  }
  return { search, changeSearch }
}
