import type { ApiErrorBody } from '@uaena/shared'

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
  const response = await fetch(`/api/v1${path}`, { credentials: 'same-origin', ...options, headers })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as ApiErrorBody | null
    throw new ApiError(response.status, body?.error?.message ?? '服務暫時無法使用')
  }
  return response.status === 204 ? undefined as T : response.json()
}
export function readApi<T>(path: string, signal?: AbortSignal) {
  return api<T>(path, { signal })
}
export function params(values: Record<string, string | number | undefined>) {
  return new URLSearchParams(Object.entries(values).filter((entry): entry is [string, string | number] =>
    entry[1] !== undefined && entry[1] !== '').map(([key, value]) => [key, String(value)])).toString()
}
