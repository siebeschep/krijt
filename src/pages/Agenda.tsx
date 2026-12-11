import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { addDays, startOfWeek } from 'date-fns'
import { Coffee, CalendarRange, CalendarHeart, Backpack, CalendarPlus, ChevronLeft, ChevronRight, ClipboardList, Info, PenLine, Settings2 } from 'lucide-react'
import { lkNaam, onderwerpSleutel, useItems, useLesonderwerpen, useMij, useStatus, useWijzigingen } from '../lib/data'
import { markeerGezien } from '../lib/gezien'
import { pauzeTekst, uurTekst, useExamenDagen } from '../lib/examens'
import { lessenOpDag, namenVan, type Les } from '../lib/rooster'
import type { Activiteit, AgendaItem } from '../lib/types'
import { cn, dagLabel, DAGEN_KORT, datum, fmt, iso, ISO_WEEKDAG, LESUREN, naam, nuInDag, pauzeNa, pauzesTussen, TYPE_META, UREN, vandaag } from '../lib/utils'
import { ItemDetail, ItemFormulier } from '../components/Items'
import { ActiviteitPil, ActiviteitVenster, useActiviteitenOp } from '../components/Activiteiten'
import { AfspraakPil, AfspraakVenster, Uitnodigingen, type AfspraakOpen } from '../components/Afspraken'
import { tijdTekst as afspraakTijd, useAfsprakenOp, useUitnodigingen, type AfspraakOp } from '../lib/afspraken'
import { tijdTekst as activiteitTijd } from '../lib/activiteiten'
import { KlasOpties, LesStatus, PauzeBalk, wijzigingTekst } from '../components/Rooster'
import { LesuurVenster } from '../components/LesuurVenster'
import { OnderwerpVenster } from '../components/Lesonderwerp'
import { IconKnop, Keuze, Knop, PaginaKop, TypeLabel, VakBlok } from '../components/ui'
import { LesDetail } from '../components/LesDetail'

const ITEM_ICOON = { taak: ClipboardList, toets: PenLine, meebrengen: Backpack, info: Info }

