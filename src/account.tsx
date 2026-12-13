import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Languages, MessageCircle, Image, Aperture } from 'lucide-react'
import { ThemeControl } from './theme'
import { request } from './api'
import { useSession } from './session'
import type { AuthPayload } from './session'
import { ErrorBox, Field, Wordmark } from './ui'
import type { Copy, Lang } from './words'

const minDate = '1900-01-01'
const passwordRules = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\p{L}\p{N}\s]).{8,}$/u
const value = (data: FormData, field: string) => String(data.get(field) ?? '')
export function LanguageButton({ lang, w, toggle }: { lang: Lang; w: Copy; toggle: () => void }) {
  return <button className="language" type="button" onClick={toggle} title={w.language}><Languages size={17} aria-hidden="true"/><span lang={lang === 'ar' ? 'en' : 'ar'}>{lang === 'ar' ? 'English' : 'عربي'}</span></button>
}
export function AuthPage({ mode, lang, w, toggle }: { mode:'login'|'signup'; lang: Lang; w: Copy; toggle: () => void }) {
  const signup = mode === 'signup'
  const { token, finish, expired } = useSession()
  const nav = useNavigate()
  const location = useLocation()
  const [error, setError] = useState<unknown>(null)
  const [fieldError, setFieldError] = useState('')
  const [busy, setBusy] = useState(false)
  const from = (location.state as { from?: string } | null)?.from
  const afterLogin = from?.startsWith('/') && !from.startsWith('//') ? from : '/'
  if (token) return <Navigate to={afterLogin} replace />
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(null); setFieldError('')
    const fields = new FormData(e.currentTarget)
    const password = value(fields, 'password')
    const rePassword = value(fields, 'rePassword')
    if (signup && !passwordRules.test(password)) { setFieldError(w.passwordHint); return }
    if (signup && password !== rePassword) { setFieldError(w.mismatch); return }
    const email = value(fields, 'email').trim()
    const login = value(fields, 'login').trim()
    const body = signup ? { email, password, name: value(fields,'name').trim(), username: value(fields,'username').trim(), dateOfBirth: value(fields,'dateOfBirth'), gender:value(fields,'gender'), rePassword } : { login, password }
    setBusy(true)
    try {
      const result = await request<AuthPayload>(signup ? '/users/signup' : '/users/signin', { method:'POST', body })
      if (!result.data?.token || !result.data.user?._id) throw new Error('Missing session')
      finish(result.data); nav(afterLogin, { replace:true })
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return <div className="guest">
    <a className="skip" href="#main" onClick={e => {e.preventDefault(); document.getElementById('main')?.focus()}}>{w.skip}</a>
    <header className="guest-header"><Wordmark w={w}/><div className="top-tools"><LanguageButton lang={lang} w={w} toggle={toggle}/><ThemeControl w={w}/></div></header>
    <main id="main" tabIndex={-1} className="auth-layout">
      <section className="auth-form"><h1>{signup ? w.signup : w.login}</h1>
        {expired && !signup && <p className="message" role="status">{w.expired}</p>}
        <form className="form" onSubmit={submit}>
          {signup && <div className="field-pair"><Field label={w.name}><input name="name" required minLength={2} maxLength={60} autoComplete="name" placeholder={w.nameExample}/></Field><Field label={w.username}><input name="username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9_]+" autoComplete="username" dir="ltr" placeholder={w.userExample}/></Field></div>}
          <Field label={signup ? w.email : w.identifier}><input type={signup ? "email" : "text"} name={signup ? "email" : "login"} required autoComplete={signup ? "email" : "username"} autoCapitalize="none" spellCheck={false} placeholder="ahmed@example.com" dir="ltr" /></Field>
          {signup && <div className="field-pair"><Field label={w.birth}><input type="date" name="dateOfBirth" min={minDate} max={new Date().toISOString().slice(0,10)} autoComplete="bday" aria-describedby="date-example" required /><small id="date-example" className="field-example">{w.dateExample}</small></Field><Field label={w.gender}><select name="gender" required defaultValue=""><option value="" disabled>{w.genderExample}</option><option value="female">{w.female}</option><option value="male">{w.male}</option></select></Field></div>}
          <Field label={w.password}><input type="password" name="password" autoComplete={signup ? 'new-password' : 'current-password'} aria-describedby={signup ? 'password-hint' : undefined} placeholder={signup ? w.passwordExample : undefined} required dir="ltr" /></Field>
          {signup && <><p className="hint" id="password-hint">{w.passwordHint}</p><Field label={w.confirm}><input type="password" name="rePassword" autoComplete="new-password" placeholder={w.passwordExample} required dir="ltr" /></Field></>}
          {fieldError && <p className="message problem" role="alert">{fieldError}</p>}
          <ErrorBox error={error} w={w} login={!signup} />
          <button className="primary auth-submit" disabled={busy}>{busy ? (signup ? w.saving : w.signingIn) : signup ? w.signup : w.login}<ArrowUpRight size={17} aria-hidden="true" /></button>
        </form>
        <div className="switch-account"><Link to={signup ? '/login' : '/signup'} state={location.state}>{signup ? `${w.haveAccount} ${w.login}` : w.createNow}</Link></div>
        {!signup && <p className="copyright muted">{w.copyright.split(" © ")[0]} <bdi dir="ltr">© {w.copyright.split(" © ")[1]}</bdi></p>}
      </section>
      <aside className="auth-side"><div className="side-note"><h2>{w.sideTitle}</h2><p>{w.sideText}</p></div><div className="auth-drawing" aria-hidden="true"><div className="drawing-top"><span/><span/><span/></div><div className="drawing-grid"><div><Image size={64} strokeWidth={1.25}/></div><div><Aperture size={28} strokeWidth={1.35}/></div><div><MessageCircle size={34} strokeWidth={1.35}/></div></div><div className="drawing-lines"><span/><span/></div></div></aside>
    </main>
  </div>
}
export function PasswordPage({ w }: { w: Copy }) {
  const { token, setToken } = useSession()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState<unknown>(null)
  const [fieldError,setFieldError] = useState('')
  const [done,setDone] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(null); setFieldError(''); setDone(false)
    const form = e.currentTarget
    const fields = new FormData(form)
    const password = value(fields,'password'), newPassword = value(fields,'newPassword')
    if (password === newPassword) { setFieldError(w.newPasswordSame); return }
    if (!passwordRules.test(newPassword)) { setFieldError(w.passwordHint); return }
    if (newPassword !== value(fields,'confirm')) { setFieldError(w.mismatch); return }
    setBusy(true)
    try {
      const result = await request<{token: string}>('/users/change-password', { method:'PATCH', token, body: { password,newPassword } })
      if (!result.data?.token) throw new Error('Missing updated token')
      setToken(result.data.token); form.reset(); setDone(true)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return <section className="settings"><h1>{w.settings}</h1><form className="form" onSubmit={submit}>
    <Field label={w.currentPassword}><input name="password" type="password" autoComplete="current-password" required dir="ltr"/></Field>
    <Field label={w.newPassword}><input name="newPassword" type="password" autoComplete="new-password" required aria-describedby="new-hint" dir="ltr"/></Field>
    <p className="hint" id="new-hint">{w.passwordHint}</p>
    <Field label={w.confirmNew}><input name="confirm" type="password" autoComplete="new-password" required dir="ltr"/></Field>
    {fieldError && <p className="message problem" role="alert">{fieldError}</p>}<ErrorBox error={error} w={w}/>{done && <p className="message success" role="status">{w.passwordChanged}</p>}
    <button className="primary" disabled={busy}>{busy ? w.saving : w.save}</button>
  </form></section>
}
