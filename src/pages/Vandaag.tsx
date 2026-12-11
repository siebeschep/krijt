import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarPlus, CalendarRange, ChevronRight, ClipboardList, GraduationCap, Inbox, Pin, Sparkles, Sun } from 'lucide-react'
import { lkNaam, onderwerpSleutel, useEvaluaties, useInbox, useItems, useLesonderwerpen, useMij, usePrikbord, useSessies, useStatus, useWijzigingen } from '../lib/data'
import { lessenOpDag, namenVan, telWijzigingen, type Les } from '../lib/rooster'
import { markeerGezien } from '../lib/gezien'
import type { Activiteit, AgendaItem } from '../lib/types'
import { tijdTekst } from '../lib/activiteiten'
import { nogTeGaan, uurTekst, huidigeExamenperiode, useExamens, useToezichten } from '../lib/examens'
import { ActiviteitVenster, useActiviteitenOp } from '../components/Activiteiten'
import { AfsprakenLijst, AfspraakVenster, Uitnodigingen, type AfspraakOpen } from '../components/Afspraken'
import { useAfsprakenOp, useUitnodigingen } from '../lib/afspraken'
import { MeldingenUitnodiging } from '../components/Meldingen'
import { LesStatus, PauzeBalk, wijzigingTekst } from '../components/Rooster'
import { cn, dagenTot, dagLabel, fmt, groet, huidigLesuur, ISO_WEEKDAG, komma, LESUREN, minutenTekst, naam, pctKleur, plusDagen, relTijd, vandaag, pauzesTussen } from '../lib/utils'
import { ItemDetail, ItemFormulier, ItemRij } from '../components/Items'
import { Avatar, Kaart, Knop, Laden, Leeg, PaginaKop, TypeLabel, VakBlok } from '../components/ui'

/** Eerste schooldag vanaf vandaag (za/zo → maandag). */
function schooldag() {
  const v = vandaag()
  const wd = ISO_WEEKDAG(v)
  return wd === 6 ? plusDagen(v, 2) : wd === 7 ? plusDagen(v, 1) : v
}