/** Taak, toets of meebrengen op een tegel: in een volle kleur zodat het meteen opvalt. */
function ItemChip({ item, klaar, open }: { item: AgendaItem; klaar?: boolean; open: (i: AgendaItem) => void }) {
  const m = TYPE_META[item.type]
  const Icoon = ITEM_ICOON[item.type]
  const vol = item.type !== 'info' && !klaar
  return (
    <button onClick={(e) => { e.stopPropagation(); open(item) }}
      className={cn('flex w-full items-center gap-1 rounded-md px-1.5 py-[3px] text-left text-[11px] font-semibold leading-tight max-md:min-h-7 max-md:text-xs', vol && 'shadow-sm', klaar && 'line-through opacity-60')}
      style={vol ? { background: m.kleur, color: 'var(--surface)' } : { background: m.zacht, color: m.kleur }} title={`${m.label}: ${item.titel}`}>
      <Icoon className="size-3 shrink-0" aria-hidden />
      <span className="min-w-0 truncate"><span className="font-bold">{m.label}:</span> {item.titel}</span>{klaar && <span className="sr-only"> (afgewerkt)</span>}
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
  const activiteitenOp = useActiviteitenOp(rol === 'admin' ? klasId : undefined)
  const examenOp = useExamenDagen(basis, { rol, lesgroepIds: rol === 'leerkracht' ? basis.lesgroepen.filter((l) => basis.geeftLes(l.id, ik.id)).map((l) => l.id) : lesgroepIds, mijnLk: basis.mijnLk(ik.id)?.id, klasId: rol === 'admin' ? klasId : undefined })
  // Examens en toezichten in het rooster zelf: in elk lesuur dat ze (deels) overlappen
  const minuten = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
  const overlaptUur = (x: { begin_tijd: string; eind_tijd: string }, u: number) => !!LESUREN[u] && minuten(x.begin_tijd) < minuten(LESUREN[u][1]) && minuten(x.eind_tijd) > minuten(LESUREN[u][0])
  const eersteUur = (x: { begin_tijd: string; eind_tijd: string }) => uren.find((u) => overlaptUur(x, u))
  const laatsteUur = (x: { begin_tijd: string; eind_tijd: string }) => [...uren].reverse().find((u) => overlaptUur(x, u))
  const examensOp = (d: string) => {
    const { examens, toezichten } = examenOp(d)
    return [...examens.map((e) => ({ id: e.id, x: e, titel: `Examen ${basis.vakVan(e.lesgroep_id)?.naam ?? ''}`, klas: rol === 'leerkracht' ? basis.klas.get(basis.lesgroep.get(e.lesgroep_id)?.klas_id ?? '')?.naam : undefined, kleur: basis.vakVan(e.lesgroep_id)?.kleur ?? 'var(--ink)' })),
      ...toezichten.map((t) => ({ id: t.id, x: t, titel: 'Toezicht', klas: undefined as string | undefined, kleur: 'var(--ink)' }))]
  }
  /** Lesuur valt (deels) onder een examen of toezicht → geen extra les inplannen door erop te klikken */
  const examenInUur = (d: string, u: number) => examensOp(d).some((e) => overlaptUur(e.x, u))
  /** Eén tegel per examen, van het eerste tot het laatste lesuur dat het raakt (over de pauze heen) */
  const examenTegel = (d: string, u: number, lijst = false) =>
    examensOp(d).filter((e) => eersteUur(e.x) === u).map(({ id, x, titel, klas, kleur }) => {
      const tot = laatsteUur(x) ?? u
      // Wat tegelijk valt (examens, toezichten, activiteiten, afspraken) staat naast elkaar in plaats van over elkaar
      const kolom = indeling(d).get('ex:' + id) ?? { i: 0, n: 1 }
      const inhoud = (
        <>
          <p className="truncate text-[13px] leading-tight font-semibold" style={{ color: kleur }}>{titel}{klas ? <span className="font-normal text-muted"> · {klas}</span> : null}</p>
          <p className="truncate text-xs text-muted num">{uurTekst({ ...x, pauzes: null })}{x.lokaal ? ` · ${x.lokaal}` : ''}</p>
          {'pauzes' in x && x.pauzes?.map((p) => <p key={p.van} className="truncate text-xs text-muted num">Pauze {pauzeTekst(p)}</p>)}
        </>
      )
      const props = {
        to: '/examens', style: { borderColor: kleur, background: `color-mix(in srgb, ${kleur} 16%, var(--surface))` },
        'aria-label': `${titel}${klas ? ` ${klas}` : ''}, ${uurTekst(x)}${x.lokaal ? `, lokaal ${x.lokaal}` : ''}`,
      }
      if (lijst) return <Link key={id} {...props} className="mb-1 block rounded-xl border-2 px-2 py-1.5 last:mb-0 hover:shadow-sm">{inhoud}</Link>
      const pauzes = 'pauzes' in x ? (x.pauzes ?? []).map((p) => ({ van: minuten(p.van), tot: minuten(p.van) + p.minuten, label: `Pauze ${pauzeTekst(p)}` })) : []
      return <SpanTegel key={id} dag={d} van={`${d}|${u}`} tot={`${d}|${tot}`} pauzes={pauzes} kleur={kleur} kolom={kolom} {...props}>{inhoud}</SpanTegel>
    })
  // Alles met een begin- en einduur (afspraak, activiteit) staat als tegel in het rooster; de rest bovenaan de dag.
  // Valt het (deels) voor het eerste of na het laatste lesuur, dan krijgt het rooster daar een extra rij.
  const metUur = (b?: string | null, e?: string | null) => !!b && !!e && minuten(e) > minuten(b)
  const inRooster = (x: AfspraakOp) => metUur(x.a.begin_tijd, x.a.eind_tijd)
  type Anker = number | 'voor' | 'na'
  /** Cel waarin de tegel vastgemaakt wordt: het laatste lesuur dat vóór (of bij) het begin start, of de rij ervoor/erna */
  const ankerCel = (begin: string): Anker => {
    const b = minuten(begin)
    if (b < dagBegin) return 'voor'
    if (b >= dagEinde) return 'na'
    return [...uren].reverse().find((u) => minuten(LESUREN[u][0]) <= b) ?? uren[0]
  }
  const ankerUur = (begin: string) => { const a = ankerCel(begin); return typeof a === 'number' ? a : a === 'voor' ? uren[0] : uren[uren.length - 1] }
  /**
   * Wat op hetzelfde moment valt, staat naast elkaar: lessen links, dan examens, activiteiten en afspraken.
   * Per dag één indeling in kolommen (met de cursor erop wordt een smalle tegel groter).
   */
  const indelingen = new Map<string, Map<string, { i: number; n: number }>>()
  const indeling = (d: string) => {
    if (indelingen.has(d)) return indelingen.get(d)!
    const tegels: Blok[] = [
      ...examensOp(d).filter((e) => eersteUur(e.x) !== undefined).map((e) => ({ id: 'ex:' + e.id, b: minuten(e.x.begin_tijd), e: minuten(e.x.eind_tijd) })),
      ...activiteitTegelsOp(d).map((a) => ({ id: 'act:' + a.id, b: minuten(a.begin_tijd!), e: minuten(a.eind_tijd!) })),
      ...afsprakenOp(d).filter(inRooster).map((x) => ({ id: 'afs:' + x.a.id, b: minuten(x.a.begin_tijd!), e: minuten(x.a.eind_tijd!) })),
    ]
    const lesBlokken: Blok[] = uren.filter((u) => lesOp(d, u).length > 0).map((u) => ({ id: 'les:' + u, b: minuten(LESUREN[u][0]), e: minuten(LESUREN[u][1]), les: true }))
      .filter((l) => tegels.some((t) => t.b < l.e && t.e > l.b))
    const uit = verdeel([...lesBlokken, ...tegels])
    indelingen.set(d, uit)
    return uit
  }
  /** Lesuren met een les waarnaast een tegel staat: de les blijft in de eerste kolom */
  const lesKolommen = (d: string, u: number) => indeling(d).get('les:' + u)?.n ?? 1
  const afspraakTegels = (d: string, u: Anker) => afsprakenOp(d).filter((x) => inRooster(x) && ankerCel(x.a.begin_tijd!) === u).map((x) => {
    return (
      <TijdTegel key={x.a.id} d={d} begin={x.a.begin_tijd!} einde={x.a.eind_tijd!} kolom={indeling(d).get('afs:' + x.a.id)} onClick={() => setAfspraak({ a: x.a, datum: x.datum })}
        label={`Afspraak: ${x.a.titel}, ${afspraakTijd(x.a)}${x.a.plaats ? `, ${x.a.plaats}` : ''}`} icoon={<CalendarHeart className="size-3.5 shrink-0 text-bord" aria-hidden />}
        titel={x.a.titel} sub={`${afspraakTijd(x.a)}${x.a.plaats ? ` · ${x.a.plaats}` : ''}`} className="z-[6] border-bord bg-[color-mix(in_srgb,var(--bord)_14%,var(--surface))] shadow-sm" />
    )
  })
  // Activiteiten met een uur: één tegel over die uren. Voor leerlingen en ouders verdwijnen de lessen die erdoor wegvallen eronder.
  // Een leerkracht die meegaat, ziet zijn lessen eronder verdwijnen; anders staan zijn lessen en de activiteit naast elkaar.
  const mijnLkId = basis.mijnLk(ik.id)?.id
  const gaatMee = (a: { leerkrachten: string[] }) => !!mijnLkId && a.leerkrachten.includes(mijnLkId)
  const activiteitTegelsOp = (d: string) => activiteitenOp(d).filter((a) => metUur(a.begin_tijd, a.eind_tijd))
  const activiteitTegels = (d: string, u: Anker) => activiteitTegelsOp(d).filter((a) => ankerCel(a.begin_tijd!) === u).map((a) => (
    <TijdTegel key={a.id} d={d} begin={a.begin_tijd!} einde={a.eind_tijd!} kolom={indeling(d).get('act:' + a.id)} onClick={() => setActiviteit(a)}
      label={`Activiteit: ${a.naam}, ${activiteitTijd(a)}${a.plaats ? `, ${a.plaats}` : ''}`} icoon={<CalendarRange className="size-3.5 shrink-0" aria-hidden />}
      titel={a.naam} sub={`${activiteitTijd(a)}${a.plaats ? ` · ${a.plaats}` : ''}`} className="z-[4] rounded-xl border-2 border-[color-mix(in_srgb,var(--krijt)_70%,var(--ink))] bg-[color-mix(in_srgb,var(--krijt)_30%,var(--surface))]" />
  ))
  /** Gsm: activiteiten (als tegel) en afspraken met een uur die starten in [van, tot), als rijen tussen de lessen */
  const rijenTussen = (d: string, van: number, tot: number) => [
    ...uren.filter((u) => examenTegel(d, u, true).length).map((u) => {
      const ex = examensOp(d).filter((e) => eersteUur(e.x) === u)
      const b = Math.min(...ex.map((e) => minuten(e.x.begin_tijd)))
      const tot2 = Math.max(...ex.map((e) => laatsteUur(e.x) ?? u))
      return {
        b, el: (
          <div key={`ex${u}`} className="flex items-stretch gap-3 border-b border-line p-2 last:border-0">
            <div className="w-11 shrink-0 self-center text-right num"><p className="text-sm font-semibold">{ex[0].x.begin_tijd.slice(0, 5)}</p><p className="text-[11px] text-muted">{tot2 > u ? `${u}e–${tot2}e` : `${u}e`}</p></div>
            <div className="min-w-0 flex-1">{examenTegel(d, u, true)}</div>
          </div>
        ),
      }
    }),
    ...activiteitTegelsOp(d).map((a) => ({ b: minuten(a.begin_tijd!), el: <TijdRij key={a.id} begin={a.begin_tijd!} einde={a.eind_tijd!}><ActiviteitPil a={a} open={setActiviteit} className="min-h-12 flex-1 rounded-xl px-2.5 py-2 text-sm" /></TijdRij> })),
    ...afsprakenOp(d).filter((x) => x.a.begin_tijd).map((x) => ({ b: minuten(x.a.begin_tijd!), el: <TijdRij key={x.a.id} begin={x.a.begin_tijd!} einde={x.a.eind_tijd!}><AfspraakPil x={x} open={setAfspraak} zonderUur className="min-h-12 flex-1 rounded-xl border border-l-4 border-bord px-2.5 py-2 text-sm" /></TijdRij> })),
  ].filter((r) => r.b >= van && r.b < tot).sort((x, y) => x.b - y.b).map((r) => r.el)
  const ExamenPillen = ({ d, groot, enkelBuiten }: { d: string; groot?: boolean; enkelBuiten?: boolean }) => {
    const alles = examenOp(d)
    // Op de computer staan ze in het rooster; hier enkel wat buiten de lesuren valt
    const examens = enkelBuiten ? alles.examens.filter((e) => !eersteUur(e)) : alles.examens
    const toezichten = enkelBuiten ? alles.toezichten.filter((t) => !eersteUur(t)) : alles.toezichten
    if (!examens.length && !toezichten.length) return null
    return (
      <Link to="/examens" className={cn('mt-1 block space-y-1 rounded-md bg-ink/90 px-1.5 py-1 text-xs text-surface hover:bg-ink', groot && 'rounded-xl px-3 py-2 text-sm')}>
        {examens.map((e) => (
          <span key={e.id} className="block">
            <b className="block truncate font-semibold">Examen {basis.vakVan(e.lesgroep_id)?.naam}{rol === 'leerkracht' ? ` · ${basis.klas.get(basis.lesgroep.get(e.lesgroep_id)?.klas_id ?? '')?.naam ?? ''}` : ''}</b>
            <span className="block truncate opacity-80 num">{uurTekst(e)}{e.lokaal ? ` · ${e.lokaal}` : ''}</span>
          </span>
        ))}
        {toezichten.map((t) => (
          <span key={t.id} className="block">
            <b className="block font-semibold">Toezicht</b>
            <span className="block truncate opacity-80 num">{uurTekst(t)}{t.lokaal ? ` · ${t.lokaal}` : ''}</span>
          </span>
        ))}
      </Link>
    )
  }
  const [activiteit, setActiviteit] = useState<Activiteit | null>(null)
  const [afspraak, setAfspraak] = useState<AfspraakOpen>(null)
  // Eigen afspraken (en voor een ouder ook die van het kind), plus uitnodigingen waarop ja gezegd werd
  const afsprakenOp = useAfsprakenOp([ik.id, ...(doel && doel.id !== ik.id ? [doel.id] : [])])
  const uitnodigingen = useUitnodigingen(ik.id)
  const [open, setOpen] = useState<AgendaItem | null>(null)
  const [form, setForm] = useState<{ item?: AgendaItem | null; datum?: string; lesgroep?: string; lesuur?: number } | null>(params.get('nieuw') ? {} : null)
  const [alleWijz, setAlleWijz] = useState(false)
  const [detail, setDetail] = useState<{ datum: string; les: Les } | null>(null)
  const [wijzig, setWijzig] = useState<{ datum: string; les?: Les; lesuur?: number } | null>(null)
  const [snel, setSnel] = useState<{ datum: string; les: Les } | null>(null)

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
  // Wie de agenda bekijkt, heeft de roosterwijzigingen van deze week gezien (het getal bij Vandaag verdwijnt)
  useEffect(() => { if (wijz.data) markeerGezien(ik.id, [...lessen.values()].flat()) }, [lessen, wijz.data, ik.id])
  const uren = UREN()
  const dagBegin = minuten(LESUREN[uren[0]][0]), dagEinde = minuten(LESUREN[uren[uren.length - 1]][1])
  // Live: waar zitten we nu in de dag (elke 30 seconden bijgewerkt)
  const [, tik] = useState(0)
  useEffect(() => { const t = setInterval(() => tik((x) => x + 1), 30_000); return () => clearInterval(t) }, [])
  const nu = nuInDag()
  const NuLijn = ({ deel, tijd }: { deel: number; tijd: string }) => (
    <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: `${Math.min(98, Math.max(2, deel * 100))}%` }} aria-hidden>
      <span className="-ml-1 size-2.5 shrink-0 rounded-full bg-rood ring-2 ring-surface" />
      <span className="h-0.5 flex-1 bg-rood" />
      <span className="mr-1 rounded bg-rood px-1 text-[10px] leading-4 font-semibold text-white num">{tijd}</span>
    </div>
  )

  /**
   * Lessen die je ziet: een weggevallen les verdwijnt als er een activiteitstegel over ligt,
   * of als er op hetzelfde uur een andere les in de plaats komt (die krijgt dan "Vervangles voor …").
   */
  const zichtbaar = (d: string, lijst: Les[]) => {
    const tegels = new Set(activiteitTegelsOp(d).filter((a) => rol !== 'leerkracht' || gaatMee(a)).map((a) => a.id))
    return lijst.filter((l) => !(l.status === 'vervalt' && ((l.wijziging?.activiteit_id && tegels.has(l.wijziging.activiteit_id)) || lijst.some((x) => x.lesuur === l.lesuur && x.status !== 'vervalt'))))
  }
  const vervangtVoor = (d: string, l: Les) => (l.status === 'vervalt' ? [] : (lessen.get(d) ?? []).filter((x) => x.lesuur === l.lesuur && x.status === 'vervalt' && x.sleutel !== l.sleutel))
  const lesOp = (d: string, u: number) => zichtbaar(d, lessen.get(d) ?? []).filter((l) => l.lesuur === u)
  const itemsBij = (d: string, l: Les) => (items.data ?? []).filter((i) => i.datum === d && i.lesgroep_id === l.lesgroep_id && i.lesuur === l.lesuur)
  const losseItems = (d: string) => (items.data ?? []).filter((i) => i.datum === d && !(lessen.get(d) ?? []).some((l) => l.lesgroep_id === i.lesgroep_id && l.lesuur === i.lesuur))
  /** Begint of eindigt er deze week iets buiten de lesuren? Dan krijgt het rooster een rij ervoor of erna. */
  const tijdTegelsOp = (d: string) => [
    ...activiteitTegelsOp(d).map((a) => [minuten(a.begin_tijd!), minuten(a.eind_tijd!)]),
    ...afsprakenOp(d).filter(inRooster).map((x) => [minuten(x.a.begin_tijd!), minuten(x.a.eind_tijd!)]),
  ]
  const voorVan = Math.min(dagBegin, ...dagen.flatMap((d) => tijdTegelsOp(d).map((t) => t[0])))
  const naTot = Math.max(dagEinde, ...dagen.flatMap((d) => tijdTegelsOp(d).map((t) => t[1])))
  const ExtraRij = ({ soort, van, tot }: { soort: 'voor' | 'na'; van: number; tot: number }) => (
    <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-line bg-surface-2/40 last:border-0" style={{ minHeight: Math.min(220, Math.max(56, Math.round((tot - van) * 0.7))) }}>
      <div className="px-2 py-2 text-right num">
        <p className="text-[13px] font-semibold">{klok(soort === 'voor' ? van : van)}</p>
        <p className="text-[11px] text-muted">{soort === 'voor' ? 'voor de les' : 'na de les'}</p>
      </div>
      {dagen.map((d) => (
        <div key={d} data-cel={`${d}|${soort}`} data-tijd={`${klok(van)}-${klok(tot)}`} className={cn('relative border-l border-line p-1.5', d === vandaag() && 'bg-bord-soft/40')}>
          {activiteitTegels(d, soort)}
          {afspraakTegels(d, soort)}
        </div>
      ))}
    </div>
  )

  const week = (n: number) => setMaandag(iso(addDays(datum(maandag), n * 7)))
  const naarVandaag = () => {
    setMaandag(iso(startOfWeek(new Date(), { weekStartsOn: 1 })))
    setDagIdx(Math.min(4, (new Date().getDay() + 6) % 7))
    setParams({})
  }
  const klikLes = (d: string, l?: Les, u?: number) => {
    if (l && zonderOnderwerp(d, l)) return setSnel({ datum: d, les: l })
    if (l) return setDetail({ datum: d, les: l })
    if (rol === 'admin') return setWijzig({ datum: d, lesuur: u })
    if (rol === 'leerkracht') setForm({ datum: d, lesuur: u })
  }
  const klaar = status.data
  const pNaam = (id: string) => lkNaam(basis.leerkracht.get(id))

  /** Klikbaar vlak dat zelf knoppen (taak-chips) mag bevatten. */
  const knop = (fn: () => void) => ({
    role: 'button', tabIndex: 0,
    onClick: (e: React.MouseEvent) => { e.stopPropagation(); fn() },
    onKeyDown: (e: React.KeyboardEvent) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn() } },
  })
  // Lesonderwerpen: iedereen ziet ze; in het rooster van de leerkracht is een les zonder onderwerp gestippeld
  const onderwerpen = useLesonderwerpen(maandag, zondag)
  const onderwerpVan = (d: string, l: Les) => onderwerpen.data?.get(onderwerpSleutel(l.lesgroep_id, d, l.lesuur))
  const zonderOnderwerp = (d: string, l: Les) => rol === 'leerkracht' && onderwerpen.isSuccess && l.status !== 'vervalt' && !onderwerpVan(d, l)
  const tegelStijl = (l: Les, d: string) => {
    const kleur = l.status === 'vervalt' ? (l.wijziging?.koppel ? '#7c3aed' : 'var(--rood)') : basis.vakVan(l.lesgroep_id)?.kleur ?? 'var(--bord)'
    if (zonderOnderwerp(d, l)) return { background: `color-mix(in srgb, ${kleur} 4%, var(--surface))`, borderColor: `color-mix(in srgb, ${kleur} 55%, transparent)` }
    return { background: `color-mix(in srgb, ${kleur} 11%, var(--surface))`, borderLeftColor: kleur }
  }
  const rand = (d: string, l: Les) => (zonderOnderwerp(d, l) ? 'border-[1.5px] border-dashed' : 'border-l-[3px]')
  const lesInhoud = (l: Les, d: string) => {
    const lg = basis.lesgroep.get(l.lesgroep_id)
    const vak = basis.vak.get(lg?.vak_id ?? '')
    const uitleg = wijzigingTekst(l, pNaam)
    const vervangt = vervangtVoor(d, l)
    return (
      <>
        <span className={cn('block truncate text-[13px] font-semibold', l.status === 'vervalt' && 'line-through opacity-60')} style={{ color: `color-mix(in srgb, ${vak?.kleur ?? 'var(--ink)'} 78%, var(--ink))` }}>{vak?.naam}</span>
        {onderwerpVan(d, l) ? <span className="block truncate text-[12px] font-medium text-ink/85" title={onderwerpVan(d, l)}>{onderwerpVan(d, l)}</span>
          : zonderOnderwerp(d, l) && <span className="block truncate text-[11px] italic text-muted">Lesonderwerp invullen</span>}
        <p className="truncate text-[11px] text-muted" title={uitleg}>
          {rol === 'leerkracht' ? basis.klas.get(lg?.klas_id ?? '')?.naam : namenVan(l)} · <span className={cn(l.wijziging?.lokaal && 'font-semibold text-oranje')}>{l.lokaal ?? '–'}</span>
        </p>
        {vervangt.length > 0 ? (
          <div className="mt-1 flex min-w-0 items-center gap-1">
            <span className="shrink-0 rounded bg-bord-soft px-1.5 py-0.5 text-[10px] font-semibold text-bord">Vervangles</span>
            <span className="truncate text-[10px] text-muted">voor {vervangt.map((x) => {
              const g = basis.lesgroep.get(x.lesgroep_id)
              return `${basis.vak.get(g?.vak_id ?? '')?.naam ?? ''}${rol === 'leerkracht' ? ` ${basis.klas.get(g?.klas_id ?? '')?.naam ?? ''}` : ''}`.trim()
            }).join(', ')}</span>
          </div>
        ) : l.status !== 'normaal' && (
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
                  <KlasOpties klassen={basis.klassen} />
                </Keuze>
                <Link to="/beheer#rooster" className="rounded-xl"><Knop variant="rand" tabIndex={-1}><Settings2 className="size-4" />Rooster</Knop></Link>
              </>
            )}
            <div className="flex items-center rounded-xl border border-line bg-surface">
              <IconKnop label="Vorige week" onClick={() => week(-1)}><ChevronLeft className="size-5" /></IconKnop>
              <button onClick={naarVandaag} className="h-10 px-2 text-sm font-medium">Vandaag</button>
              <IconKnop label="Volgende week" onClick={() => week(1)}><ChevronRight className="size-5" /></IconKnop>
            </div>
            <Knop variant={beheert ? 'rand' : 'primair'} onClick={() => setAfspraak({ datum: dagen.includes(vandaag()) ? vandaag() : dagen[dagIdx] })}><CalendarHeart className="size-4" />Afspraak</Knop>
            {beheert && <Knop onClick={() => setForm({})}><CalendarPlus className="size-4" />Nieuw</Knop>}
          </>
        }
      />
      {rol === 'admin' && <p className="-mt-3 mb-4 text-sm text-muted">Kies een les voor alle info of om ze voor die dag te wijzigen. Kies een leeg uur voor een extra les.</p>}
      <Uitnodigingen lijst={uitnodigingen} open={setAfspraak} kanAntwoorden />
      {rol === 'leerkracht' && dagen.some((d) => (lessen.get(d) ?? []).some((l) => zonderOnderwerp(d, l))) && (
        <p className="-mt-3 mb-4 flex items-center gap-2 text-sm text-muted"><span className="inline-block h-4 w-6 shrink-0 rounded-md border-[1.5px] border-dashed border-muted" aria-hidden />Gestippelde lessen hebben nog geen lesonderwerp. Tik erop om het in te vullen.</p>
      )}
      {(() => {
        // Een verplaatsing (weg + elders) telt als één wijziging
        const alleW = dagen.flatMap((d) => (lessen.get(d) ?? []).filter((l) => l.status !== 'normaal').map((l) => ({ d, l })))
        const gewijzigd = alleW.filter(({ l }) => !l.wijziging?.koppel || l.status === 'vervalt' || !alleW.some((x) => x.l !== l && x.l.wijziging?.koppel === l.wijziging?.koppel))
          // Een weggevallen les met een vervangles op hetzelfde uur: enkel de vervangles tonen
          .filter(({ d, l }) => !(l.status === 'vervalt' && (lessen.get(d) ?? []).some((x) => x.lesuur === l.lesuur && x.status !== 'vervalt')))
        if (!gewijzigd.length) return null
        return (
          <section aria-label="Roosterwijzigingen deze week" className="mb-4 rounded-2xl border border-oranje/40 bg-[color-mix(in_srgb,var(--krijt)_14%,var(--surface))] px-4 py-3">
            <h2 className="text-sm font-semibold">{gewijzigd.length === 1 ? '1 roosterwijziging' : `${gewijzigd.length} roosterwijzigingen`} deze week</h2>
            <ul className="mt-1 space-y-0.5 text-sm">
              {(alleWijz || gewijzigd.length <= 3 ? gewijzigd : gewijzigd.slice(0, 2)).map(({ d, l }) => (
                <li key={l.sleutel}>
                  <span className="first-letter:uppercase inline-block">{dagLabel(d, true)}</span>, {l.lesuur}e uur · {basis.vakVan(l.lesgroep_id)?.naam}{rol === 'admin' || rol === 'leerkracht' ? ` (${basis.klas.get(basis.lesgroep.get(l.lesgroep_id)?.klas_id ?? '')?.naam})` : ''}: <b className="font-semibold">{vervangtVoor(d, l).length ? `vervangles voor ${vervangtVoor(d, l).map((x) => basis.vakVan(x.lesgroep_id)?.naam).join(', ')}` : l.wijziging?.koppel ? 'verplaatst' : l.status === 'vervalt' ? 'valt weg' : l.status === 'extra' ? 'extra les' : 'gewijzigd'}</b>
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
      <div data-rooster className="hidden overflow-hidden rounded-2xl border border-line bg-surface md:block">
        <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-line">
          <div />
          {dagen.map((d, k) => {
            const los = losseItems(d)
            return (
              <div key={d} className={cn('border-l border-line px-2.5 py-2', d === vandaag() && 'bg-bord-soft')}>
                <p className="text-xs font-medium text-muted uppercase">{DAGEN_KORT[(k + 1) % 7]}</p>
                <p className={cn('text-lg leading-tight font-semibold num', d === vandaag() && 'text-bord')}>{fmt(d, 'd MMM')}</p>
                {basis.vakantieLabel(d) && <p className="mt-1 truncate rounded-md bg-surface-2 px-1.5 py-0.5 text-xs font-medium text-muted" title={basis.vakantieLabel(d)}>{basis.vakantieLabel(d)}</p>}
                {activiteitenOp(d).filter((a) => !activiteitTegelsOp(d).includes(a)).map((a) => <ActiviteitPil key={a.id} a={a} open={setActiviteit} className="mt-1" />)}
                {afsprakenOp(d).filter((x) => !inRooster(x)).map((x) => <AfspraakPil key={x.a.id} x={x} open={setAfspraak} className="mt-1" />)}
                <ExamenPillen d={d} enkelBuiten />
                {los.length > 0 && <div className="mt-1.5 space-y-0.5">{los.map((i) => <ItemChip key={i.id} item={i} klaar={klaar?.has(i.id)} open={setOpen} />)}</div>}
              </div>
            )
          })}
        </div>
        {voorVan < dagBegin && ExtraRij({ soort: 'voor', van: voorVan, tot: dagBegin })}
        {uren.map((u) => (
          <Fragment key={u}>
          <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-line last:border-0">
            <div className={cn('px-2 py-2 text-right num', nu && 'lesuur' in nu && nu.lesuur === u && dagen.includes(vandaag()) && 'text-rood')}>
              <p className="text-[13px] font-semibold">{LESUREN[u][0]}</p>
              <p className={cn('text-[11px]', nu && 'lesuur' in nu && nu.lesuur === u && dagen.includes(vandaag()) ? 'font-semibold' : 'text-muted')}>{nu && 'lesuur' in nu && nu.lesuur === u && dagen.includes(vandaag()) ? 'nu' : `${u}e`}</p>
            </div>
            {dagen.map((d) => {
              const ll = lesOp(d, u)
              const ex = examenTegel(d, u)
              const exBezet = examenInUur(d, u) || activiteitTegelsOp(d).some((a) => minuten(a.begin_tijd!) < minuten(LESUREN[u][1]) && minuten(a.eind_tijd!) > minuten(LESUREN[u][0]))
              return (
                <div key={d} data-cel={`${d}|${u}`} data-tijd={LESUREN[u].join('-')} onClick={() => !ll.length && !exBezet && beheert && klikLes(d, undefined, u)}
                  style={lesKolommen(d, u) > 1 ? { paddingRight: `calc(100% - 6px - (100% - 12px) / ${lesKolommen(d, u)} + 4px)` } : undefined}
                  className={cn('relative flex min-h-[64px] flex-col gap-1 border-l border-line p-1.5', d === vandaag() && 'bg-bord-soft/40', beheert && !ll.length && !exBezet && 'cursor-pointer hover:bg-surface-2/60')}>
                  {d === vandaag() && nu && 'lesuur' in nu && nu.lesuur === u && <NuLijn deel={nu.deel} tijd={nu.tijd} />}
                  {ex}
                  {activiteitTegels(d, u)}
                  {afspraakTegels(d, u)}
                  {ll.map((l) => (
                    <div key={l.sleutel} {...knop(() => klikLes(d, l))} style={tegelStijl(l, d)}
                      aria-label={`${basis.vakVan(l.lesgroep_id)?.naam}, ${fmt(d, 'EEEE')} ${l.lesuur}e uur – ${zonderOnderwerp(d, l) ? 'lesonderwerp invullen' : 'meer info'}`}
                      className={cn('block w-full cursor-pointer rounded-xl px-2', rand(d, l), 'py-1.5 text-left hover-tegel', l.status === 'vervalt' && 'opacity-80', l.status === 'extra' && 'ring-1 ring-bord',
                        // Twee lessen op hetzelfde uur (bv. een les valt weg en een andere komt in de plaats): onder elkaar, binnen het lesuur
                        ll.length > 1 && l.status === 'vervalt' && ll.some((x) => x.status !== 'vervalt') ? 'flex-none' : 'flex-auto')}>
                      {lesInhoud(l, d)}
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
          {u !== uren[uren.length - 1] && pauzeNa(u) && (() => {
            // Pauzerij: het uur staat links in de tijdkolom (zoals bij de lesuren), zodat tegels die eroverheen lopen niets afdekken
            const p = pauzeNa(u)!
            const bezig = dagen.includes(vandaag()) && nu && 'pauzeNa' in nu && nu.pauzeNa === u
            // Begint of eindigt er een afspraak of activiteit in deze pauze? Dan wordt de rij hoger, zodat die tegel leesbaar blijft
            const pb = minuten(p.begin), pe = minuten(p.einde)
            const inPauze = (b: number, e: number) => b < pe && e > pb && (b > pb || e < pe)
            const groot = dagen.some((d) =>
              afsprakenOp(d).some((x) => inRooster(x) && inPauze(minuten(x.a.begin_tijd!), minuten(x.a.eind_tijd!)))
              || activiteitTegelsOp(d).some((a) => inPauze(minuten(a.begin_tijd!), minuten(a.eind_tijd!))))
            return (
              <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-line bg-surface-2/70" title={`${p.naam} ${p.begin}–${p.einde}`}
                style={groot ? { minHeight: Math.max(48, Math.round((pe - pb) * 1.25)) } : undefined}>
                <div className={cn('flex justify-end gap-1 px-2 py-1 text-right num', groot ? 'items-start pt-2' : 'items-center', bezig ? 'text-rood' : 'text-muted')}>
                  <Coffee className="size-3 shrink-0" aria-hidden />
                  <span className="text-[11px] leading-tight font-semibold">{p.begin}{groot && <span className="block font-normal">–{p.einde}</span>}<span className="sr-only"> tot {p.einde}{groot ? '' : `: ${p.naam}`}</span></span>
                </div>
                {dagen.map((d) => <div key={d} className={cn('border-l border-line', d === vandaag() && bezig && 'bg-rood-soft/50')} />)}
              </div>
            )
          })()}
          </Fragment>
        ))}
        {naTot > dagEinde && ExtraRij({ soort: 'na', van: dagEinde, tot: naTot })}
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
          const dagLessen = zichtbaar(d, lessen.get(d) ?? [])
          return (
            <div className="space-y-2">
              <h2 className="px-1 text-base font-semibold first-letter:uppercase" aria-live="polite">{fmt(d, 'EEEE d MMMM')}{d === vandaag() ? ' · vandaag' : ''}</h2>
              {activiteitenOp(d).filter((a) => !activiteitTegelsOp(d).includes(a)).map((a) => <ActiviteitPil key={a.id} a={a} open={setActiviteit} className="rounded-xl px-3 py-2.5 text-sm" />)}
              {afsprakenOp(d).filter((x) => !x.a.begin_tijd).map((x) => <AfspraakPil key={x.a.id} x={x} open={setAfspraak} className="rounded-xl px-3 py-2.5 text-sm" />)}
              <ExamenPillen d={d} groot enkelBuiten />
              {los.map((i) => (
                <button key={i.id} onClick={() => setOpen(i)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left">
                  <VakBlok vak={basis.vakVan(i.lesgroep_id)} />
                  <span className="min-w-0 flex-1 truncate font-medium">{i.titel}</span>
                  <TypeLabel type={i.type} />
                </button>
              ))}
              <div className="overflow-hidden rounded-2xl border border-line bg-surface">
                {!dagLessen.length && !uren.some((u) => examenTegel(d, u, true).length) && !afsprakenOp(d).some((x) => x.a.begin_tijd) && !activiteitTegelsOp(d).length && <p className="p-6 text-center text-muted">{basis.vakantieOp(d) ? `${basis.vakantieOp(d)} – geen lessen.` : 'Geen lessen gepland op deze dag.'}</p>}
                {dagLessen.map((l, idx) => (
                  <Fragment key={l.sleutel}>
                  {rijenTussen(d, idx === 0 ? -1 : minuten(LESUREN[dagLessen[idx - 1].lesuur]?.[0] ?? '00:00'), minuten(LESUREN[l.lesuur]?.[0] ?? '00:00'))}
                  {idx > 0 && pauzesTussen(dagLessen[idx - 1].lesuur, l.lesuur).map((p) => <PauzeBalk key={p.begin} {...p} nu={d === vandaag() && nu && 'pauzeNa' in nu && p.begin <= nu.tijd && nu.tijd < p.einde ? nu.tijd : undefined} className="border-b border-line" />)}
                  <div {...knop(() => klikLes(d, l))} className={cn('relative flex w-full cursor-pointer items-stretch gap-3 border-b border-line p-2 text-left last:border-0', d === vandaag() && nu && 'lesuur' in nu && nu.lesuur === l.lesuur && 'bg-rood-soft/30')}
                    aria-label={`${basis.vakVan(l.lesgroep_id)?.naam}, ${l.lesuur}e uur – ${zonderOnderwerp(d, l) ? 'lesonderwerp invullen' : 'meer info'}`}>
                    {d === vandaag() && nu && 'lesuur' in nu && nu.lesuur === l.lesuur && <NuLijn deel={nu.deel} tijd={nu.tijd} />}
                    <div className="w-11 shrink-0 self-center text-right num">
                      <p className="text-sm font-semibold">{LESUREN[l.lesuur]?.[0]}</p>
                      <p className={cn('text-[11px]', d === vandaag() && nu && 'lesuur' in nu && nu.lesuur === l.lesuur ? 'font-semibold text-rood' : 'text-muted')}>{d === vandaag() && nu && 'lesuur' in nu && nu.lesuur === l.lesuur ? 'nu' : `${l.lesuur}e`}</p>
                    </div>
                    <div className={cn('flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 py-2', rand(d, l), l.status === 'extra' && 'ring-1 ring-bord')} style={tegelStijl(l, d)}>
                      <div className="min-w-0 flex-1">{lesInhoud(l, d)}</div>
                      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                    </div>
                  </div>
                  </Fragment>
                ))}
                {rijenTussen(d, dagLessen.length ? minuten(LESUREN[dagLessen[dagLessen.length - 1].lesuur]?.[0] ?? '00:00') : -1, 24 * 60)}
              </div>
            </div>
          )
        })()}
      </div>
      {(() => {
        // Afspraken in het weekend (de agenda toont enkel schooldagen)
        const weekend = [5, 6].map((k) => iso(addDays(datum(maandag), k))).flatMap((d) => afsprakenOp(d))
        if (!weekend.length) return null
        return (
          <section className="mt-4 rounded-2xl border border-line bg-surface p-3" aria-label="Weekend">
            <h2 className="mb-2 px-1 text-sm font-semibold">Weekend</h2>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {weekend.map((x) => (
                <div key={`${x.a.id}-${x.datum}`} className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-xs text-muted uppercase">{fmt(x.datum, 'EEE d')}</span>
                  <AfspraakPil x={x} open={setAfspraak} className="flex-1 rounded-lg px-2 py-1.5 text-sm" />
                </div>
              ))}
            </div>
          </section>
        )
      })()}

      <LesDetail les={detail?.les ?? null} datum={detail?.datum ?? vandaag()} items={items.data ?? []} klaar={klaar} sluit={() => setDetail(null)}
        openItem={(i) => { setDetail(null); setOpen(i) }}
        nieuwItem={() => { const x = detail; setDetail(null); setForm({ datum: x?.datum, lesgroep: x?.les.lesgroep_id, lesuur: x?.les.lesuur }) }}
        wijzig={detail && (rol === 'admin' || basis.lkVanLesgroep(detail.les.lesgroep_id).some((k) => k.profiel_id === ik.id)) ? () => { const x = detail; setDetail(null); setWijzig({ datum: x.datum, les: x.les }) } : undefined} />
      <ItemDetail item={open} klaar={open ? klaar?.has(open.id) : false} sluit={() => setOpen(null)} bewerk={(i) => { setOpen(null); setForm({ item: i }) }} />
      <ItemFormulier open={!!form} item={form?.item} standaardDatum={form?.datum} standaardLesgroep={form?.lesgroep} standaardLesuur={form?.lesuur}
        sluit={() => { setForm(null); if (params.get('nieuw')) setParams({}) }}
        naarAfspraak={(d) => { setForm(null); if (params.get('nieuw')) setParams({}); setAfspraak({ datum: d }) }} />
      {snel && <OnderwerpVenster les={snel.les} datum={snel.datum} sluit={() => setSnel(null)} meer={() => { const x = snel; setSnel(null); setDetail(x) }} />}
      <ActiviteitVenster a={activiteit} sluit={() => setActiviteit(null)} />
      <AfspraakVenster open={afspraak} sluit={() => setAfspraak(null)} />
      {wijzig && (
        <LesuurVenster sluit={() => setWijzig(null)} datum={wijzig.datum} weekdag={ISO_WEEKDAG(wijzig.datum)} lesuur={wijzig.les?.lesuur ?? wijzig.lesuur ?? 1}
          klasId={wijzig.les ? basis.lesgroep.get(wijzig.les.lesgroep_id)?.klas_id ?? klasId : klasId} lesgroepId={wijzig.les?.lesgroep_id}
          nieuwItem={(lg, d) => { const w = wijzig; setWijzig(null); setForm({ datum: d, lesgroep: lg, lesuur: w?.les?.lesuur ?? w?.lesuur }) }} />
      )}
    </>
  )
}

const tijdMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const klok = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

type Blok = { id: string; b: number; e: number; les?: boolean }
/** Deelt wat tegelijk valt in kolommen naast elkaar; lessen staan altijd in de eerste kolom */
function verdeel(blokken: Blok[]) {
  const uit = new Map<string, { i: number; n: number }>()
  const groepen: Blok[][] = []
  let einde = -Infinity
  for (const b of [...blokken].sort((x, y) => x.b - y.b || x.e - y.e || x.id.localeCompare(y.id))) {
    if (!groepen.length || b.b >= einde) { groepen.push([b]); einde = b.e } else { groepen[groepen.length - 1].push(b); einde = Math.max(einde, b.e) }
  }
  for (const g of groepen) {
    const kol = new Map<string, number>()
    for (const b of g.filter((x) => x.les)) kol.set(b.id, 0)
    for (const b of g.filter((x) => !x.les)) {
      const bezet = new Set(g.filter((o) => kol.has(o.id) && o.b < b.e && o.e > b.b).map((o) => kol.get(o.id)!))
      let i = 0
      while (bezet.has(i)) i++
      kol.set(b.id, i)
    }
    const n = Math.max(...kol.values()) + 1
    for (const [id, i] of kol) uit.set(id, { i, n })
  }
  return uit
}
/**
 * Zet een kloktijd (in minuten) om naar een y-positie in het venster, in de kolom van die dag.
 * Binnen een lesuur en in de pauzes ertussen loopt dat gelijkmatig mee met de hoogte van de rijen.
 */
function tijdNaarY(d: string) {
  const cellen = [...document.querySelectorAll<HTMLElement>(`[data-cel^="${d}|"][data-tijd]`)].map((el) => {
    const r = el.getBoundingClientRect()
    const [b, e] = el.dataset.tijd!.split('-').map(tijdMin)
    return { b, e, top: r.top, bottom: r.bottom }
  }).sort((x, y) => x.b - y.b)
  return (t: number) => {
    if (!cellen.length) return 0
    if (t <= cellen[0].b) return cellen[0].top
    for (let i = 0; i < cellen.length; i++) {
      const c = cellen[i]
      if (t <= c.e) return c.top + ((t - c.b) / (c.e - c.b)) * (c.bottom - c.top)
      const n = cellen[i + 1]
      if (n && t < n.b) return c.bottom + ((t - c.e) / (n.b - c.e)) * (n.top - c.bottom)
    }
    return cellen[cellen.length - 1].bottom
  }
}
/** Hermeet als het rooster van grootte verandert (venster, lettergrootte, inhoud van de cellen) */
function useHermeet(meet: () => void, deps: unknown[]) {
  useLayoutEffect(() => {
    meet()
    const rooster = document.querySelector('[data-rooster]')
    const ro = new ResizeObserver(meet)
    if (rooster) ro.observe(rooster)
    window.addEventListener('resize', meet)
    return () => { ro.disconnect(); window.removeEventListener('resize', meet) }
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Tegel die zich uitstrekt van de cel `van` tot en met de cel `tot` (over pauzes heen), met de pauzes van het examen erin. */
function SpanTegel({ dag, van, tot, to, style, pauzes = [], kleur, kolom = { i: 0, n: 1 }, children, ...rest }: { dag: string; van: string; tot: string; to: string; style: CSSProperties; pauzes?: { van: number; tot: number; label: string }[]; kleur: string; kolom?: { i: number; n: number }; children: ReactNode; 'aria-label': string }) {
  const [maat, setMaat] = useState<{ hoogte: number; pauzes: { top: number; hoogte: number; label: string }[] }>()
  useHermeet(() => {
    const a = document.querySelector<HTMLElement>(`[data-cel="${van}"]`)
    const b = document.querySelector<HTMLElement>(`[data-cel="${tot}"]`)
    if (!a || !b) return
    const boven = a.getBoundingClientRect().top + 6 + 2 // top-1.5 en de rand
    const y = tijdNaarY(dag)
    setMaat({
      hoogte: b.getBoundingClientRect().bottom - a.getBoundingClientRect().top - 12,
      pauzes: pauzes.map((p) => ({ top: y(p.van) - boven, hoogte: Math.max(14, y(p.tot) - y(p.van)), label: p.label })),
    })
  }, [dag, van, tot, JSON.stringify(pauzes)])
  return (
    <Link to={to} {...rest} style={{ ...style, height: maat?.hoogte, ...(kolom.n > 1 ? { left: `calc(6px + (100% - 12px) * ${kolom.i / kolom.n})`, width: `calc((100% - 12px) / ${kolom.n} - ${kolom.i < kolom.n - 1 ? 4 : 0}px)`, right: 'auto' } : {}) }}
      className="absolute inset-x-1.5 top-1.5 z-[5] block overflow-hidden rounded-xl border-2 px-2 py-1.5 hover:shadow-sm">
      {children}
      {maat?.pauzes.map((p) => (
        <span key={p.label} aria-hidden className="absolute inset-x-0 flex items-center justify-center border-y border-dashed text-[11px] font-semibold text-muted num"
          style={{ top: p.top, height: p.hoogte, borderColor: kleur, background: `repeating-linear-gradient(135deg, color-mix(in srgb, ${kleur} 32%, var(--surface)) 0 5px, color-mix(in srgb, ${kleur} 8%, var(--surface)) 5px 10px)` }}>
          <span className="max-w-full truncate rounded bg-surface/90 px-1.5 whitespace-nowrap">{p.label}</span>
        </span>
      ))}
    </Link>
  )
}

/** Tegel op de plaats van zijn uur in het rooster (over lesuren en pauzes heen), vastgemaakt in de cel van het eerste lesuur */
function TijdTegel({ d, begin, einde, kolom = { i: 0, n: 1 }, onClick, label, icoon, titel, sub, className }: { d: string; begin: string; einde: string; kolom?: { i: number; n: number }; onClick: () => void; label: string; icoon: ReactNode; titel: string; sub: string; className?: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [maat, setMaat] = useState<{ top: number; hoogte: number }>()
  useHermeet(() => {
    const anker = ref.current?.parentElement
    if (!anker) return
    const y = tijdNaarY(d)
    const b = y(tijdMin(begin)), e = y(tijdMin(einde))
    setMaat({ top: b - anker.getBoundingClientRect().top + 2, hoogte: Math.max(28, e - b - 4) })
  }, [d, begin, einde, kolom.i, kolom.n])
  const kort = (maat?.hoogte ?? 99) < 44
  return (
    <button ref={ref} type="button" onClick={(e) => { e.stopPropagation(); onClick() }} aria-label={label}
      style={{ top: maat?.top, height: maat?.hoogte, minHeight: maat?.hoogte, visibility: maat ? undefined : 'hidden',
        left: `calc(6px + (100% - 12px) * ${kolom.i / kolom.n})`, width: `calc((100% - 12px) / ${kolom.n} - ${kolom.i < kolom.n - 1 ? 4 : 0}px)` }}
      className={cn('group absolute overflow-hidden rounded-lg border border-l-4 px-2 text-left transition-[left,width,box-shadow] duration-150',
        // Met de cursor erop (of met het toetsenbord): volle breedte en hoog genoeg voor de hele titel
        'hover:z-[9] hover:!h-auto hover:!left-1.5 hover:!w-[calc(100%-12px)] hover:shadow-lg focus-visible:z-[9] focus-visible:!h-auto focus-visible:!left-1.5 focus-visible:!w-[calc(100%-12px)]',
        kort ? 'flex items-center gap-1.5 py-0.5 hover:flex-col hover:items-start hover:gap-0 hover:py-1' : 'flex flex-col justify-start py-1', className)}>
      <p className={cn('flex min-w-0 max-w-full items-center gap-1 text-xs font-semibold text-ink', kort && 'shrink-0')}>{icoon}<span className="truncate group-hover:whitespace-normal group-focus-visible:whitespace-normal">{titel}</span></p>
      <p className="truncate text-[11px] text-muted num group-hover:whitespace-normal group-focus-visible:whitespace-normal">{sub}</p>
    </button>
  )
}

/** Gsm: iets met een uur als rij tussen de lessen */
function TijdRij({ begin, einde, children }: { begin: string; einde: string; children: ReactNode }) {
  return (
    <div className="flex items-stretch gap-3 border-b border-line p-2 last:border-0">
      <div className="w-11 shrink-0 self-center text-right num"><p className="text-sm font-semibold">{begin.slice(0, 5)}</p><p className="text-[11px] text-muted">{einde.slice(0, 5)}</p></div>
      {children}
    </div>
  )
}
