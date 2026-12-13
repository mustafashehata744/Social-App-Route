import { useCallback, useEffect, useRef, useState } from 'react'
import type { Page } from './api'
import type { Copy } from './words'

export function usePages<T extends { _id: string }>(read: (page: number, signal: AbortSignal) => Promise<Page<T>>) {
  const [items, setItems] = useState<T[]>([])
  const [next, setNext] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const call = useRef<AbortController | null>(null)
  const load = useCallback(async (page = 1) => {
    call.current?.abort()
    const controller = new AbortController()
    call.current = controller
    setError(null); setLoading(true)
    try {
      const result = await read(page, controller.signal)
      if (controller.signal.aborted) return
      setItems(previous => page === 1 ? result.items : [...new Map([...previous, ...result.items].map(item => [item._id,item])).values()]); setNext(result.next)
    } catch (e) { if (!controller.signal.aborted) setError(e) }
    finally { if (!controller.signal.aborted) setLoading(false) }
  }, [read])
  useEffect(() => { void load(); return () => call.current?.abort() }, [load])
  return { items, next, loading, error, load, setItems }
}
export function More({ w, next, loading, load }: { w: Copy; next: number | null; loading: boolean; load: (page: number) => void }) {
  return next ? <button className="secondary more" disabled={loading} onClick={() => load(next)}>{loading ? w.loading : w.loadMore}</button> : null
}
