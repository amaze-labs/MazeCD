import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, setUnauthenticatedHandler } from '../api/client'
import { checkSession } from './session'
import { sleep } from './sleep'

type AuthState = {
  /** undefined while the initial check is in flight. */
  authenticated: boolean | undefined
  /** Why that check has no answer yet, when the server is not giving one. */
  unreachable: string
  login: (password: string) => Promise<void>
  logout: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState<boolean | undefined>(undefined)
  const [unreachable, setUnreachable] = useState('')

  useEffect(() => {
    setUnauthenticatedHandler(() => setAuthenticated(false))
    const ctrl = new AbortController()
    void checkSession({
      ask: () => api.get('/api/auth/me'),
      onAnswer: setAuthenticated,
      onUnreachable: setUnreachable,
      wait: () => sleep(3_000, ctrl.signal),
      signal: ctrl.signal,
    })
    return () => ctrl.abort()
  }, [])

  const login = useCallback(async (password: string) => {
    await api.post('/api/auth/login', { password })
    setAuthenticated(true)
  }, [])

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout')
    setAuthenticated(false)
  }, [])

  return <Ctx.Provider value={{ authenticated, unreachable, login, logout }}>{children}</Ctx.Provider>
}

export function useAuth() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
