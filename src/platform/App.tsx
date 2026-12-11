import { useEffect, useState } from 'react'
import { NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { Activity, ArrowRight, BarChart3, LogOut, Megaphone, Moon, School, ShieldAlert, Sun } from 'lucide-react'
import { aanmeldenMet } from '../lib/aanmelden'
import { cn } from '../lib/utils'
import { Invoer, Knop, Veld } from '../components/ui'
import { sb } from './client'
import { Gebruik } from './Gebruik'
import { Scholen, SchoolDetail } from './Scholen'
import { Status } from './Status'
import { Mededelingen } from './Mededelingen'

const SECTIES = [
  { pad: '', label: 'Gebruik', lang: 'Gebruik en cijfers', uitleg: 'Hoe Krijt gebruikt wordt, over alle scholen heen.', icoon: BarChart3 },
  { pad: 'scholen', label: 'Scholen', lang: 'Scholen', uitleg: 'Scholen toevoegen en instellen, directie en rechten.', icoon: School },
  { pad: 'status', label: 'Status', lang: 'Systeemstatus', uitleg: 'Databank, functies en pushmeldingen.', icoon: Activity },
  { pad: 'mededelingen', label: 'Mededelingen', lang: 'Mededelingen', uitleg: 'Een bericht bovenaan Krijt, voor iedereen of een deel.', icoon: Megaphone },
]

export function PlatformLogo({ klein }: { klein?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-white">
      <svg viewBox="0 0 64 64" className={klein ? 'size-8' : 'size-9'} aria-hidden>
        <rect width="64" height="64" rx="16" fill="#4f3fc9" />
        <path d="M22 16v32M42 17 23.5 33.5M28 29l15 19" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="48" cy="16" r="4" fill="#f3d34a" />
      </svg>
      <span className="leading-none">
        <span className="block text-[17px] font-bold tracking-tight">Krijt</span>
        <span className="block text-[11px] font-semibold tracking-[.14em] text-[var(--zijbalk-zacht)] uppercase">Platform</span>
      </span>
    </span>
  )
}

function useSessie() {
  const [s, setS] = useState<Session | null | undefined>(undefined)
  const qc = useQueryClient()
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setS(data.session))
    const { data } = sb.auth.onAuthStateChange((e, x) => { setS(x); if (e === 'SIGNED_OUT') qc.clear() })
    return () => data.subscription.unsubscribe()
  }, [qc])
  return s
}

