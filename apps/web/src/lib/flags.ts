export function flagCode(country: string | null | undefined) {
  const code = country?.trim().toLowerCase() ?? ''
  return /^[a-z]{2}$/.test(code) && code !== 'xx' && code !== 'zz' ? code : undefined
}
