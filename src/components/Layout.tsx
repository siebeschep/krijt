import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BookOpen, CalendarDays, FlaskConical, GraduationCap, Home, ListChecks, LogOut, Mail, MoreHorizontal, Search, Settings2, Sparkles, UserRound } from 'lucide-react'
import { useMij, useOngelezen } from '../lib/data'
import { DEMO, supabase } from '../lib/supabase'
import type { Rol } from '../lib/types'
import { cn, naam, ROL_LABEL } from '../lib/utils'
import { Avatar, IconKnop, Venster } from './ui'
import { Zoeker } from './Zoeker'

export function Logo({ klein }: { klein?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className={klein ? 'size-8' : 'size-9'} aria-hidden>
        <rect width="64" height="64" rx="16" fill="var(--bord)" />
        <path d="M22 16v32M42 17 23.5 33.5M28 29l15 19" fill="none" stroke="var(--bord-ink)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="48" cy="16" r="4" fill="var(--krijt)" />
      </svg>
      <span className="text-[19px] font-bold tracking-tight">Krijt</span>
    </span>
  )
}

interface NavItem { pad: string; label: string; icoon: typeof Home; rollen: Rol[] }
const ALLE: Rol[] = ['leerling', 'leerkracht', 'ouder', 'admin']
export const NAV: NavItem[] = [
  { pad: '/', label: 'Vandaag', icoon: Home, rollen: ALLE },
  { pad: '/agenda', label: 'Agenda', icoon: CalendarDays, rollen: ALLE },
  { pad: '/taken', label: 'Taken', icoon: ListChecks, rollen: ['leerling', 'ouder'] },
  { pad: '/punten', label: 'Punten', icoon: GraduationCap, rollen: ALLE },
  { pad: '/berichten', label: 'Berichten', icoon: Mail, rollen: ALLE },
  { pad: '/vakken', label: 'Vakken', icoon: BookOpen, rollen: ALLE },
  { pad: '/planner', label: 'Studieplanner', icoon: Sparkles, rollen: ['leerling', 'ouder'] },
  { pad: '/beheer', label: 'Beheer', icoon: Settings2, rollen: ['admin'] },
]
const ONDERAAN = ['/', '/agenda', '/punten', '/berichten']

function KindKiezer() {
  const { rol, kinderen, doel, kiesKind } = useMij()
  if (rol !== 'ouder' || kinderen.length < 1) return null
  return (
    <div className="flex gap-1 rounded-xl bg-surface-2 p-1" role="group" aria-label="Kies van welk kind je de gegevens ziet">
      {kinderen.map((k) => (
        <button key={k.id} type="button" aria-pressed={doel?.id === k.id} onClick={() => kiesKind(k.id)}
          className={cn('min-h-9 flex-1 rounded-lg px-3 text-sm font-medium whitespace-nowrap', doel?.id === k.id ? 'bg-surface shadow-sm ring-1 ring-line' : 'text-muted')}>
          {k.voornaam}
        </button>
      ))}
    </div>
  )
}

function Badge({ n }: { n: number }) {
  if (!n) return null
  return <span className="ml-auto min-w-5 rounded-full bg-rood px-1.5 text-center text-[11px] leading-5 font-semibold text-white num">{n > 99 ? '99+' : n}<span className="sr-only"> ongelezen</span></span>
}

/** Hoogte van een overlay van de hosting (bv. Netlify-badge) onderaan het scherm, zodat de navigatie erboven blijft. */
function useOnderrand() {
  const [h, setH] = useState(0)
  useEffect(() => {
    const meet = () => {
      let max = 0
      for (const el of document.querySelectorAll<HTMLElement>('body > iframe, body > [id*="badge"]')) {
        const r = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        if (s.position === 'fixed' && s.display !== 'none' && s.visibility !== 'hidden' && r.height > 0 && r.height < 160 && window.innerHeight - r.bottom < 24) max = Math.max(max, window.innerHeight - r.top)
      }
      setH((v) => (v === max ? v : max))
    }
    meet()
    const mo = new MutationObserver(meet)
    mo.observe(document.body, { childList: true, subtree: false, attributes: true, attributeFilter: ['style', 'class'] })
    window.addEventListener('resize', meet)
    const t = setInterval(meet, 2000)
    return () => { mo.disconnect(); window.removeEventListener('resize', meet); clearInterval(t) }
  }, [])
  useEffect(() => { document.documentElement.style.setProperty('--onderrand', `${h}px`) }, [h])
  return h
}