function Aanmelden() {
  const [wie, setWie] = useState('')
  const [ww, setWw] = useState('')
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  useEffect(() => { document.title = 'Aanmelden · Krijt Platform' }, [])
  return (
    <div className="flex min-h-dvh flex-col bg-bg md:items-center md:justify-center md:p-6">
      <div className="zijbalk px-6 pt-[max(1.5rem,var(--safe-t))] pb-6 md:hidden"><PlatformLogo /></div>
      <form onSubmit={async (e) => { e.preventDefault(); setFout(''); setBezig(true); setFout((await aanmeldenMet(sb, wie, ww)) ?? ''); setBezig(false) }}
        className="w-full px-5 py-8 md:max-w-sm md:overflow-hidden md:rounded-3xl md:border md:border-line md:bg-surface md:p-0 md:shadow-sm">
        <div className="zijbalk hidden px-6 py-5 md:block"><PlatformLogo /></div>
        <div className="space-y-4 md:p-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Aanmelden</h1>
            <p className="mt-1 text-muted">Enkel voor de beheerder van Krijt.</p>
          </div>
          <Veld label="E-mailadres"><Invoer type="email" autoComplete="username" autoCapitalize="none" value={wie} onChange={(e) => setWie(e.target.value)} required /></Veld>
          <Veld label="Wachtwoord"><Invoer type="password" autoComplete="current-password" value={ww} onChange={(e) => setWw(e.target.value)} required /></Veld>
          {fout && <p className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood" role="alert">{fout}</p>}
          <Knop type="submit" className="w-full" bezig={bezig}>Aanmelden <ArrowRight className="size-4" /></Knop>
        </div>
      </form>
    </div>
  )
}

function Thema() {
  const [donker, setDonker] = useState(() => document.documentElement.classList.contains('dark'))
  return (
    <button type="button" aria-label={donker ? 'Lichte weergave' : 'Donkere weergave'} title={donker ? 'Lichte weergave' : 'Donkere weergave'}
      onClick={() => { const d = !donker; setDonker(d); document.documentElement.classList.toggle('dark', d); try { localStorage.setItem('krijt-thema', d ? 'donker' : 'licht') } catch { /* */ } }}
      className="inline-flex size-10 items-center justify-center rounded-lg text-[var(--zijbalk-ink)] hover:bg-white/[.08] hover:text-white">
      {donker ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
    </button>
  )
}

function Shell({ email }: { email: string }) {
  const loc = useLocation()
  const deel = loc.pathname.replace(/^\/+/, '').split('/')[0]
  const s = SECTIES.find((x) => x.pad === deel) ?? SECTIES[0]
  useEffect(() => { document.title = `${s.lang} · Krijt Platform` }, [s])
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])
  const afmelden = () => sb.auth.signOut({ scope: 'local' })
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="zijbalk sticky top-0 hidden h-dvh flex-col gap-6 px-3 py-5 md:flex">
        <div className="px-3"><PlatformLogo /></div>
        <nav aria-label="Platform" className="flex-1">
          <ul className="space-y-0.5">
            {SECTIES.map((x) => (
              <li key={x.pad}>
                <NavLink to={'/' + x.pad} end={x.pad === ''} className={({ isActive }) => cn('relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-[14px] font-medium',
                  isActive ? 'bg-white/[.09] text-white before:absolute before:inset-y-2 before:-left-3 before:w-[3px] before:rounded-r before:bg-[#a597ff]' : 'text-[var(--zijbalk-ink)] hover:bg-white/[.05] hover:text-white')}>
                  <x.icoon className="size-[18px]" aria-hidden />{x.lang}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-1 border-t border-white/10 pt-3 pl-3">
          <span className="min-w-0 flex-1 truncate text-xs text-[var(--zijbalk-zacht)]" title={email}>{email}</span>
          <Thema />
          <button type="button" onClick={afmelden} aria-label="Afmelden" title="Afmelden" className="inline-flex size-10 items-center justify-center rounded-lg text-[var(--zijbalk-ink)] hover:bg-white/[.08] hover:text-white"><LogOut className="size-4" aria-hidden /></button>
        </div>
      </aside>

      <header className="zijbalk sticky top-0 z-30 pt-safe md:hidden">
        <div className="flex h-14 items-center gap-2 pr-1 pl-4">
          <PlatformLogo klein />
          <span className="flex-1" />
          <Thema />
          <button type="button" onClick={afmelden} aria-label="Afmelden" className="inline-flex size-11 items-center justify-center rounded-xl text-white hover:bg-white/10"><LogOut className="size-5" aria-hidden /></button>
        </div>
      </header>

      <main className="min-w-0 bg-bg px-4 pt-5 pb-[calc(5.5rem+var(--safe-b))] md:px-8 md:pt-8 md:pb-10 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <header className="mb-6">
            <h1 className="text-[24px] leading-tight font-semibold tracking-tight md:text-[28px]">{s.lang}</h1>
            <p className="mt-1 text-muted">{s.uitleg}</p>
          </header>
          <Outlet />
        </div>
      </main>

      <nav aria-label="Platform" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-safe backdrop-blur md:hidden">
        <ul className="grid grid-cols-4">
          {SECTIES.map((x) => (
            <li key={x.pad}>
              <NavLink to={'/' + x.pad} end={x.pad === ''} className={({ isActive }) => cn('flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium', isActive ? 'text-bord' : 'text-muted')}>
                <x.icoon className="size-5" aria-hidden />{x.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

function GeenToegang({ email }: { email: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg p-6 text-center">
      <div className="zijbalk rounded-2xl px-4 py-3"><PlatformLogo /></div>
      <ShieldAlert className="mt-4 size-8 text-muted" aria-hidden />
      <h1 className="text-xl font-semibold">Geen toegang</h1>
      <p className="max-w-sm text-muted">{email} is geen beheerder van Krijt. Dit deel is enkel voor de beheerder van het hele platform.</p>
      <Knop variant="rand" onClick={() => sb.auth.signOut({ scope: 'local' })}><LogOut className="size-4" />Afmelden</Knop>
    </div>
  )
}

export function PlatformApp() {
  const sessie = useSessie()
  const eigenaar = useQuery({
    queryKey: ['platform', 'eigenaar', sessie?.user.id], enabled: !!sessie,
    queryFn: async () => (await sb.rpc('is_eigenaar')).data === true,
  })
  const splash = <div className="flex min-h-dvh items-center justify-center bg-bg"><div className="zijbalk animate-pulse rounded-2xl px-4 py-3"><PlatformLogo /></div></div>
  if (sessie === undefined) return splash
  if (!sessie) return <Aanmelden />
  if (eigenaar.isLoading) return splash
  const email = sessie.user.email ?? ''
  if (!eigenaar.data) return <GeenToegang email={email} />
  return (
    <Routes>
      <Route element={<Shell email={email} />}>
        <Route index element={<Gebruik />} />
        <Route path="scholen" element={<Scholen />} />
        <Route path="scholen/:id" element={<SchoolDetail />} />
        <Route path="status" element={<Status />} />
        <Route path="mededelingen" element={<Mededelingen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
