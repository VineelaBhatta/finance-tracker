import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import * as client from '../api/client'
import { AuthContext, type AuthState } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<client.User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    client.refreshSession().then((session) => {
      if (!active) return
      setUser(session?.user ?? null)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    setUser(await client.login(email, password))
  }, [])
  const register = useCallback(async (email: string, password: string) => {
    setUser(await client.register(email, password))
  }, [])
  const startDemo = useCallback(async () => {
    queryClient.clear()
    setUser(await client.startDemo())
  }, [queryClient])
  const logout = useCallback(async () => {
    await client.logout()
    queryClient.clear()
    setUser(null)
  }, [queryClient])

  const value = useMemo<AuthState>(
    () => ({ user, loading, login, register, startDemo, logout }),
    [user, loading, login, register, startDemo, logout],
  )
  return <AuthContext value={value}>{children}</AuthContext>
}
