import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CalendarPlus, Moon, PenSquare, Search, Sparkles, UserRound } from 'lucide-react'
import { useItems, useMij } from '../lib/data'
import { cn, dagLabel, naam, plusDagen, ROL_LABEL, vandaag } from '../lib/utils'
import { NAV } from './Layout'
import { VakBlok } from './ui'

interface Resultaat { id: string; groep: string; label: string; sub?: string; icoon: ReactNode; doe: () => void; zoek: string }

export function wisselThema() {
  const donker = document.documentElement.classList.toggle('dark')
  try { localStorage.setItem('krijt-thema', donker ? 'donker' : 'licht') } catch { /* geen opslag */ }
}

export function Zoeker({ open, sluit }: { open: boolean; sluit: () => void }) {
  const { rol, basis, lesgroepIds, beheert, ik } = useMij()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const invoer = useRef<HTMLInputElement>(null)
  const items = useItems(vandaag(), plusDagen(vandaag(), 60), open ? lesgroepIds : [])

  useEffect(() => {
    if (!open) return
    const vorig = document.activeElement as HTMLElement | null
    setQ(''); setSel(0)
    setTimeout(() => invoer.current?.focus(), 20)
    return () => { if (vorig && document.contains(vorig)) vorig.focus() }
  }, [open])

  const alles = useMemo<Resultaat[]>(() => {
    const ga = (pad: string) => () => { nav(pad); sluit() }
    const r: Resultaat[] = []
    for (const n of NAV.filter((n) => n.rollen.includes(rol)))
      r.push({ id: 'p' + n.pad, groep: 'Ga naar', label: n.label, icoon: <n.icoon className="size-4" />, doe: ga(n.pad), zoek: n.label })
    r.push({ id: 'a-bericht', groep: 'Snel', label: 'Nieuw bericht', icoon: <PenSquare className="size-4" />, doe: ga('/berichten?nieuw=1'), zoek: 'nieuw bericht mail sturen' })
    if (beheert) r.push({ id: 'a-item', groep: 'Snel', label: 'Nieuwe taak of toets', icoon: <CalendarPlus className="size-4" />, doe: ga('/agenda?nieuw=1'), zoek: 'nieuwe taak toets agenda meebrengen' })
    if (rol === 'leerling') r.push({ id: 'a-plan', groep: 'Snel', label: 'Studieplan maken', icoon: <Sparkles className="size-4" />, doe: ga('/planner'), zoek: 'studieplan planner leren examen' })
    r.push({ id: 'a-thema', groep: 'Snel', label: 'Licht of donker thema', icoon: <Moon className="size-4" />, doe: () => { wisselThema(); sluit() }, zoek: 'thema donker licht dark mode' })
    for (const id of lesgroepIds) {
      const v = basis.vakVan(id)
      const k = basis.klas.get(basis.lesgroep.get(id)?.klas_id ?? '')
      if (v && rol !== 'ouder') r.push({ id: 'v' + id, groep: 'Vakken', label: v.naam, sub: beheert ? k?.naam : undefined, icoon: <VakBlok vak={v} />, doe: ga('/vakken/' + id), zoek: `${v.naam} ${v.kort} ${k?.naam ?? ''}` })
    }
    for (const it of items.data ?? []) {
      const v = basis.vakVan(it.lesgroep_id)
      r.push({ id: 'i' + it.id, groep: 'Agenda', label: it.titel, sub: `${v?.naam ?? ''} · ${dagLabel(it.datum, true)}`, icoon: <VakBlok vak={v} />, doe: ga('/agenda?datum=' + it.datum), zoek: `${it.titel} ${v?.naam ?? ''} ${it.type}` })
    }
    for (const p of basis.profielen) {
      if (p.id === ik.id) continue
      if (rol === 'leerling' && p.rol === 'ouder') continue
      r.push({ id: 'm' + p.id, groep: 'Mensen', label: naam(p), sub: ROL_LABEL[p.rol] + (p.klas_id ? ' · ' + (basis.klas.get(p.klas_id)?.naam ?? '') : ''), icoon: <UserRound className="size-4" />, doe: ga('/berichten?aan=' + p.id), zoek: `${naam(p)} ${p.rol}` })
    }
    return r
  }, [rol, basis, lesgroepIds, beheert, items.data, nav, sluit, ik.id])

  const gefilterd = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return alles.filter((r) => r.groep === 'Ga naar' || r.groep === 'Snel').slice(0, 12)
    const delen = t.split(/\s+/)
    return alles.filter((r) => delen.every((d) => r.zoek.toLowerCase().includes(d))).slice(0, 30)
  }, [alles, q])

  useEffect(() => setSel(0), [q])
  if (!open) return null

  const toets = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(gefilterd.length - 1, s + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) }
    if (e.key === 'Enter') gefilterd[sel]?.doe()
    if (e.key === 'Escape') sluit()
  }

  let vorigeGroep = ''
  return (
    <div className="fixed inset-0 z-[55] flex items-start justify-center p-3 pt-[10dvh]" role="dialog" aria-modal aria-label="Zoeken">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={sluit} />
      <div className="opkomen relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-5 text-muted" />
          <input ref={invoer} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={toets}
            placeholder="Zoek een vak, taak, persoon of actie…" aria-label="Zoeken" role="combobox" aria-expanded="true" aria-controls="zoek-resultaten" aria-activedescendant={gefilterd[sel] ? `zr-${gefilterd[sel].id}` : undefined}
            className="h-14 flex-1 bg-transparent text-base outline-none focus-visible:outline-none placeholder:text-muted" />
          <button type="button" onClick={sluit} className="rounded-md border border-line px-2 py-1 text-xs text-muted hover:text-ink">Esc<span className="sr-only"> – sluiten</span></button>
        </div>
        <ul id="zoek-resultaten" className="max-h-[60dvh] overflow-y-auto p-2" role="listbox" aria-label="Resultaten">
          {gefilterd.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Niets gevonden voor “{q}”.</li>}
          {gefilterd.map((r, i) => {
            const kop = r.groep !== vorigeGroep ? r.groep : null
            vorigeGroep = r.groep
            return (
              <li key={r.id} role="presentation">
                {kop && <div role="presentation" className="px-3 pt-2.5 pb-1 text-xs font-medium text-muted">{kop}</div>}
                <button id={`zr-${r.id}`} role="option" aria-selected={i === sel} tabIndex={-1} onMouseMove={() => setSel(i)} onClick={r.doe}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left', i === sel && 'bg-surface-2')}>
                  <span className="flex size-8 shrink-0 items-center justify-center text-muted">{r.icoon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{r.label}</span>
                    {r.sub && <span className="block truncate text-xs text-muted">{r.sub}</span>}
                  </span>
                  {i === sel && <ArrowRight className="size-4 text-muted" />}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
