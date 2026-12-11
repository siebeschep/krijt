import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BookOpen, CalendarDays, ClipboardList, FlaskConical, GraduationCap, Home, ListChecks, LogOut, Mail, MoreHorizontal, Search, Settings2, Sparkles, UserRound, UserX } from 'lucide-react'
import { useMij } from '../lib/data'
import { useMeldingen } from '../lib/meldingen'
import { afmelden as afmeldenTabblad, DEMO, onthoudNaam } from '../lib/supabase'
import type { Rol } from '../lib/types'
import { cn, naam, ROL_LABEL, vandaag } from '../lib/utils'
import { huidigeExamenperiode } from '../lib/examens'
import { inVolgorde, MAX_BALK, STANDAARD_BALK, useMenu } from '../lib/menu'
import { Avatar, IconKnop, Venster } from './ui'
import { Zoeker } from './Zoeker'

import { Logo } from './Logo'
import { magIets, useRechten } from '../lib/rechten'
import { useSchool, useSchoolKleur } from '../lib/school'
import { MededelingBalk } from './Mededeling'
export { Logo }

export interface NavItem { pad: string; label: string; kort?: string; icoon: typeof Home; rollen: Rol[] }
export const EXAMENS: NavItem = { pad: '/examens', label: 'Examens', icoon: ClipboardList, rollen: ['leerling', 'leerkracht', 'ouder', 'admin'] }
const ALLE: Rol[] = ['leerling', 'leerkracht', 'ouder', 'admin']
export const NAV: NavItem[] = [
  { pad: '/', label: 'Vandaag', icoon: Home, rollen: ALLE },
  { pad: '/agenda', label: 'Agenda', icoon: CalendarDays, rollen: ALLE },
  { pad: '/taken', label: 'Taken', icoon: ListChecks, rollen: ['leerling', 'ouder'] },
  { pad: '/resultaten', label: 'Resultaten', icoon: GraduationCap, rollen: ALLE },
  { pad: '/berichten', label: 'Berichten', icoon: Mail, rollen: ALLE },
  { pad: '/vakken', label: 'Vakken', icoon: BookOpen, rollen: ['leerling', 'leerkracht', 'admin'] },
  { pad: '/planner', label: 'Studieplanner', kort: 'Planner', icoon: Sparkles, rollen: ['leerling', 'ouder'] },
  { pad: '/afwezigheden', label: 'Afwezigheden', kort: 'Afwezig', icoon: UserX, rollen: ALLE },
  { pad: '/beheer', label: 'Beheer', icoon: Settings2, rollen: ['admin'] },
]
/** Alles wat je zelf kan ordenen (Vandaag staat altijd eerst). Beheer opent Krijt Beheer: voor de directie en wie er rechten heeft. */
export function menuBasis(rol: Rol, beheer = rol === 'admin'): NavItem[] {
  const lijst = NAV.filter((n) => n.pad !== '/' && n.pad !== '/beheer' && n.rollen.includes(rol))
  return beheer ? [...lijst, NAV.find((n) => n.pad === '/beheer')!] : lijst
}
/** Heeft deze leerkracht rechten in Krijt Beheer? (de directie altijd) */
export function useBeheerToegang(rol: Rol) {
  const r = useRechten(rol === 'leerkracht')
  return rol === 'admin' || magIets(r.data)
}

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

/** Het getal naast een pagina: hoeveel er daar nog openstaat. */
function Badge({ m, className }: { m?: { n: number; uitleg: string }; className?: string }) {
  if (!m?.n) return null
  return <span className={cn('min-w-5 rounded-full bg-rood px-1.5 text-center text-[11px] leading-5 font-semibold text-white num', className ?? 'ml-auto')}>{m.n > 99 ? '99+' : m.n}<span className="sr-only"> {m.uitleg}</span></span>
}

const TITELS: [RegExp, string][] = [
  [/^\/$/, 'Vandaag'], [/^\/agenda/, 'Agenda'], [/^\/taken/, 'Taken'], [/^\/resultaten/, 'Resultaten'], [/^\/rapport/, 'Rapport'], [/^\/afwezigheden/, 'Afwezigheden'], [/^\/examens/, 'Examens'], [/^\/berichten/, 'Berichten'],
  [/^\/vakken/, 'Vakken'], [/^\/planner/, 'Studieplanner'], [/^\/beheer/, 'Beheer'], [/^\/profiel/, 'Profiel'],
]

