export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

export interface User {
  id: string
  email: string
}
interface AuthResponse {
  accessToken: string
  user: User
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// The access token lives only in memory. The httpOnly refresh cookie restores the session on reload.
let accessToken: string | null = null
export const setAccessToken = (token: string | null) => {
  accessToken = token
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message = Array.isArray(body.message) ? body.message[0] : body.message
    throw new ApiError(res.status, message ?? `Request failed (${res.status})`)
  }
  return body as T
}

const raw = (path: string, init: RequestInit = {}) =>
  fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      // JSON bodies are strings. A FormData body must NOT get this header: the browser adds the multipart boundary itself.
      ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init.headers,
    },
  })

// Refresh tokens rotate, so concurrent refreshes would look like token reuse to the server.
// Share one in-flight request between all callers (this also covers React StrictMode's double effect).
let inflightRefresh: Promise<AuthResponse | null> | null = null
export function refreshSession(): Promise<AuthResponse | null> {
  inflightRefresh ??= (async () => {
    try {
      const res = await raw('/auth/refresh', { method: 'POST' })
      if (!res.ok) {
        setAccessToken(null)
        return null
      }
      const data = await parse<AuthResponse>(res)
      setAccessToken(data.accessToken)
      return data
    } finally {
      inflightRefresh = null
    }
  })()
  return inflightRefresh
}

/** Authenticated request: on a 401 it refreshes once and retries. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res = await raw(path, init)
  if (res.status === 401 && (await refreshSession())) res = await raw(path, init)
  return parse<T>(res)
}

/** Authenticated download (e.g. a CSV export). Refreshes the session once on a 401, like api(). */
export async function apiDownload(path: string): Promise<Blob> {
  let res = await raw(path)
  if (res.status === 401 && (await refreshSession())) res = await raw(path)
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new ApiError(res.status, body.message ?? `Download failed (${res.status})`)
  }
  return res.blob()
}

async function authCall(path: string, email: string, password: string) {
  const data = await parse<AuthResponse>(
    await raw(path, { method: 'POST', body: JSON.stringify({ email, password }) }),
  )
  setAccessToken(data.accessToken)
  return data.user
}
export const login = (email: string, password: string) => authCall('/auth/login', email, password)

/** Public demo sign-in: the server creates a throwaway account with sample data and signs it in. */
export async function startDemo() {
  const data = await parse<AuthResponse>(await raw('/auth/demo', { method: 'POST' }))
  setAccessToken(data.accessToken)
  return data.user
}
export const register = (email: string, password: string) =>
  authCall('/auth/register', email, password)

export async function logout() {
  await raw('/auth/logout', { method: 'POST' }).catch(() => undefined)
  setAccessToken(null)
}

export const getHealth = async () => parse<{ status: string }>(await fetch(`${API_URL}/health`))
