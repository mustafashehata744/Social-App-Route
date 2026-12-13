import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { MessageSquareText } from 'lucide-react'
import { ApiError, httpsImage } from './api'
import type { User } from './api'
import type { Copy } from './words'

export function Wordmark({ w, to }: { w: Copy; to?: string }) {
  const mark = <><span className="brand-icon"><MessageSquareText size={20} aria-hidden="true" /></span>{w.brand}</>
  return to ? <Link className="brand" to={to}>{mark}</Link> : <span className="brand">{mark}</span>
}
export function Avatar({ user, size = 'small' }: { user?: User; size?: 'small' | 'large' }) {
  const photo = httpsImage(user?.photo)
  return <span className={`avatar avatar-${size}`} aria-hidden="true"><span>{Array.from(user?.name?.trim() || '?')[0]?.toUpperCase()}</span>{photo && <img src={photo} alt="" referrerPolicy="no-referrer" onError={e => e.currentTarget.hidden = true} />}</span>
}
export function Media({ src, alt }: { src?: string; alt: string }) {
  const url = httpsImage(src)
  return url ? <img className="post-image" src={url} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={e => e.currentTarget.hidden = true} /> : null
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}
export function ErrorBox({ error, w, login = false, retry }: { error: unknown; w: Copy; login?: boolean; retry?: () => void }) {
  if (!error) return null
  const code = error instanceof ApiError ? error.status : 0
  const title = code === 404 ? w.gone : login && [400,401,403].includes(code) ? w.wrongLogin : code === 403 ? w.forbidden : [400,409,422].includes(code) ? w.validation : error instanceof TypeError ? w.network : w.error
  const detail = error instanceof ApiError && code < 500 && !login && code !== 404 ? error.message : ''
  return <div className="message problem" role="alert"><div>{title}</div>{detail && <small dir="auto">{detail}</small>}{retry && <button className="text-button" onClick={retry}>{w.retry}</button>}</div>
}
export function Empty({ children }: { children: ReactNode }) { return <p className="message empty">{children}</p> }
export function Loading({ w }: { w: Copy }) { return <p className="message muted" role="status">{w.loading}</p> }
export function Confirm({ title, w, busy, error, onCancel, onConfirm }: { title: string; w: Copy; busy: boolean; error: unknown; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const el = ref.current; el?.showModal(); return () => el?.close() }, [])
  return <dialog className="dialog" ref={ref} aria-labelledby="confirm-title" onCancel={e => { e.preventDefault(); if (!busy) onCancel() }}><h2 id="confirm-title">{title}</h2><p className="muted">{w.deleteNote}</p><ErrorBox error={error} w={w}/><div className="actions"><button className="secondary" onClick={onCancel} disabled={busy} autoFocus>{w.cancel}</button><button className="danger" onClick={onConfirm} disabled={busy}>{busy ? w.saving : w.delete}</button></div></dialog>
}
export function Stamp({ value, lang }: { value?: string; lang: string }) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? null : <time dateTime={value}>{new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { day:'numeric', month:'short', year:'numeric' }).format(date)}</time>
}
