import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ArrowUpRight, LogOut, Menu, Moon, Sun, X } from 'lucide-react'
import { useMij } from '../lib/data'
import { useRechten } from '../lib/rechten'
import { afmelden, onthoudNaam } from '../lib/supabase'
import { cn, naam, ROL_LABEL } from '../lib/utils'
import { Avatar } from '../components/ui'
import { SECTIES, sectieVan, type Sectie } from './onderdelen'
import { useSchool } from '../lib/school'
import { MededelingBalk } from '../components/Mededeling'

export const krijtUrl = (pad = '') => import.meta.env.BASE_URL + pad

export function BeheerLogo({ klein }: { klein?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-white">
      <svg viewBox="0 0 64 64" className={klein ? 'size-8' : 'size-9'} aria-hidden>
        <rect width="64" height="64" rx="16" fill="#2d6cb5" />
        <path d="M22 16v32M42 17 23.5 33.5M28 29l15 19" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="48" cy="16" r="4" fill="#f3d34a" />
      </svg>
      <span className="leading-none">
        <span className="block text-[17px] font-bold tracking-tight">Krijt</span>
        <span className="block text-[11px] font-semibold tracking-[.14em] text-[var(--zijbalk-zacht)] uppercase">Beheer</span>
      </span>
    </span>
  )
}