const TITELS: [RegExp, string][] = [
  [/^\/$/, 'Vandaag'], [/^\/agenda/, 'Agenda'], [/^\/taken/, 'Taken'], [/^\/punten/, 'Punten'], [/^\/berichten/, 'Berichten'],
  [/^\/vakken/, 'Vakken'], [/^\/planner/, 'Studieplanner'], [/^\/beheer/, 'Beheer'], [/^\/profiel/, 'Profiel'],
]

export function Layout() {
  const { ik, rol, doel, basis } = useMij()
  const ongelezen = useOngelezen()
  const [zoek, setZoek] = useState(false)
  const [meer, setMeer] = useState(false)
  const loc = useLocation()
  const nav = useNavigate()
  const items = NAV.filter((n) => n.rollen.includes(rol))

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const typt = t.closest('input,textarea,select,[contenteditable]')
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typt)) { e.preventDefault(); setZoek(true) }
      if (!typt && !e.metaKey && !e.ctrlKey && !e.altKey && /^[1-8]$/.test(e.key)) {
        const it = items[Number(e.key) - 1]
        if (it) nav(it.pad)
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [items, nav])
  useEffect(() => {
    setMeer(false)
    window.scrollTo(0, 0)
    const t = TITELS.find(([r]) => r.test(loc.pathname))?.[1]
    document.title = t ? `${t} · Krijt` : 'Krijt'
  }, [loc.pathname])
  const onderrand = useOnderrand()

  const klas = basis.klas.get((doel ?? ik).klas_id ?? '')
  const afmelden = () => {
    try { sessionStorage.setItem('krijt-afgemeld', '1') } catch { /* */ }
    supabase.auth.signOut()
  }
  const isOnderaan = (pad: string) => pad === '/' ? loc.pathname === '/' : loc.pathname.startsWith(pad)
  const meerActief = !ONDERAAN.some(isOnderaan)

  return (
    <div className="min-h-dvh md:pl-64">
      <a href="#inhoud" className="sr-only-focus fixed top-2 left-2 z-[70] rounded-xl bg-bord px-4 py-2 font-medium text-bord-ink">Naar de inhoud</a>
      {/* Zijbalk (laptop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface md:flex">
        <div className="px-5 pt-5 pb-4"><Logo /></div>
        <div className="px-3">
          <button onClick={() => setZoek(true)} className="flex h-10 w-full items-center gap-2 rounded-xl border border-line bg-bg px-3 text-sm text-muted hover:text-ink">
            <Search className="size-4 shrink-0" /> <span className="truncate">Zoeken…</span>
            <kbd className="ml-auto rounded-md border border-line px-1.5 text-[11px] whitespace-nowrap">Ctrl K</kbd>
          </button>
        </div>
        {rol === 'ouder' && <div className="px-3 pt-3"><KindKiezer /></div>}
        <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Hoofdmenu">
          {items.map((n, i) => (
            <NavLink key={n.pad} to={n.pad} end={n.pad === '/'}
              className={({ isActive }) => cn('group flex h-10 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors', isActive ? 'bg-bord-soft text-bord' : 'text-muted hover:bg-surface-2 hover:text-ink')}>
              <n.icoon className="size-[18px]" />
              {n.label}
              {n.pad === '/berichten' ? <Badge n={ongelezen} /> : <kbd className="ml-auto hidden text-[11px] text-muted group-hover:inline" aria-hidden>{i + 1}</kbd>}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <div className="flex items-center gap-2">
            <NavLink to="/profiel" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-2 hover:bg-surface-2">
              <Avatar p={ik} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{naam(ik)}</span>
                <span className="block truncate text-xs text-muted">{ROL_LABEL[rol]}{klas && rol === 'leerling' ? ` · ${klas.naam}` : ''}</span>
              </span>
            </NavLink>
            <IconKnop label="Afmelden" onClick={afmelden}><LogOut className="size-[18px]" /></IconKnop>
          </div>
        </div>
      </aside>

      {/* Bovenbalk (gsm) */}
      <header className="pt-safe sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur md:hidden">
        <div className="flex h-14 items-center gap-2 px-4">
          <Logo klein />
          <div className="ml-auto flex items-center">
            <IconKnop label="Zoeken" onClick={() => setZoek(true)}><Search className="size-5" /></IconKnop>
            <NavLink to="/profiel" aria-label="Profiel" className="ml-1"><Avatar p={ik} klein /></NavLink>
          </div>
        </div>
        {rol === 'ouder' && <div className="px-4 pb-2.5"><KindKiezer /></div>}
      </header>

      <main id="inhoud" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pt-5 md:px-8 md:pt-8 md:pb-12 focus:outline-none" style={{ paddingBottom: `calc(7rem + ${onderrand}px)` }}>
        {DEMO && (
          <p className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted">
            <FlaskConical className="size-4 shrink-0 text-bord" aria-hidden />
            <span><b className="font-semibold text-ink">Demo-omgeving.</b> Alle namen, punten en berichten zijn fictief.</span>
          </p>
        )}
        <Outlet />
      </main>

      {/* Onderbalk (gsm) */}
      <nav className="pb-safe fixed inset-x-0 z-30 border-t border-line bg-surface md:hidden" style={{ bottom: onderrand }} aria-label="Snelmenu">
        <div className="grid grid-cols-5">
          {items.filter((n) => ONDERAAN.includes(n.pad)).map((n) => (
            <NavLink key={n.pad} to={n.pad} end={n.pad === '/'}
              className={({ isActive }) => cn('relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium', isActive ? 'text-bord' : 'text-muted')}>
              {({ isActive }) => (
                <>
                  <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors', isActive && 'bg-bord-soft')}><n.icoon className="size-[22px]" aria-hidden /></span>
                  <span className={cn(isActive && 'font-semibold')}>{n.label}</span>
                  {n.pad === '/berichten' && ongelezen > 0 && (
                    <span className="absolute top-1.5 left-1/2 ml-2.5 min-w-4 rounded-full bg-rood px-1 text-center text-[10px] leading-4 font-semibold text-white">{ongelezen}<span className="sr-only"> ongelezen</span></span>
                  )}
                </>
              )}
            </NavLink>
          ))}
          <button type="button" onClick={() => setMeer(true)} aria-haspopup="dialog" aria-expanded={meer}
            aria-label={`Meer: ${items.filter((n) => !ONDERAAN.includes(n.pad)).map((n) => n.label).join(', ')}, profiel`}
            className={cn('flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium', meerActief ? 'text-bord' : 'text-muted')}>
            <span className={cn('flex h-7 w-12 items-center justify-center rounded-full', meerActief && 'bg-bord-soft')}><MoreHorizontal className="size-[22px]" aria-hidden /></span>
            <span className={cn(meerActief && 'font-semibold')}>Meer</span>
          </button>
        </div>
      </nav>

      <Venster open={meer} sluit={() => setMeer(false)} titel="Alle onderdelen">
        <div className="grid grid-cols-2 gap-2">
          {items.filter((n) => !ONDERAAN.includes(n.pad)).map((n) => <MeerTegel key={n.pad} to={n.pad} icoon={<n.icoon className="size-5" />} label={n.label} />)}
          <MeerTegel to="/profiel" icoon={<UserRound className="size-5" />} label="Profiel" />
          <button onClick={afmelden} className="flex h-20 flex-col items-start justify-between rounded-2xl bg-surface-2 p-3 text-left font-medium text-rood">
            <LogOut className="size-5" /> Afmelden
          </button>
        </div>
      </Venster>

      <Zoeker open={zoek} sluit={() => setZoek(false)} />
    </div>
  )
}

function MeerTegel({ to, icoon, label }: { to: string; icoon: ReactNode; label: string }) {
  return (
    <NavLink to={to} className={({ isActive }) => cn('flex h-20 flex-col items-start justify-between rounded-2xl p-3 font-medium', isActive ? 'bg-bord-soft text-bord ring-2 ring-bord' : 'bg-surface-2')}>
      {icoon} {label}
    </NavLink>
  )
}