function Lessen({ lesgroepIds, dag, items, toonKlas }: { lesgroepIds: string[]; dag: string; items: AgendaItem[]; toonKlas?: boolean }) {
  const { basis, ik, rol } = useMij()
  const wijz = useWijzigingen(dag, dag)
  const onderwerpen = useLesonderwerpen(dag, dag)
  const nu = dag === vandaag() ? huidigLesuur() : null
  const wd = ISO_WEEKDAG(dag)
  const alleLessen = lessenOpDag(dag, lesgroepIds, basis, wijz.data ?? [], rol === 'leerkracht' ? basis.mijnLk(ik.id)?.id ?? '-' : undefined)
  // Valt een les weg en komt er op hetzelfde uur een andere in de plaats? Dan enkel de nieuwe, met "Vervangles voor …"
  const lessen = alleLessen.filter((l) => !(l.status === 'vervalt' && alleLessen.some((x) => x.lesuur === l.lesuur && x.status !== 'vervalt')))
  const vervangt = (l: Les) => (l.status === 'vervalt' ? [] : alleLessen.filter((x) => x.lesuur === l.lesuur && x.status === 'vervalt'))
  const pNaam = (id: string) => lkNaam(basis.leerkracht.get(id))
  if (!lessen.length) return <Leeg icoon={<Sun className="size-5" />} titel={basis.vakantieOp(dag) ?? (basis.examenOp(dag) ? 'Examenperiode' : 'Geen lessen')} tekst={basis.vakantieOp(dag) ? 'Geen lessen. Geniet ervan.' : basis.examenOp(dag) ? 'Geen gewone lessen. Je examens staan bovenaan.' : 'Geniet ervan.'} />
  return (
    <ol className="space-y-1">
      {lessen.map((l, idx) => {
        const lg = basis.lesgroep.get(l.lesgroep_id)
        const vak = basis.vak.get(lg?.vak_id ?? '')
        const extra = items.filter((i) => i.lesgroep_id === l.lesgroep_id && i.datum === dag)
        const actief = nu === l.lesuur && l.status !== 'vervalt'
        const uitleg = wijzigingTekst(l, pNaam)
        const labels = l.status !== 'vervalt' ? extra.slice(0, 2) : []
        const onderwerp = onderwerpen.data?.get(onderwerpSleutel(l.lesgroep_id, dag, l.lesuur))
        const zonder = rol === 'leerkracht' && onderwerpen.isSuccess && l.status !== 'vervalt' && !onderwerp
        const voor = vervangt(l).map((x) => { const g = basis.lesgroep.get(x.lesgroep_id); return `${basis.vak.get(g?.vak_id ?? '')?.naam ?? ''}${toonKlas ? ` ${basis.klas.get(g?.klas_id ?? '')?.naam ?? ''}` : ''}`.trim() })
        return (
          <Fragment key={l.sleutel}>
          {idx > 0 && pauzesTussen(lessen[idx - 1].lesuur, l.lesuur).map((p) => <li key={p.begin}><PauzeBalk {...p} className="rounded-xl bg-transparent" /></li>)}
          <li className={cn('relative flex items-center gap-3 rounded-xl px-3 py-2.5', actief ? 'bg-bord-soft' : l.status === 'vervalt' ? 'bg-rood-soft/40' : zonder ? 'bg-transparent' : 'bg-surface-2/40', zonder && 'border-[1.5px] border-dashed border-line')}>
            {actief && <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-krijt" />}
            <div className="w-12 shrink-0 text-right num">
              <div className="text-sm font-semibold">{LESUREN[l.lesuur]?.[0]}</div>
              <div className="text-[11px] text-muted">{l.lesuur}e uur</div>
            </div>
            <VakBlok vak={vak} />
            <div className="min-w-0 flex-1">
              <p className={cn('truncate font-medium', l.status === 'vervalt' && 'line-through opacity-60')}>{vak?.naam}{actief && <span className="ml-2 text-xs font-semibold text-bord">nu</span>}</p>
              {onderwerp ? <p className="text-sm break-words">{onderwerp}</p> : zonder && <p className="text-xs italic text-muted">Nog geen lesonderwerp</p>}
              <p className="text-xs break-words text-muted">{toonKlas ? basis.klas.get(lg?.klas_id ?? '')?.naam : namenVan(l)} · <span className={cn(l.wijziging?.lokaal && 'font-semibold text-oranje')}>{l.lokaal ?? '–'}</span>{uitleg ? ` · ${uitleg}` : ''}</p>
              {(l.status !== 'normaal' || labels.length > 0) && (
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {voor.length ? <><span className="rounded-md bg-bord-soft px-1.5 py-0.5 text-xs font-semibold text-bord">Vervangles</span><span className="text-xs text-muted">voor {voor.join(', ')}</span></> : <LesStatus les={l} />}
                  {labels.map((i) => <TypeLabel key={i.id} type={i.type} />)}
                </div>
              )}
            </div>
          </li>
          </Fragment>
        )
      })}
      {wd === 3 && !lessen.some((l) => l.lesuur > 4) && <li className="px-3 pt-2 text-sm text-muted">Woensdagnamiddag vrij ☀︎</li>}
    </ol>
  )
}

function PrikbordKaart() {
  const prik = usePrikbord()
  return (
    <Kaart titel="Prikbord">
      {prik.isLoading ? <Laden regels={2} /> : !prik.data?.length ? <p className="text-sm text-muted">Geen nieuws.</p> : (
        <ul className="space-y-3">
          {prik.data.slice(0, 4).map((p) => (
            <li key={p.id}>
              <p className="flex items-center gap-1.5 font-medium">{p.vastgepind && <Pin className="size-3.5 text-bord" />}{p.titel}</p>
              <p className="text-sm text-muted">{p.inhoud}</p>
            </li>
          ))}
        </ul>
      )}
    </Kaart>
  )
}

function BerichtenKaart() {
  const { basis } = useMij()
  const inbox = useInbox()
  const rijen = (inbox.data ?? []).filter((r) => !r.gearchiveerd).slice(0, 4)
  return (
    <Kaart titel="Berichten" actie={<Link to="/berichten" className="tikvlak text-sm font-medium text-bord">Alles</Link>}>
      {inbox.isLoading ? <Laden regels={2} /> : !rijen.length ? <p className="text-sm text-muted">Je inbox is leeg.</p> : (
        <ul className="-mx-2">
          {rijen.map((r) => {
            const van = basis.profiel.get(r.bericht.afzender_id)
            return (
              <li key={r.bericht_id}>
                <Link to={`/berichten/${r.bericht.draad_id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2">
                  <Avatar p={van} klein />
                  <div className="min-w-0 flex-1">
                    <p className={cn('truncate text-sm', !r.gelezen_op ? 'font-semibold' : 'font-medium')}>{r.bericht.onderwerp}</p>
                    <p className="truncate text-xs text-muted">{naam(van)} · {relTijd(r.bericht.created_at)}</p>
                  </div>
                  {!r.gelezen_op && <span className="shrink-0 rounded-md bg-rood-soft px-1.5 py-0.5 text-[11px] font-semibold text-rood">Nieuw</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Kaart>
  )
}

function KomtEraan({ items, klaar, open, leeg, totaal, meerLink }: { items: AgendaItem[]; klaar?: Set<string>; open: (i: AgendaItem) => void; leeg: string; totaal: number; meerLink: string }) {
  const dagen = useMemo(() => {
    const m = new Map<string, AgendaItem[]>()
    for (const i of items) m.set(i.datum, [...(m.get(i.datum) ?? []), i])
    return [...m.entries()]
  }, [items])
  if (!items.length) return <Leeg icoon={<Sparkles className="size-5" />} titel={leeg} />
  return (
    <div className="space-y-4">
      {dagen.map(([d, lijst]) => (
        <div key={d}>
          <h3 className="mb-1 text-xs font-semibold text-muted first-letter:uppercase">{dagLabel(d)}</h3>
          {lijst.map((i) => <ItemRij key={i.id} item={i} klaar={klaar?.has(i.id)} open={open} />)}
        </div>
      ))}
      {totaal > items.length && (
        <Link to={meerLink} className="flex items-center justify-center gap-1.5 rounded-xl bg-surface-2 py-2.5 text-sm font-medium text-bord">
          Nog {totaal - items.length} {totaal - items.length === 1 ? 'item' : 'items'} deze week <ArrowRight className="size-3.5" />
        </Link>
      )}
    </div>
  )
}

export function Vandaag() {
  const { ik, rol, doel, basis, lesgroepIds, beheert } = useMij()
  const dag = schooldag()
  const items = useItems(vandaag(), plusDagen(vandaag(), 7), lesgroepIds)
  const status = useStatus(doel?.id)
  const sessies = useSessies(doel?.id)
  const evals = useEvaluaties(lesgroepIds)
  const [open, setOpen] = useState<AgendaItem | null>(null)
  const [bewerk, setBewerk] = useState<AgendaItem | null | 'nieuw'>(null)
  const activiteitenOp = useActiviteitenOp()
  // Examenmodus
  const examen = huidigeExamenperiode(basis, rol === 'leerkracht' ? 21 : 14, rol === 'leerkracht')
  const exAlle = useExamens(examen ? [examen.id] : [])
  const tzAlle = useToezichten(examen && rol === 'leerkracht' ? [examen.id] : [])
  // Leerling/ouder: examens van de klas; leerkracht: examens van de eigen vakken
  const mijnExamens = (exAlle.data ?? []).filter((e) => (rol === 'leerkracht' ? basis.geeftLes(e.lesgroep_id, ik.id) : lesgroepIds.includes(e.lesgroep_id)) && nogTeGaan(e))
  const mijnLkId = basis.mijnLk(ik.id)?.id
  const mijnToezichten = (tzAlle.data ?? []).filter((t) => t.leerkracht_id === mijnLkId && nogTeGaan(t))
  const [activiteit, setActiviteit] = useState<Activiteit | null>(null)
  // Activiteiten vandaag en de komende schooldag
  const volgendeDag = plusDagen(dag, ISO_WEEKDAG(dag) === 5 ? 3 : 1)
  // Eigen afspraken vandaag en morgen, en uitnodigingen die nog een antwoord nodig hebben
  const [afspraak, setAfspraak] = useState<AfspraakOpen>(null)
  const kindId = doel && doel.id !== ik.id ? doel.id : undefined
  const afsprakenOp = useAfsprakenOp([ik.id, ...(kindId ? [kindId] : [])])
  const afsprakenNu = [...new Map([vandaag(), plusDagen(vandaag(), 1)].flatMap((d) => afsprakenOp(d)).map((x) => [`${x.a.id}${x.datum}`, x])).values()]
  const uitnodigingen = useUitnodigingen(ik.id)
  const kindUitnodigingen = useUitnodigingen(kindId)
  const binnenkort = [...new Map([...activiteitenOp(vandaag()), ...activiteitenOp(dag), ...activiteitenOp(volgendeDag)].map((a) => [a.id, a])).values()]

  const klaar = status.data
  const komend = (items.data ?? []).filter((i) => !(doel && klaar?.has(i.id)))
  const vandaagSessies = (sessies.data ?? []).filter((s) => s.datum === vandaag())

  const laatstePunten = useMemo(() => {
    if (!doel) return []
    const r: { id: string; titel: string; lg: string; score: number; max: number; datum: string }[] = []
    for (const e of evals.data ?? []) {
      if (!e.gepubliceerd) continue
      const s = e.scores.find((x) => x.leerling_id === doel.id)
      if (s?.score != null) r.push({ id: e.id, titel: e.titel, lg: e.lesgroep_id, score: s.score, max: e.max_score, datum: e.datum })
    }
    return r.sort((a, b) => b.datum.localeCompare(a.datum)).slice(0, 4)
  }, [evals.data, doel])

  const ongepubliceerd = beheert ? (evals.data ?? []).filter((e) => !e.gepubliceerd).length : 0
  const inbox = useInbox()
  const ongelezen = (inbox.data ?? []).filter((r) => !r.gelezen_op && !r.gearchiveerd).length
  const morgen = plusDagen(vandaag(), 1)
  const voorMorgen = komend.filter((i) => i.datum <= morgen && i.datum >= vandaag() && (i.type === 'taak' || i.type === 'meebrengen')).length
  const volgendeToets = komend.find((i) => i.type === 'toets')
  const wijz = useWijzigingen(vandaag(), morgen)
  const alsLk = rol === 'leerkracht' ? basis.mijnLk(ik.id)?.id ?? '-' : undefined
  const wVandaag = telWijzigingen(lessenOpDag(vandaag(), lesgroepIds, basis, wijz.data ?? [], alsLk))
  const wMorgen = telWijzigingen(lessenOpDag(morgen, lesgroepIds, basis, wijz.data ?? [], alsLk))
  const wijzigingen = wVandaag + wMorgen
  const wijzTekst = [wVandaag && `${wVandaag} vandaag`, wMorgen && `${wMorgen} morgen`].filter(Boolean).join(', ')
  const kort: { label: string; waarde: string; naar: string; dringend?: boolean }[] = rol === 'admin' ? [] : doel ? [
    { label: 'Tegen morgen', waarde: voorMorgen ? `${voorMorgen} te doen` : 'Alles klaar', naar: '/taken', dringend: voorMorgen > 0 },
    { label: 'Volgende toets', waarde: volgendeToets ? `${basis.vakVan(volgendeToets.lesgroep_id)?.naam ?? ''} · ${dagLabel(volgendeToets.datum, true).toLowerCase()}` : 'Nog niet gepland', naar: '/taken', dringend: !!volgendeToets && dagenTot(volgendeToets.datum) <= 2 },
    { label: 'Roosterwijzigingen', waarde: wijzigingen ? wijzTekst : 'Alles volgens plan', naar: '/agenda', dringend: wijzigingen > 0 },
    { label: 'Berichten', waarde: ongelezen ? `${ongelezen} ongelezen` : 'Alles gelezen', naar: '/berichten', dringend: ongelezen > 0 },
  ] : [
    { label: 'Te publiceren', waarde: ongepubliceerd ? `${ongepubliceerd} evaluatie${ongepubliceerd > 1 ? 's' : ''}` : 'Alles zichtbaar', naar: '/resultaten', dringend: ongepubliceerd > 0 },
    { label: 'Roosterwijzigingen', waarde: wijzigingen ? wijzTekst : 'Alles volgens plan', naar: '/agenda', dringend: wijzigingen > 0 },
    { label: 'Berichten', waarde: ongelezen ? `${ongelezen} ongelezen` : 'Alles gelezen', naar: '/berichten', dringend: ongelezen > 0 },
  ]
  const telRol = (r: string) => basis.profielen.filter((p) => p.rol === r).length

  return (
    <>
      <PaginaKop
        titel={`${groet()}, ${ik.voornaam}`}
        sub={<span className="first-letter:uppercase inline-block">{fmt(new Date(), 'EEEE d MMMM')}{rol === 'ouder' && doel ? ` · je bekijkt ${doel.voornaam} (${basis.klas.get(doel.klas_id ?? '')?.naam ?? ''})` : ''}</span>}
        acties={beheert && (
          <>
            <Knop onClick={() => setBewerk('nieuw')}><CalendarPlus className="size-4" />Taak of toets</Knop>
            <Link to="/resultaten"><Knop variant="rand"><GraduationCap className="size-4" />Resultaten</Knop></Link>
          </>
        )}
      />

      <MeldingenUitnodiging />
      {kort.length > 0 && (
        <section aria-label="In het kort" className={cn('mb-4 grid grid-cols-2 gap-2 sm:gap-3', kort.length === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3')}>
          {kort.map((k) => (
            <Link key={k.label} to={k.naar} onClick={() => { if (k.label === 'Roosterwijzigingen') markeerGezien(ik.id, [vandaag(), morgen].flatMap((d) => lessenOpDag(d, lesgroepIds, basis, wijz.data ?? [], alsLk))) }} className={cn('rounded-2xl border bg-surface p-3 transition-colors hover:border-bord md:p-4', k.dringend ? 'border-oranje/50' : 'border-line')}>
              <span className="block text-xs text-muted">{k.label}</span>
              <span className={cn('mt-0.5 block text-[15px] leading-snug font-semibold break-words', k.dringend && 'text-oranje')}>{k.waarde}</span>
            </Link>
          ))}
        </section>
      )}

      {rol === 'admin' && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[['Leerlingen', telRol('leerling')], ['Leerkrachten', basis.leerkrachten.length], ['Ouders', telRol('ouder')], ['Klassen', basis.klassen.length]].map(([l, n]) => (
            <Link key={l} to="/beheer" className="flex items-baseline justify-between gap-2 rounded-2xl border border-line bg-surface px-3.5 py-3 hover:border-bord md:block md:p-4">
              <span className="block text-sm text-muted">{l}</span>
              <span className="block text-2xl leading-none font-semibold num md:mt-1 md:text-[32px]">{n}</span>
            </Link>
          ))}
        </div>
      )}
      {rol === 'admin' && (
        <div className="mb-4 flex flex-wrap gap-2">
          {[['/beheer', 'Gebruikers beheren'], ['/beheer#rooster', 'Lessenrooster'], ['/agenda', 'Roosterwijziging']].map(([to, l]) => (
            <Link key={to} to={to} className="inline-flex h-11 items-center rounded-xl border border-line bg-surface px-4 text-[15px] font-medium hover:bg-surface-2">{l}</Link>
          ))}
        </div>
      )}

      <Uitnodigingen lijst={uitnodigingen} open={setAfspraak} kanAntwoorden />
      {kindId && <Uitnodigingen lijst={kindUitnodigingen} open={setAfspraak} kanAntwoorden={false} voor={doel!.voornaam} />}
      {examen && rol !== 'admin' && (mijnToezichten.length > 0 || mijnExamens.length > 0) && (
        <Link to="/examens" className="mb-4 flex items-start gap-3 rounded-2xl bg-bord p-4 text-bord-ink hover:brightness-110 md:p-5">
          <ClipboardList className="mt-0.5 size-6 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-sm opacity-80">{examen.naam}</span>
            {/* Per examen: vak (of toezicht) in het vet, dag en uur eronder — leest ook op een smalle gsm vlot */}
            <span className="mt-1.5 block space-y-1.5">
              {[...mijnToezichten, ...mijnExamens].sort((a, b) => a.datum.localeCompare(b.datum) || a.begin_tijd.localeCompare(b.begin_tijd)).slice(0, 4).map((x) => (
                <span key={x.id} className="block leading-snug">
                  <span className="block font-semibold">{'lesgroep_id' in x ? `${basis.vakVan(x.lesgroep_id)?.naam ?? ''}${rol === 'leerkracht' ? ` · ${basis.klas.get(basis.lesgroep.get(x.lesgroep_id)?.klas_id ?? '')?.naam ?? ''}` : ''}` : 'Toezicht'}</span>
                  <span className="block text-sm opacity-85"><span className="inline-block first-letter:uppercase">{x.datum === vandaag() ? 'vandaag' : dagLabel(x.datum, true).toLowerCase()}</span> · {uurTekst(x)}{x.lokaal ? ` · ${x.lokaal}` : ''}</span>
                </span>
              ))}
            </span>
            <span className="mt-2 block text-sm opacity-80">{rol === 'leerkracht' ? [mijnExamens.length && `${mijnExamens.length} ${mijnExamens.length === 1 ? 'examen' : 'examens'} van jouw vakken`, mijnToezichten.length && `${mijnToezichten.length} ${mijnToezichten.length === 1 ? 'toezicht' : 'toezichten'}`].filter(Boolean).join(' · ') : `${mijnExamens.length} ${mijnExamens.length === 1 ? 'examen' : 'examens'} te gaan · plan je studie in de studieplanner`}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 opacity-80" aria-hidden />
        </Link>
      )}
      <AfsprakenLijst items={afsprakenNu} open={setAfspraak} />
      {binnenkort.length > 0 && (
        <ul className="mb-4 space-y-2" aria-label="Activiteiten">
          {binnenkort.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => setActiviteit(a)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-[color-mix(in_srgb,var(--krijt)_22%,var(--surface))] px-4 py-3 text-left hover-tegel">
                <CalendarRange className="size-5 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{a.naam}</span>
                  <span className="block text-sm text-muted"><span className="inline-block first-letter:uppercase">{a.van <= vandaag() && vandaag() <= a.tot ? 'vandaag' : dagLabel(a.van > vandaag() ? a.van : volgendeDag).toLowerCase()}</span> · {tijdTekst(a)}{a.plaats ? ` · ${a.plaats}` : ''}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <ActiviteitVenster a={activiteit} sluit={() => setActiviteit(null)} />
      <AfspraakVenster open={afspraak} sluit={() => setAfspraak(null)} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {rol !== 'admin' && (
            <Kaart titel={dag === vandaag() ? 'Lessen vandaag' : `Lessen ${dagLabel(dag).toLowerCase()}`}
              actie={<Link to="/agenda" className="tikvlak text-sm font-medium text-bord">Week</Link>}>
              <Lessen lesgroepIds={lesgroepIds} dag={dag} items={items.data ?? []} toonKlas={rol === 'leerkracht'} />
            </Kaart>
          )}
          <Kaart titel={beheert ? 'Komende taken en toetsen' : 'Komt eraan'}
            actie={<Link to={doel ? '/taken' : '/agenda'} className="tikvlak inline-flex items-center gap-1 text-sm font-medium text-bord">Alles <ArrowRight className="size-3.5" /></Link>}>
            {items.isLoading ? <Laden /> : <KomtEraan items={komend.slice(0, 7)} totaal={komend.length} meerLink={doel ? '/taken' : '/agenda'} klaar={klaar} open={setOpen} leeg={doel ? 'Alles is af. Knap!' : 'Niets gepland deze week.'} />}
          </Kaart>
        </div>

        <div className="space-y-4">
          {doel && (
            <Kaart titel="Studeren vandaag" actie={<Link to="/planner" className="tikvlak text-sm font-medium text-bord">Planner</Link>}>
              {sessies.isLoading ? <Laden regels={1} /> : vandaagSessies.length ? (
                <ul className="space-y-2">
                  {vandaagSessies.map((s) => {
                    const exa = s.item_id?.startsWith('ex-') ? (exAlle.data ?? []).find((e) => `ex-${e.id}` === s.item_id) : undefined
                    const it = exa ? { titel: `Examen ${basis.vakVan(exa.lesgroep_id)?.naam ?? ''}`, lesgroep_id: exa.lesgroep_id } : (items.data ?? []).find((i) => i.id === s.item_id)
                    const vak = it ? basis.vakVan(it.lesgroep_id) : s.lesgroep_id ? basis.vakVan(s.lesgroep_id) : undefined
                    return (
                      <li key={s.id} className={cn('flex items-center gap-3', s.klaar && 'opacity-50')}>
                        <VakBlok vak={vak} />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{it?.titel ?? (s.titel || (vak ? `Studeren ${vak.naam}` : 'Studeren'))}</span>
                        <span className="text-sm text-muted num">{minutenTekst(s.minuten)}{s.klaar ? ' · afgewerkt' : ''}</span>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="flex items-center gap-3 rounded-xl bg-bord-soft p-3">
                  <Sparkles className="size-5 shrink-0 text-bord" />
                  <p className="text-sm">{rol === 'leerling' ? 'Laat Krijt je leerwerk spreiden over de komende dagen.' : `${doel.voornaam} heeft vandaag niets gepland.`}</p>
                  {rol === 'leerling' && <Link to="/planner" className="tikvlak ml-auto shrink-0 text-sm font-semibold text-bord">Plan</Link>}
                </div>
              )}
            </Kaart>
          )}

          {doel && (
            <Kaart titel="Laatste resultaten" actie={<Link to="/resultaten" className="tikvlak text-sm font-medium text-bord">Rapport</Link>}>
              {evals.isLoading ? <Laden regels={2} /> : !laatstePunten.length ? <p className="text-sm text-muted">Nog geen resultaten.</p> : (
                <ul className="space-y-2.5">
                  {laatstePunten.map((p) => {
                    const pct = (p.score / p.max) * 100
                    return (
                      <li key={p.id} className="flex items-center gap-3">
                        <VakBlok vak={basis.vakVan(p.lg)} />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.titel}</span>
                        <span className="text-sm font-semibold num" style={{ color: pctKleur(pct) }}>{komma(p.score)}/{komma(p.max, 0)}{pct < 50 && <span className="ml-1 text-xs">· tekort</span>}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Kaart>
          )}

          {beheert && ongepubliceerd > 0 && (
            <Link to="/resultaten" className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 hover:border-bord">
              <GraduationCap className="size-5 text-bord" />
              <span className="flex-1 text-sm"><b className="font-semibold">{ongepubliceerd} evaluatie{ongepubliceerd > 1 ? 's' : ''}</b> nog niet zichtbaar voor leerlingen</span>
              <ArrowRight className="size-4 text-muted" />
            </Link>
          )}

          <BerichtenKaart />
          <PrikbordKaart />
          {!doel && rol === 'ouder' && <Leeg icoon={<Inbox className="size-5" />} titel="Nog geen kinderen gekoppeld" tekst="Vraag de school om je account te koppelen." />}
        </div>
      </div>

      <ItemDetail item={open} klaar={open ? klaar?.has(open.id) : false} sluit={() => setOpen(null)} bewerk={(i) => { setOpen(null); setBewerk(i) }} />
      <ItemFormulier open={!!bewerk} item={bewerk === 'nieuw' ? null : bewerk} sluit={() => setBewerk(null)} naarAfspraak={(d) => { setBewerk(null); setAfspraak({ datum: d }) }} />
    </>
  )
}
