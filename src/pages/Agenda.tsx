import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { addDays, startOfWeek } from 'date-fns'
import { CalendarPlus, ChevronLeft, ChevronRight, Settings2 } from 'lucide-react'
import { lkNaam, useItems, useMij, useStatus, useWijzigingen } from '../lib/data'
import { lessenOpDag, namenVan, type Les } from '../lib/rooster'
import type { AgendaItem } from '../lib/types'
import { cn, dagLabel, DAGEN_KORT, datum, fmt, iso, LESUREN, naam, pauzeVoor, TYPE_META, UREN, vandaag } from '../lib/utils'
import { ItemDetail, ItemFormulier } from '../components/Items'
import { LesStatus, WijzigingVenster, wijzigingTekst } from '../components/Rooster'
import { IconKnop, Keuze, Knop, PaginaKop, TypeLabel, VakBlok } from '../components/ui'

function ItemChip({ item, klaar, open }: { item: AgendaItem; klaar?: boolean; open: (i: AgendaItem) => void }) {
  const m = TYPE_META[item.type]
  return (
    <button onClick={(e) => { e.stopPropagation(); open(item) }}
      className={cn('block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-semibold', klaar && 'line-through opacity-60')}
      style={{ background: m.zacht, color: m.kleur }} title={`${m.label}: ${item.titel}`}>
      <span className="font-bold">{m.label}:</span> {item.titel}{klaar && <span className="sr-only"> (afgewerkt)</span>}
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
  const [alleWijz, setAlleWijz] = useState(false)
  const [wijzig, setWijzig] = useState<{ datum: string; les?: Les; lesuur?: number } | null>(null)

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
  const wijz = useWijzigingen(maandag, zondag)
  const status = useStatus(doel?.id)
  const dagen = [0, 1, 2, 3, 4].map((k) => iso(addDays(datum(maandag), k)))
  const lessen = useMemo(() => {
    const m = new Map<string, Les[]>()
    for (let k = 0; k < 5; k++) {
      const d = iso(addDays(datum(maandag), k))
      m.set(d, lessenOpDag(d, groepen, basis, wijz.data ?? [], rol === 'leerkracht' ? basis.mijnLk(ik.id)?.id ?? '-' : undefined))
    }
    return m
  }, [maandag, groepen, basis, wijz.data, rol, ik.id])
  const uren = UREN()

  const lesOp = (d: string, u: number) => (lessen.get(d) ?? []).filter((l) => l.lesuur === u)
  const itemsBij = (d: string, l: Les) => (items.data ?? []).filter((i) => i.datum === d && i.lesgroep_id === l.lesgroep_id && i.lesuur === l.lesuur)
  const losseItems = (d: string) => (items.data ?? []).filter((i) => i.datum === d && !(lessen.get(d) ?? []).some((l) => l.lesgroep_id === i.lesgroep_id && l.lesuur === i.lesuur))

  const week = (n: number) => setMaandag(iso(addDays(datum(maandag), n * 7)))
  const naarVandaag = () => {
    setMaandag(iso(startOfWeek(new Date(), { weekStartsOn: 1 })))
    setDagIdx(Math.min(4, (new Date().getDay() + 6) % 7))
    setParams({})
  }
  const klikLes = (d: string, l?: Les, u?: number) => {
    if (rol === 'admin') return setWijzig({ datum: d, les: l, lesuur: u })
    if (rol === 'leerkracht') {
      if (l && !basis.geeftLes(l.lesgroep_id, ik.id) && !l.leerkrachten.some((k) => k.profiel_id === ik.id)) return
      setForm({ datum: d, lesgroep: l?.lesgroep_id, lesuur: l?.lesuur ?? u })
    }
  }
  const klaar = status.data
  const pNaam = (id: string) => lkNaam(basis.leerkracht.get(id))

  const lesInhoud = (l: Les, d: string) => {
    const lg = basis.lesgroep.get(l.lesgroep_id)
    const vak = basis.vak.get(lg?.vak_id ?? '')
    const uitleg = wijzigingTekst(l, pNaam)
    return (
      <>
        <div className="flex items-center gap-1.5">
          <span className="size-2 shrink-0 rounded-full" style={{ background: vak?.kleur }} />
          <span className={cn('truncate text-[13px] font-semibold', l.status === 'vervalt' && 'line-through opacity-60')}>{vak?.naam}</span>
        </div>
        <p className="truncate text-[11px] text-muted" title={uitleg}>
          {rol === 'leerkracht' ? basis.klas.get(lg?.klas_id ?? '')?.naam : namenVan(l)} · <span className={cn(l.wijziging?.lokaal && 'font-semibold text-oranje')}>{l.lokaal ?? '–'}</span>
        </p>
        {l.status !== 'normaal' && (
          <div className="mt-1 flex min-w-0 items-center gap-1"><LesStatus les={l} klein />{uitleg && <span className="truncate text-[10px] text-muted" title={uitleg}>{uitleg}</span>}</div>
        )}
        <div className="mt-1 space-y-0.5">{itemsBij(d, l).map((i) => <ItemChip key={i.id} item={i} klaar={klaar?.has(i.id)} open={setOpen} />)}</div>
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
              <>
                <Keuze value={klasId} onChange={(e) => setKlasId(e.target.value)} className="!h-10 !w-auto" aria-label="Klas">
                  {basis.klassen.map((k) => <option key={k.id} value={k.id}>{k.naam}</option>)}
                </Keuze>
                <Link to="/beheer#rooster" className="rounded-xl"><Knop variant="rand" tabIndex={-1}><Settings2 className="size-4" />Rooster</Knop></Link>
              </>
            )}
            <div className="flex items-center rounded-xl border border-line bg-surface">
              <IconKnop label="Vorige week" onClick={() => week(-1)}><ChevronLeft className="size-5" /></IconKnop>
              <button onClick={naarVandaag} className="h-10 px-2 text-sm font-medium">Vandaag</button>
              <IconKnop label="Volgende week" onClick={() => week(1)}><ChevronRight className="size-5" /></IconKnop>
            </div>
            {beheert && <Knop onClick={() => setForm({})}><CalendarPlus className="size-4" />Nieuw</Knop>}
          </>
        }
      />
      {rol === 'admin' && <p className="-mt-3 mb-4 text-sm text-muted">Kies een les om ze voor die dag te wijzigen, of een leeg uur voor een extra les.</p>}
      {(() => {
        const gewijzigd = dagen.flatMap((d) => (lessen.get(d) ?? []).filter((l) => l.status !== 'normaal').map((l) => ({ d, l })))
        if (!gewijzigd.length) return null
        return (
          <section aria-label="Roosterwijzigingen deze week" className="mb-4 rounded-2xl border border-oranje/40 bg-[color-mix(in_srgb,var(--krijt)_14%,var(--surface))] px-4 py-3">
            <h2 className="text-sm font-semibold">{gewijzigd.length === 1 ? '1 roosterwijziging' : `${gewijzigd.length} roosterwijzigingen`} deze week</h2>
            <ul className="mt-1 space-y-0.5 text-sm">
              {(alleWijz || gewijzigd.length <= 3 ? gewijzigd : gewijzigd.slice(0, 2)).map(({ d, l }) => (
                <li key={l.sleutel}>
                  <span className="first-letter:uppercase inline-block">{dagLabel(d, true)}</span>, {l.lesuur}e uur · {basis.vakVan(l.lesgroep_id)?.naam}{rol === 'admin' || rol === 'leerkracht' ? ` (${basis.klas.get(basis.lesgroep.get(l.lesgroep_id)?.klas_id ?? '')?.naam})` : ''}: <b className="font-semibold">{l.status === 'vervalt' ? 'valt weg' : l.status === 'extra' ? 'extra les' : 'gewijzigd'}</b>
                  {wijzigingTekst(l, pNaam) && <span className="text-muted"> – {wijzigingTekst(l, pNaam)}</span>}
                </li>
              ))}
            </ul>
            {gewijzigd.length > 3 && (
              <button type="button" onClick={() => setAlleWijz(!alleWijz)} className="mt-1 min-h-9 text-sm font-semibold text-bord" aria-expanded={alleWijz}>
                {alleWijz ? 'Minder tonen' : `Toon alle ${gewijzigd.length}`}
              </button>
            )}
          </section>
        )
      })()}

      {/* Laptop: weekrooster */}
      <div className="hidden overflow-hidden rounded-2xl border border-line bg-surface md:block">
        <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-line">
          <div />
          {dagen.map((d, k) => {
            const los = losseItems(d)
            return (
              <div key={d} className={cn('border-l border-line px-2.5 py-2', d === vandaag() && 'bg-bord-soft')}>
                <p className="text-xs font-medium text-muted uppercase">{DAGEN_KORT[(k + 1) % 7]}</p>
                <p className={cn('text-lg leading-tight font-semibold num', d === vandaag() && 'text-bord')}>{fmt(d, 'd MMM')}</p>
                {los.length > 0 && <div className="mt-1.5 space-y-0.5">{los.map((i) => <ItemChip key={i.id} item={i} klaar={klaar?.has(i.id)} open={setOpen} />)}</div>}
              </div>
            )
          })}
        </div>
        {uren.map((u) => (
          <div key={u} className={cn('grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-line last:border-0', pauzeVoor(u) && 'border-t-4 border-t-surface-2')}>
            <div className="px-2 py-2 text-right num">
              <p className="text-[13px] font-semibold">{LESUREN[u][0]}</p>
              <p className="text-[11px] text-muted">{u}e</p>
            </div>
            {dagen.map((d) => {
              const ll = lesOp(d, u)
              return (
                <div key={d} onClick={() => !ll.length && beheert && klikLes(d, undefined, u)}
                  className={cn('min-h-[64px] border-l border-line p-1.5', d === vandaag() && 'bg-bord-soft/40', beheert && !ll.length && 'cursor-pointer hover:bg-surface-2/60')}>
                  {ll.map((l) => (
                    <div key={l.sleutel} onClick={(e) => { e.stopPropagation(); klikLes(d, l) }}
                      className={cn('rounded-lg px-1.5 py-1', beheert && 'cursor-pointer hover:bg-surface-2', l.status === 'vervalt' && 'bg-rood-soft/50', l.status === 'extra' && 'bg-bord-soft/70')}>
                      {lesInhoud(l, d)}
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
        <div className="mb-3 grid grid-cols-5 gap-1.5" role="group" aria-label="Kies een dag">
          {dagen.map((d, k) => {
            const n = (items.data ?? []).filter((i) => i.datum === d && i.type !== 'info').length + (lessen.get(d) ?? []).filter((l) => l.status !== 'normaal').length
            return (
              <button key={d} type="button" onClick={() => setDagIdx(k)} aria-pressed={dagIdx === k}
                aria-label={`${fmt(d, 'EEEE d MMMM')}${d === vandaag() ? ', vandaag' : ''}${n ? `, ${n} item${n > 1 ? 's' : ''}` : ''}`}
                className={cn('flex flex-col items-center rounded-2xl py-2', dagIdx === k ? 'bg-bord text-bord-ink' : d === vandaag() ? 'bg-bord-soft text-bord ring-1 ring-bord' : 'bg-surface border border-line')}>
                <span className="text-[11px] font-medium uppercase opacity-80">{DAGEN_KORT[(k + 1) % 7]}</span>
                <span className="text-lg leading-tight font-semibold num">{fmt(d, 'd')}</span>
                <span className={cn('mt-0.5 size-1.5 rounded-full', n ? (dagIdx === k ? 'bg-bord-ink' : 'bg-rood') : 'bg-transparent')} />
              </button>
            )
          })}
        </div>
        {(() => {
          const d = dagen[dagIdx]
          const los = losseItems(d)
          const dagLessen = lessen.get(d) ?? []
          return (
            <div className="space-y-2">
              <h2 className="px-1 text-base font-semibold first-letter:uppercase" aria-live="polite">{fmt(d, 'EEEE d MMMM')}{d === vandaag() ? ' · vandaag' : ''}</h2>
              {los.map((i) => (
                <button key={i.id} onClick={() => setOpen(i)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left">
                  <VakBlok vak={basis.vakVan(i.lesgroep_id)} />
                  <span className="min-w-0 flex-1 truncate font-medium">{i.titel}</span>
                  <TypeLabel type={i.type} />
                </button>
              ))}
              <div className="overflow-hidden rounded-2xl border border-line bg-surface">
                {!dagLessen.length && <p className="p-6 text-center text-muted">Geen lessen gepland op deze dag.</p>}
                {dagLessen.map((l) => (
                  <div key={l.sleutel} onClick={() => klikLes(d, l)} className={cn('flex gap-3 border-b border-line p-3 last:border-0', l.status === 'vervalt' && 'bg-rood-soft/40', l.status === 'extra' && 'bg-bord-soft/60')}>
                    <div className="w-11 shrink-0 text-right num">
                      <p className="text-sm font-semibold">{LESUREN[l.lesuur]?.[0]}</p>
                      <p className="text-[11px] text-muted">{l.lesuur}e</p>
                    </div>
                    <div className="min-w-0 flex-1">{lesInhoud(l, d)}</div>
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
      {rol === 'admin' && (
        <WijzigingVenster open={!!wijzig} sluit={() => setWijzig(null)} datum={wijzig?.datum ?? vandaag()} klasId={klasId} les={wijzig?.les} lesuur={wijzig?.lesuur}
          nieuwItem={(lg) => { const w = wijzig; setWijzig(null); setForm({ datum: w?.datum, lesgroep: lg, lesuur: w?.les?.lesuur }) }} />
      )}
    </>
  )
}
