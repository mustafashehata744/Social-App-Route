import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { request, sessionKey } from './api'
import type { User } from './api'

export type AuthPayload = { token: string; user: User }
const readSession = () => sessionStorage.getItem(sessionKey) || ''
const Session = createContext({ token:'', user:null as User | null, expired:false, loading:false, error:null as unknown, finish: (_: AuthPayload) => {}, setToken: (_: string) => {}, logout: () => {}, retry: () => {} })
export const useSession = () => useContext(Session)
export function SessionProvider({ children }: { children: ReactNode }) {
  const [token, setStoredToken] = useState(readSession)
  const [user, setUser] = useState<User | null>(null)
  const [expired, setExpired] = useState(false)
  const [loading, setLoading] = useState(Boolean(token))
  const [error, setError] = useState<unknown>(null)
  const [retryKey, setRetryKey] = useState(0)
  function setToken(value: string) {
    if (value) sessionStorage.setItem(sessionKey, value)
    else sessionStorage.removeItem(sessionKey)
    setStoredToken(value)
  }
  useEffect(() => {
    const onExpired = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== readSession()) return
      setToken(''); setUser(null); setExpired(true); setError(null)
    }
    window.addEventListener('saha-expired', onExpired)
    return () => window.removeEventListener('saha-expired', onExpired)
  }, [])
  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    setLoading(true); setError(null)
    request<{ user: User }>('/users/profile-data', { token, signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setUser(result.data.user)
    }).catch(e => {
      if (!controller.signal.aborted) setError(e)
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [token, retryKey])
  return <Session.Provider value={{ token, user, expired, loading, error,
    finish: (result) => { setUser(result.user); setToken(result.token); setExpired(false) }, setToken,
    logout: () => { setToken(''); setUser(null); setExpired(false); setError(null) },
    retry: () => setRetryKey(key => key + 1),
  }}>{children}</Session.Provider>
}
