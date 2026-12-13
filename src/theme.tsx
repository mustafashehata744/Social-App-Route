import { createContext, useContext, useLayoutEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import type { Copy } from './words'

type Theme = 'auto' | 'light' | 'dark'
const ThemeContext = createContext({theme:'auto' as Theme,select: (_theme:Theme) => {}})
export function ThemeProvider({children}:{children:ReactNode}) {
  const [theme,select] = useState<Theme>(()=>{
    const preference=localStorage.getItem('nexora.theme')
    return preference==='dark'||preference==='light'?preference:'auto'
  })
  useLayoutEffect(()=>{
    document.documentElement.dataset.theme=theme
    localStorage.setItem('nexora.theme',theme)
  },[theme])
  return <ThemeContext.Provider value={{theme,select}}>{children}</ThemeContext.Provider>
}
export function ThemeControl({w}:{w:Copy}) {
  const {theme,select}=useContext(ThemeContext)
  const choices=[['auto',w.themeAuto,Monitor],['light',w.themeLight,Sun],['dark',w.themeDark,Moon]] as const
  const Icon=choices.find(([key])=>key===theme)?.[2] ?? Monitor
  return <details className="dropdown theme-control" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}>
    <summary className="icon-button" title={w.themeLabel} aria-label={w.themeLabel}><Icon size={17} aria-hidden="true"/></summary>
    <div className="dropdown-items">{choices.map(([key,label,Symbol])=><button type="button" key={key} aria-pressed={key===theme} onClick={e=>{select(key);const menu=e.currentTarget.closest('details');if(menu){menu.open=false;menu.querySelector('summary')?.focus()}}}><Symbol size={15} aria-hidden="true"/>{label}</button>)}</div>
  </details>
}