function Thema({ knop }: { knop: string }) {
  const [donker, setDonker] = useState(() => document.documentElement.classList.contains('dark'))
  const wissel = () => {
    const d = !donker
    setDonker(d)
    document.documentElement.classList.toggle('dark', d)
    try { localStorage.setItem('krijt-thema', d ? 'donker' : 'licht') } catch { /* */ }
  }
  return (
    <button type="button" onClick={wissel} className={knop} aria-label={donker ? 'Lichte weergave' : 'Donkere weergave'} title={donker ? 'Lichte weergave' : 'Donkere weergave'}>
      {donker ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
    </button>
  )
}

function Navigatie({ klik }: { klik?: () => void }) {
  const rechten = useRechten().data ?? {}
  const zichtbaar = SECTIES.filter((s) => !s.recht || rechten[s.recht])
  const groepen = [null, 'Mensen', 'School', 'Onderwijs'] as const
  const Item = ({ s }: { s: Sectie }) => (
    <NavLink to={'/' + s.pad} end={s.pad === ''} onClick={klik}
      className={({ isActive }) => cn('relative flex min-h-[38px] items-center gap-3 rounded-lg px-3 text-[14px] font-medium transition-colors',
        isActive ? 'bg-white/[.09] text-white before:absolute before:inset-y-2 before:-left-3 before:w-[3px] before:rounded-r before:bg-[#74a6e6]' : 'text-[var(--zijbalk-ink)] hover:bg-white/[.05] hover:text-white')}>
      <s.icoon className="size-[18px] shrink-0" aria-hidden />
      <span className="truncate">{s.label}</span>
      {rechten[s.recht ?? 'rollen'] === 'bekijken' && s.recht && <span className="ml-auto text-[10px] font-semibold tracking-wide text-[var(--zijbalk-zacht)] uppercase">Bekijken</span>}
    </NavLink>
  )
  return (
    <nav aria-label="Beheer" className="space-y-4">
      {groepen.map((g) => {
        const items = zichtbaar.filter((s) => s.groep === g)
        if (!items.length) return null
        return (
          <div key={g ?? 'start'}>
            {g && <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-[.12em] text-[var(--zijbalk-zacht)] uppercase">{g}</p>}
            <ul className="space-y-0.5">{items.map((s) => <li key={s.pad}><Item s={s} /></li>)}</ul>
          </div>
        )
      })}
    </nav>
  )
}

function Onderkant() {
  const { ik } = useMij()
  const knop = 'inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-[var(--zijbalk-ink)] hover:bg-white/[.08] hover:text-white'
  return (
    <div className="border-t border-white/10 pt-3">
      <a href={krijtUrl()} className="mb-2 flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm text-[var(--zijbalk-ink)] hover:bg-white/[.06]">
        <ArrowUpRight className="size-4" aria-hidden />Naar Krijt
      </a>
      <div className="flex items-center gap-2 rounded-lg pl-2">
        <Avatar p={ik} klein />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-white">{naam(ik)}</span>
          <span className="block truncate text-xs text-[var(--zijbalk-zacht)]">{ROL_LABEL[ik.rol]}</span>
        </span>
        <Thema knop={knop} />
        <button type="button" onClick={() => afmelden()} className={knop} aria-label="Afmelden" title="Afmelden"><LogOut className="size-4" aria-hidden /></button>
      </div>
    </div>
  )
}

export function Shell() {
  const { ik } = useMij()
  const loc = useLocation()
  const s = sectieVan(loc.pathname)
  const [open, setOpen] = useState(false)
  const school = useSchool().data
  useEffect(() => { document.title = s.pad ? `${s.label} · Krijt Beheer` : 'Krijt Beheer' }, [s])
  useEffect(() => { onthoudNaam(`${naam(ik)} · ${ROL_LABEL[ik.rol]}`) }, [ik])
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [loc.pathname])
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('keydown', k)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [open])

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[248px_minmax(0,1fr)]">
      <a href="#inhoud" className="sr-only-focus fixed top-2 left-2 z-[60] rounded-lg bg-surface px-3 py-2 text-sm font-medium">Naar de inhoud</a>

      {/* Computer: vaste zijbalk */}
      <aside className="zijbalk sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto px-3 py-5 md:flex">
        <div className="px-3"><BeheerLogo />{school && <p className="mt-2.5 truncate text-xs font-medium text-[var(--zijbalk-zacht)]" title={school.naam}>{school.naam}</p>}</div>
        <div className="flex-1"><Navigatie /></div>
        <Onderkant />
      </aside>

      {/* Gsm: bovenbalk met menu */}
      <header className="zijbalk sticky top-0 z-30 pt-safe md:hidden">
        <div className="flex h-14 items-center gap-2 px-2">
          <button type="button" onClick={() => setOpen(true)} aria-label="Menu openen" aria-expanded={open}
            className="inline-flex size-11 items-center justify-center rounded-xl text-white hover:bg-white/10"><Menu className="size-5" /></button>
          <span className="min-w-0 flex-1 truncate text-[16px] font-semibold text-white">{s.label}</span>
          <BeheerLogo klein />
          <span className="w-1" />
        </div>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal aria-label="Menu">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="zijbalk opschuiven absolute inset-y-0 left-0 flex w-[min(86vw,320px)] flex-col gap-5 overflow-y-auto px-3 pt-[max(1rem,var(--safe-t))] pb-[max(1rem,var(--safe-b))]">
            <div className="flex items-center justify-between pl-3">
              <BeheerLogo />
              <button type="button" onClick={() => setOpen(false)} aria-label="Menu sluiten" className="inline-flex size-11 items-center justify-center rounded-xl text-white hover:bg-white/10"><X className="size-5" /></button>
            </div>
            <div className="flex-1"><Navigatie klik={() => setOpen(false)} /></div>
            <Onderkant />
          </div>
        </div>
      )}

      <main id="inhoud" className="min-w-0 bg-bg px-4 pt-5 pb-[max(2rem,var(--safe-b))] md:px-8 md:pt-8 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <header className="mb-6">
            <h1 className="hidden text-[28px] leading-tight font-semibold tracking-tight md:block">{s.pad ? s.label : `Goeiedag, ${ik.voornaam}`}</h1>
            {s.pad === '' && <h1 className="text-[24px] leading-tight font-semibold tracking-tight md:hidden">Goeiedag, {ik.voornaam}</h1>}
            <p className="mt-1 text-muted">{s.uitleg}</p>
          </header>
          <MededelingBalk className="mb-5" />
          <Outlet />
        </div>
      </main>
    </div>
  )
}