let gestart = false

export function Layout() {
  const { ik, rol, doel, basis } = useMij()
  const meldingen = useMeldingen()
  const [zoek, setZoek] = useState(false)
  const [meer, setMeer] = useState(false)
  const loc = useLocation()
  const nav = useNavigate()
  // Examenmodus: enkel Examens komt naar voren (ook onderaan op de gsm); Taken verdwijnt tijdens de examens
  const examen = huidigeExamenperiode(basis, rol === 'leerkracht' ? 21 : 14, rol === 'leerkracht')
  const { menu } = useMenu(ik.id)
  const beheer = useBeheerToegang(rol)
  const school = useSchool().data
  useSchoolKleur()
  const examenVoor = rol !== 'admin' && !!examen
  const items = useMemo(() => {
    let rest = menuBasis(rol, beheer)
    if (examen && rol !== 'admin') {
      const tijdens = examen.van <= vandaag() && examen.lessen_verbergen && examen.gepubliceerd
      rest = rest.filter((n) => !(tijdens && n.pad === '/taken'))
    }
    rest = inVolgorde(rest, menu?.volgorde ?? [])
    return [NAV[0], ...(examen && rol !== 'admin' ? [EXAMENS] : []), ...rest]
  }, [rol, examen, menu, beheer])
  // Onderbalk op de gsm: Vandaag, jouw gekozen knoppen (max. 4) en Meer
  const onderaan = useMemo(() => {
    const keuze = new Set([...(menu?.balk ?? STANDAARD_BALK), ...(examenVoor ? ['/examens'] : [])])
    return ['/', ...items.filter((n) => n.pad !== '/' && keuze.has(n.pad)).slice(0, MAX_BALK).map((n) => n.pad)]
  }, [items, menu, examenVoor])

  // Getal op het app-icoon (beginscherm): ongelezen berichten en wat nog openstaat
  const totaal = Object.values(meldingen).reduce((x, m) => x + m.n, 0)
  useEffect(() => {
    const n = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    if (totaal > 0) n.setAppBadge?.(totaal).catch(() => {})
    else n.clearAppBadge?.().catch(() => {})
  }, [totaal])

  // Onthoud wie in dit tabblad is aangemeld (om in een nieuw tabblad snel verder te gaan)
  useEffect(() => { onthoudNaam(`${naam(ik)} · ${ROL_LABEL[rol]}`) }, [ik, rol])

  // Bij opnieuw openen (app of website) altijd starten op Vandaag; ook na 10 minuten weg.
  // Uitzonderingen: herladen (⌘R) en links met ?open (bv. vanuit een melding).
  useEffect(() => {
    const pad = () => location.pathname.replace(import.meta.env.BASE_URL, '/').replace(/\/+$/, '')
    if (!gestart) {
      gestart = true
      const soort = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type
      const params = new URLSearchParams(location.search)
      if (params.has('open')) { params.delete('open'); nav({ pathname: pad() || '/', search: params.toString(), hash: location.hash }, { replace: true }) }
      else if (soort !== 'reload' && pad() !== '') nav('/', { replace: true })
    }
    let weg = 0
    let viaMelding = 0
    // Tik op een melding: naar die plaats in de app (de service worker legt het doel klaar en stuurt een bericht)
    let laatsteDoel = ''
    const naarMelding = (doel?: string) => {
      if (!doel || !doel.startsWith('/')) return
      if (doel === laatsteDoel && Date.now() - viaMelding < 5000) return // al onderweg (zelfde melding via een ander kanaal)
      laatsteDoel = doel
      viaMelding = Date.now()
      weg = 0
      nav(doel)
    }
    const volgMelding = async () => {
      try {
        if (!('caches' in window)) return
        const c = await caches.open('krijt-melding')
        const r = await c.match(`${import.meta.env.BASE_URL}__doel`)
        if (!r) return
        await c.delete(`${import.meta.env.BASE_URL}__doel`)
        const { pad: doel, t } = (await r.json()) as { pad: string; t: number }
        if (Date.now() - t < 120_000) naarMelding(doel)
      } catch { /* geen cache */ }
    }
    const bericht = (e: MessageEvent) => { if (e.data && typeof e.data.krijtNaar === 'string') { naarMelding(e.data.krijtNaar); caches?.open('krijt-melding').then((c) => c.delete(`${import.meta.env.BASE_URL}__doel`)).catch(() => {}) } }
    // iOS start de melding-afhandeling soms pas nádat de app zichtbaar is: een paar keer kijken
    const herhaal = () => { for (const ms of [0, 300, 900, 2000, 4000]) setTimeout(volgMelding, ms) }
    const terug = () => {
      if (weg && Date.now() - weg > 10 * 60_000 && Date.now() - viaMelding > 15_000 && pad() !== '' && !document.querySelector('[role=dialog]')) nav('/', { replace: true })
      weg = 0
      herhaal()
    }
    const zicht = () => { if (document.visibilityState === 'hidden') weg = Date.now(); else terug() }
    const toon = (e: PageTransitionEvent) => { if (e.persisted) terug() }
    const verberg = () => { weg = Date.now() }
    herhaal()
    document.addEventListener('visibilitychange', zicht)
    window.addEventListener('pageshow', toon)
    window.addEventListener('pagehide', verberg)
    window.addEventListener('focus', herhaal)
    navigator.serviceWorker?.addEventListener('message', bericht)
    navigator.serviceWorker?.startMessages?.() // berichten van de service worker meteen doorlaten
    let kanaal: BroadcastChannel | undefined
    try { kanaal = new BroadcastChannel('krijt-melding'); kanaal.onmessage = bericht } catch { /* oudere browser */ }
    return () => {
      document.removeEventListener('visibilitychange', zicht); window.removeEventListener('pageshow', toon); window.removeEventListener('pagehide', verberg)
      window.removeEventListener('focus', herhaal)
      navigator.serviceWorker?.removeEventListener('message', bericht)
      kanaal?.close()
    }
  }, [nav])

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

  const klas = basis.klas.get((doel ?? ik).klas_id ?? '')
  const afmelden = () => {
    try { sessionStorage.setItem('krijt-afgemeld', '1') } catch { /* */ }
    afmeldenTabblad()
  }
  const isOnderaan = (pad: string) => pad === '/' ? loc.pathname === '/' : loc.pathname.startsWith(pad)
  const meerActief = !onderaan.some(isOnderaan)

  return (
    <div className="min-h-dvh bg-bg md:pl-64 print:bg-white print:pl-0">
      <a href="#inhoud" className="sr-only-focus fixed top-2 left-2 z-[70] rounded-xl bg-bord px-4 py-2 font-medium text-bord-ink">Naar de inhoud</a>
      {/* Zijbalk (laptop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 print:!hidden flex-col border-r border-line bg-surface md:flex">
        <div className="px-5 pt-5 pb-4">
          <Logo />
          {school && <p className="mt-2 flex items-center gap-2 truncate text-xs font-medium text-muted" title={school.naam}>{school.logo && <img src={school.logo} alt="" className="size-5 rounded bg-white object-contain" />}<span className="truncate">{school.naam}</span></p>}
        </div>
        <div className="px-3">
          <button onClick={() => setZoek(true)} className="flex h-10 w-full items-center gap-2 rounded-xl border border-line bg-bg px-3 text-sm text-muted hover:text-ink">
            <Search className="size-4 shrink-0" /> <span className="truncate">Zoeken…</span>
            <kbd className="ml-auto rounded-md border border-line px-1.5 text-[11px] whitespace-nowrap">Ctrl K</kbd>
          </button>
        </div>
        {rol === 'ouder' && <div className="px-3 pt-3"><KindKiezer /></div>}
        <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Hoofdmenu">
          {items.map((n) => (
            <NavLink key={n.pad} to={n.pad} end={n.pad === '/'}
              className={({ isActive }) => cn('group flex h-10 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors', isActive ? 'bg-bord-soft text-bord' : 'text-muted hover:bg-surface-2 hover:text-ink')}>
              <n.icoon className="size-[18px]" />
              {n.label}
              <Badge m={meldingen[n.pad]} />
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
      <header className="print:hidden pt-safe sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur md:hidden">
        <div className="flex h-14 items-center gap-2 px-4">
          <Logo klein />
          <div className="ml-auto flex items-center">
            <IconKnop label="Zoeken" onClick={() => setZoek(true)}><Search className="size-5" /></IconKnop>
            <NavLink to="/profiel" aria-label="Profiel" className="ml-1"><Avatar p={ik} klein /></NavLink>
          </div>
        </div>
        {rol === 'ouder' && <div className="px-4 pb-2.5"><KindKiezer /></div>}
      </header>

      <main id="inhoud" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pt-5 pb-[calc(6.5rem+var(--safe-b))] md:px-8 md:pt-8 md:pb-12 focus:outline-none print:max-w-none print:p-0">
        {DEMO && (
          <p className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted print:hidden">
            <FlaskConical className="size-4 shrink-0 text-bord" aria-hidden />
            <span><b className="font-semibold text-ink">Demo-omgeving.</b> Alle namen, punten en berichten zijn fictief.</span>
          </p>
        )}
        <MededelingBalk className="mb-4 print:hidden" />
        <Outlet />
      </main>

      {/* Onderbalk (gsm) */}
      <nav className="print:hidden pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface md:hidden" aria-label="Snelmenu">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${onderaan.length + 1}, minmax(0, 1fr))` }}>
          {items.filter((n) => onderaan.includes(n.pad)).map((n) => (
            <NavLink key={n.pad} to={n.pad} end={n.pad === '/'}
              className={({ isActive }) => cn('relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium', isActive ? 'text-bord' : 'text-muted')}>
              {({ isActive }) => (
                <>
                  <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors', isActive && 'bg-bord-soft')}><n.icoon className="size-[22px]" aria-hidden /></span>
                  <span className={cn('max-w-full truncate px-0.5', onderaan.length > 4 && 'text-[11px] tracking-tight max-[359px]:text-[10px]', isActive && 'font-semibold')}>{n.kort ?? n.label}</span>
                  <Badge m={meldingen[n.pad]} className="absolute top-1 left-1/2 ml-2.5 !min-w-4 !px-1 !text-[10px] !leading-4" />
                </>
              )}
            </NavLink>
          ))}
          <button type="button" onClick={() => setMeer(true)} aria-haspopup="dialog" aria-expanded={meer}
            aria-label={`Meer: ${items.filter((n) => !onderaan.includes(n.pad)).map((n) => n.label).join(', ')}, profiel`}
            className={cn('flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium', meerActief ? 'text-bord' : 'text-muted')}>
            <span className={cn('relative flex h-7 w-12 items-center justify-center rounded-full', meerActief && 'bg-bord-soft')}><MoreHorizontal className="size-[22px]" aria-hidden />
              {items.some((n) => !onderaan.includes(n.pad) && meldingen[n.pad]) && <span className="absolute top-0 right-2 size-2 rounded-full bg-rood" aria-hidden />}</span>
            <span className={cn(onderaan.length > 4 && 'text-[11px] tracking-tight max-[359px]:text-[10px]', meerActief && 'font-semibold')}>Meer</span>
          </button>
        </div>
      </nav>

      <Venster open={meer} sluit={() => setMeer(false)} titel="Alle onderdelen">
        <div className="grid grid-cols-2 gap-2">
          {items.filter((n) => !onderaan.includes(n.pad)).map((n) => <MeerTegel key={n.pad} to={n.pad} icoon={<n.icoon className="size-5" />} label={n.label} badge={<Badge m={meldingen[n.pad]} className="absolute top-3 right-3" />} />)}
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

function MeerTegel({ to, icoon, label, badge }: { to: string; icoon: ReactNode; label: string; badge?: ReactNode }) {
  return (
    <NavLink to={to} className={({ isActive }) => cn('relative flex h-20 flex-col items-start justify-between rounded-2xl p-3 font-medium', isActive ? 'bg-bord-soft text-bord ring-2 ring-bord' : 'bg-surface-2')}>
      {icoon} {label}{badge}
    </NavLink>
  )
}
