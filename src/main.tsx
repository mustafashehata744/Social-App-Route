import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { Bell, House, LogOut, UserRound, UsersRound } from 'lucide-react'
import { AuthPage, LanguageButton, PasswordPage } from './account'
import { Detail, Feed, Profile } from './posts'
import { Notifications, People, Person } from './social'
import { SessionProvider, useSession } from './session'
import { Avatar, ErrorBox, Loading, Wordmark } from './ui'
import { ThemeControl, ThemeProvider } from './theme'
import { words } from './words'
import type { Copy, Lang } from './words'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/500.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/ibm-plex-sans-arabic/700.css'
import './styles.css'

const menu = [{ path:'/', key:'feed', Icon:House },{ path:'/profile', key:'profile',Icon:UserRound },{ path:'/notifications',key:'alerts',Icon:Bell }] as const
function Shell({ w,lang,toggle }: { w: Copy; lang: Lang; toggle: () => void }) {
  const { token,user,loading,error,retry,logout } = useSession()
  const location = useLocation()
  const onFeed = location.pathname === '/'
  useEffect(()=>{const prior=history.scrollRestoration;history.scrollRestoration='manual';return()=>{history.scrollRestoration=prior}},[])
  const feedY = useRef(0)
  const [visitedFeed, setVisitedFeed] = useState(onFeed)
  useEffect(() => { if(onFeed) setVisitedFeed(true) },[onFeed])
  useLayoutEffect(() => {
    window.scrollTo(0, onFeed ? feedY.current : 0)
    const remember = () => { if(onFeed) feedY.current = window.scrollY }
    window.addEventListener('scroll',remember,{passive:true})
    document.getElementById('main')?.focus({preventScroll:true})
    return () => window.removeEventListener('scroll',remember)
  },[onFeed,location.pathname])
  if (!token) return <Navigate to="/login" replace state={{from:location.pathname}}/>
  return <div className="shell">
    <a className="skip" href="#main" onClick={e => {e.preventDefault(); document.getElementById('main')?.focus()}}>{w.skip}</a>
    <header className="top"><div className="top-inner"><Wordmark w={w} to="/"/><div className="top-tools"><LanguageButton w={w} lang={lang} toggle={toggle}/><ThemeControl w={w}/><Link className="icon-button top-logout" to="/people" aria-label={w.people} title={w.people}><UsersRound size={19}/></Link><button className="icon-button top-logout" aria-label={w.logout} title={w.logout} onClick={logout}><LogOut size={20}/></button></div></div></header>
    <div className="shell-body"><aside className="rail"><nav className="nav" aria-label={w.menu}>{menu.map(({path,key,Icon}) => <NavLink to={path} end key={key}><Icon aria-hidden="true" size={22}/><span>{w[key]}</span></NavLink>)}</nav>
      <div className="rail-user"><Link className="signed-in" to="/people"><UsersRound size={18} aria-hidden="true"/>{w.people}</Link>{user && <Link className="signed-in" to="/profile"><Avatar user={user}/><bdi>{user.name}</bdi></Link>}<button className="logout" onClick={logout}><LogOut size={18} aria-hidden="true"/>{w.logout}</button><p>{w.onRoute}</p></div>
    </aside><main id="main" tabIndex={-1} className="main-content">{!user ? loading ? <Loading w={w}/> : <ErrorBox error={error || new Error()} w={w} retry={retry}/> : <>{(visitedFeed || onFeed) && <div hidden={!onFeed}><Feed w={w} lang={lang} active={onFeed}/></div>}{!onFeed && <Outlet/>}</>}</main></div>
  </div>
}
function App() {
  const [lang,setLang] = useState<Lang>(() => localStorage.getItem('saha.language') === 'en' ? 'en' : 'ar')
  const w = words[lang]
  const location = useLocation()
  useEffect(() => {
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; localStorage.setItem('saha.language',lang)
    const path = location.pathname
    const title = path === '/' ? w.feed : path === '/login' ? w.login : path === '/signup' ? w.signup : path === '/profile' ? w.profile : path === '/people' ? w.people : path.startsWith('/people/') ? w.publicProfile : path === '/notifications' ? w.alerts : path === '/settings/password' ? w.settings : path.startsWith('/posts/') ? w.detail : w.notFound
    document.title = `${title} | ${w.brand}`
  },[lang,location.pathname,w])
  const toggle = () => setLang(prev => prev === 'ar' ? 'en' : 'ar')
  return <Routes>
    <Route path="/login" element={<AuthPage key="login" mode="login" w={w} lang={lang} toggle={toggle}/>} />
    <Route path="/signup" element={<AuthPage key="signup" mode="signup" w={w} lang={lang} toggle={toggle}/>} />
    <Route element={<Shell w={w} lang={lang} toggle={toggle}/>}>
      <Route index element={null}/>
      <Route path="posts/:id" element={<Detail w={w} lang={lang}/>} />
      <Route path="people" element={<People w={w}/>} />
      <Route path="people/:id" element={<Person w={w}/>} />
      <Route path="notifications" element={<Notifications w={w}/>} />
      <Route path="profile" element={<Profile w={w}/>} />
      <Route path="settings/password" element={<PasswordPage w={w}/>} />
      <Route path="*" element={<section><h1>{w.notFound}</h1><Link className="text-button" to="/">{w.back}</Link></section>} />
    </Route>
  </Routes>
}

createRoot(document.getElementById('root')!).render(<HashRouter><ThemeProvider><SessionProvider><App/></SessionProvider></ThemeProvider></HashRouter>)
