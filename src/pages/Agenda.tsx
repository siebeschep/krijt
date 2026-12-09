import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { addDays, startOfWeek } from 'date-fns'
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import { useItems, useMij, useStatus } from '../lib/data'
import type { AgendaItem, RoosterSlot } from '../lib/types'
import { cn, DAGEN_KORT, datum, fmt, iso, LESUREN, naam, TYPE_META, vandaag } from '../lib/utils'
import { ItemDetail, ItemFormulier } from '../components/Items'
import { IconKnop, Keuze, Knop, PaginaKop, TypeLabel, VakBlok } from '../components/ui'

const UREN = [1, 2, 3, 4, 5, 6, 7, 8]

function ItemChip({ item, klaar, open }: { item: AgendaItem; klaar?: boolean; open: (i: AgendaItem) => void }) {
  const m = TYPE_META[item.type]
  return (
    <button onClick={(e) => { e.stopPropagation(); open(item) }}
      className={cn('block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-semibold', klaar && 'line-through opacity-60')}
      style={{ background: m.zacht, color: m.kleur }} title={item.titel}>
      {item.titel}
    </button>
  )
}

export function Agenda() {
  const { basis, rol, lesgroepIds, beheert, doel, ik } = useMij()
  const [params, setParams] = useSearchParams()
  const startDatum = params.get('datum') ?? vandaag()
  const [maandag, setMaandag] = useState(() => iso(startOfWeek(datum(startDatum), { weekStartsOn: 1 })))
  const [dagIdx, setDagIdx] = useState(() => Math.min(4, Math.max(0, (datum(startDatum).getDay() + 6) % 7)))
  const [klasId, setKlasId] = useState(basis.klassen[0]?.id ?? '')
  const [open, setOpen] = useState<AgendaItem | null>(null)
  const [form, setForm] = useState<{ item?: AgendaItem | null; datum?: string; lesgroep?: string; lesuur?: number } | null>(params.get('nieuw') ? {} : null)

  useEffect(() => {
    const d = params.get('datum')
    if (d) { setMaandag(iso(startOfWeek(datum(d), { weekStartsOn: 1 }))); setDagIdx(Math.min(4, (datum(d).getDay() + 6) % 7)) }
  }, [params])

  const groepen = useMemo(
    () => (rol === 'admin' ? basis.lesgroepen.filter((l) => l.klas_id === klasId).map((l) => l.id) : lesgroepIds),
    [rol, basis.lesgroepen, klasId, lesgroepIds],
  )
  const zondag = iso(addDays(datum(maandag), 6))
  const items = useItems(maandag, zondag, groepen)
  const status = useStatus(doel?.id)
  const dagen = [0, 1, 2, 3, 4].map((k) => iso(addDays(datum(maandag), k)))
  const slots = useMemo(() => {
    const ids = new Set(groepen)
    return basis.rooster.filter((r) => ids.has(r.lesgroep_id))
  }, [basis.rooster, groepen])

  const slotOp = (wd: number, u: number) => slots.filter((s) => s.weekdag === wd && s.lesuur === u)
  const itemsBij = (d: string, s: RoosterSlot) => (items.data ?? []).filter((i) => i.datum === d && i.lesgroep_id === s.lesgroep_id && i.lesuur === s.lesuur)
  const losseItems = (d: string, wd: number) =>
    (items.data ?? []).filter((i) => i.datum === d && !slots.some((s) => s.weekdag === wd && s.lesgroep_id === i.lesgroep_id && s.lesuur === i.lesuur))

  const week = (n: number) => setMaandag(iso(addDays(datum(maandag), n * 7)))
  const naarVandaag = () => {
    setMaandag(iso(startOfWeek(new Date(), { weekStartsOn: 1 })))
    setDagIdx(Math.min(4, (new Date().getDay() + 6) % 7))
    setParams({})
  }
  const nieuw = (d: string, s?: RoosterSlot) => beheert && (rol === 'admin' || basis.lesgroep.get(s?.lesgroep_id ?? '')?.leerkracht_id === ik.id || !s) && setForm({ datum: d, lesgroep: s?.lesgroep_id, lesuur: s?.lesuur })
  const klaar = status.data

  const celInhoud = (s: RoosterSlot, d: string) => {
    const lg = basis.lesgroep.get(s.lesgroep_id)
    const vak = basis.vak.get(lg?.vak_id ?? '')
    return (
      <>
        <div className="flex items-center gap-1.5">
          <span className="size-2 shrink-0 rounded-full" style={{ background: vak?.kleur }} />
          <span className="truncate text-[13px] font-semibold">{vak?.naam}</span>
        </div>
        <p className="truncate text-[11px] text-muted">{rol === 'leerkracht' ? basis.klas.get(lg?.klas_id ?? '')?.naam : naam(basis.profiel.get(lg?.leerkracht_id ?? ''))} · {s.lokaal}</p>
        <div className="mt-1 space-y-0.5">{itemsBij(d, s).map((i) => <ItemChip key={i.id} item={i} klaar={klaar?.has(i.id)} open={setOpen} />)}</div>
      </>
    )
  }

  return (
    <>
      <PaginaKop
        titel="Agenda"
        sub={<span className="first-letter:uppercase inline-block">Week van {fmt(maandag, 'd MMMM')}</span>}
        acties={
          <>
            {rol === 'admin' && (
              <Keuze value={klasId} onChange={(e) => setKlasId(e.target.value)} className="!h-10 !w-auto" aria-label="Klas">
                {basis.klassen.map((k) => <option key={k.id} value={k.id}>{k.naam}</option>)}
              </Keuze>
            )}
            <div className="flex items-center rounded-xl border border-line bg-surface">
              <IconKnop label="Vorige week" onClick={() => week(-1)}><ChevronLeft className="size-5" /></IconKnop>
              <button onClick={naarVandaag} className="h-10 px-2 text-sm font-medium">Vandaag</button>
              <IconKnop label="Volgende week" onClick={() => week(1)}><ChevronRight className="size-5" /></IconKnop>
            </div>
            {beheert && <Knop onClick={() => setForm({})}><CalendarPlus className="size-4" /><span className="hidden sm:inline">Nieuw</span></Knop>}
          </>
        }
      />

      {/* Laptop: weekrooster */}
      <div className="hidden overflow-hidden rounded-2xl border border-line bg-surface md:block">
        <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-line">
          <div />
          {dagen.map((d, k) => {
            const wd = k + 1
            const los = losseItems(d, wd)
            return (
              <div key={d} className={cn('border-l border-line px-2.5 py-2', d === vandaag() && 'bg-bord-soft')}>
                <p className="text-xs font-medium text-muted uppercase">{DAGEN_KORT[(k + 1) % 7]}</p>
                <p className={cn('text-lg leading-tight font-semibold num', d === vandaag() && 'text-bord')}>{fmt(d, 'd MMM')}</p>
                {los.length > 0 && <div className="mt-1.5 space-y-0.5">{los.map((i) => <ItemChip key={i.id} item={i} klaar={klaar?.has(i.id)} open={setOpen} />)}</div>}
              </div>
            )
          })}
        </div>
        {UREN.map((u) => (
          <div key={u} className={cn('grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-line last:border-0', u === 5 && 'border-t-4 border-t-surface-2')}>
            <div className="px-2 py-2 text-right num">
              <p className="text-[13px] font-semibold">{LESUREN[u][0]}</p>
              <p className="text-[11px] text-muted">{u}e</p>
            </div>
            {dagen.map((d, k) => {
              const ss = slotOp(k + 1, u)
              return (
                <div key={d} onClick={() => !ss.length && nieuw(d)}
                  className={cn('min-h-[64px] border-l border-line p-1.5', d === vandaag() && 'bg-bord-soft/40', beheert && 'cursor-pointer hover:bg-surface-2/60', k === 2 && u > 4 && 'bg-[repeating-linear-gradient(135deg,transparent_0_8px,var(--surface-2)_8px_9px)]')}>
                  {ss.map((s) => (
                    <div key={s.id} className="rounded-lg px-1.5 py-1 hover:bg-surface-2" onClick={(e) => { e.stopPropagation(); nieuw(d, s) }}>
                      {celInhoud(s, d)}
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        ))}
      </div>

      {/* Gsm: dag per dag */}
      <div className="md:hidden">
        <div className="mb-3 grid grid-cols-5 gap-1.5">
          {dagen.map((d, k) => {
            const n = (items.data ?? []).filter((i) => i.datum === d && i.type !== 'info').length
            return (
              <button key={d} onClick={() => setDagIdx(k)}
                className={cn('flex flex-col items-center rounded-2xl py-2', dagIdx === k ? 'bg-bord text-bord-ink' : d === vandaag() ? 'bg-bord-soft text-bord' : 'bg-surface border border-line')}>
                <span className="text-[11px] font-medium uppercase opacity-80">{DAGEN_KORT[(k + 1) % 7]}</span>
                <span className="text-lg leading-tight font-semibold num">{fmt(d, 'd')}</span>
                <span className={cn('mt-0.5 size-1.5 rounded-full', n ? (dagIdx === k ? 'bg-bord-ink' : 'bg-rood') : 'bg-transparent')} />
              </button>
            )
          })}
        </div>
        {(() => {
          const d = dagen[dagIdx]
          const wd = dagIdx + 1
          const los = losseItems(d, wd)
          const dagSlots = slots.filter((s) => s.weekdag === wd).sort((a, b) => a.lesuur - b.lesuur)
          return (
            <div className="space-y-2">
              {los.map((i) => (
                <button key={i.id} onClick={() => setOpen(i)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left">
                  <VakBlok vak={basis.vakVan(i.lesgroep_id)} />
                  <span className="min-w-0 flex-1 truncate font-medium">{i.titel}</span>
                  <TypeLabel type={i.type} />
                </button>
              ))}
              <div className="overflow-hidden rounded-2xl border border-line bg-surface">
                {!dagSlots.length && <p className="p-6 text-center text-muted">Geen lessen</p>}
                {dagSlots.map((s) => (
                  <div key={s.id} onClick={() => nieuw(d, s)} className="flex gap-3 border-b border-line p-3 last:border-0">
                    <div className="w-11 shrink-0 text-right num">
                      <p className="text-sm font-semibold">{LESUREN[s.lesuur][0]}</p>
                      <p className="text-[11px] text-muted">{s.lesuur}e</p>
                    </div>
                    <div className="min-w-0 flex-1">{celInhoud(s, d)}</div>
                  </div>
                ))}
              </div>
            </div>
          )
        })()}
      </div>

      <ItemDetail item={open} klaar={open ? klaar?.has(open.id) : false} sluit={() => setOpen(null)} bewerk={(i) => { setOpen(null); setForm({ item: i }) }} />
      <ItemFormulier open={!!form} item={form?.item} standaardDatum={form?.datum} standaardLesgroep={form?.lesgroep} standaardLesuur={form?.lesuur}
        sluit={() => { setForm(null); if (params.get('nieuw')) setParams({}) }} />
    </>
  )
}
