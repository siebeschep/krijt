import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarPlus, Trash2 } from 'lucide-react'
import { geenLesdag, lkNaam, lkNamen, useMij, useWijzigingen } from '../lib/data'
import { lessenOpDag } from '../lib/rooster'
import { check, supabase } from '../lib/supabase'
import type { Roosterwijziging } from '../lib/types'
import { cn, DAGEN, DAGEN_KORT, fmt, ISO_WEEKDAG, LESUREN, naam, opsomming, plusDagen, UREN, vandaag } from '../lib/utils'
import { Invoer, Keuze, Knop, Segment, Veld, Venster, useMeld } from './ui'

type Periode = 'week' | 'dag' | 'periode'
type Wat = 'normaal' | 'vervalt' | 'wijziging' | 'verplaatsen' | 'extra'

const hoofdletter = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** 'di 15 dec.' */
const kortDag = (d: string, f = 'd MMM') => `${DAGEN_KORT[ISO_WEEKDAG(d) % 7]} ${fmt(d, f)}`
const uurTekst = (u: number) => `${u}e lesuur (${LESUREN[u]?.[0] ?? ''})`

/** Alle data met deze weekdag, vanaf `van` tot het einde van het schooljaar (30 juni). */
function dataVan(weekdag: number, van: string, ook?: string) {
  let d = van
  while (ISO_WEEKDAG(d) !== weekdag) d = plusDagen(d, 1)
  const jaar = Number(van.slice(0, 4))
  const einde = `${Number(van.slice(5, 7)) >= 7 ? jaar + 1 : jaar}-06-30`
  const uit: string[] = []
  for (; d <= einde || uit.length < 10; d = plusDagen(d, 7)) uit.push(d)
  if (ook && !uit.includes(ook)) uit.push(ook)
  return uit.sort()
}

/**
 * Eén lesuur van een klas aanpassen: voor elke week (vast rooster), voor één dag of voor een periode.
 * Een les kan wegvallen, een ander lokaal of een vervanger krijgen, of verplaatst worden.
 * Op een leeg uur kan je een extra les inplannen.
 */
export function LesuurVenster({ sluit, klasId, weekdag, lesuur, datum, lesgroepId, start = 'dag', elkeWeek, nieuwItem }: {
  sluit: () => void
  klasId: string
  weekdag: number
  lesuur: number
  /** gekozen dag (vanuit de agenda of de wijzigingen per dag) */
  datum?: string
  /** les waarop geklikt is (als de klas op dat uur meerdere vakken heeft) */
  lesgroepId?: string
  start?: Periode
  /** inhoud en opslaan voor "Elke week" (enkel in het weekrooster) */
  elkeWeek?: { inhoud: ReactNode; bewaar: () => Promise<void>; bezig: boolean }
  nieuwItem?: (lesgroepId: string, datum: string) => void
}) {
  const { basis, rol, ik } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const nu = vandaag()
  const klas = basis.klas.get(klasId)

  const magLg = (lg: string) => rol === 'admin' || basis.lkVanLesgroep(lg).some((k) => k.profiel_id === ik.id)
  const groepen = basis.lesgroepen.filter((l) => l.klas_id === klasId)
    .sort((a, b) => (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? ''))
  const ids = new Set(groepen.map((g) => g.id))
  const mijnGroepen = groepen.filter((g) => magLg(g.id))

  // De vaste les op dit uur (of geen)
  const slots = basis.rooster.filter((s) => ids.has(s.lesgroep_id) && s.weekdag === weekdag && s.lesuur === lesuur)
  const slot = slots.find((s) => s.lesgroep_id === lesgroepId) ?? slots[0]
  const L = slot?.lesgroep_id ?? ''
  const bezet = !!slot
  const vak = basis.vakVan(L)

  const data = useMemo(() => dataVan(weekdag, nu, datum), [weekdag, nu, datum])
  const wijz = useWijzigingen(data[0] < nu ? data[0] : nu, plusDagen(data[data.length - 1], 7))
  const alle = useMemo(() => wijz.data ?? [], [wijz.data])

  const [periode, setPeriode] = useState<Periode>(start === 'week' && !elkeWeek ? 'dag' : start)
  const [dag, setDag] = useState(datum ?? data.find((d) => d >= nu) ?? data[0])
  const [van, setVan] = useState(dag)
  const [tot, setTot] = useState(() => data[Math.min(data.length - 1, data.indexOf(dag) + 3)])
  const [wat, setWat] = useState<Wat>(bezet ? 'normaal' : 'extra')
  const [lesgroep, setLesgroep] = useState(lesgroepId && !bezet ? lesgroepId : mijnGroepen[0]?.id ?? '')
  const [lokaal, setLokaal] = useState('')
  const [vervanger, setVervanger] = useState('')
  const [opmerking, setOpmerking] = useState('')
  const [naarDag, setNaarDag] = useState(dag)
  const [naarWd, setNaarWd] = useState(weekdag)
  const [naarUur, setNaarUur] = useState(lesuur)
  const [bericht, setBericht] = useState(true)
  const [bezig, setBezig] = useState(false)
  const [wisVraag, setWisVraag] = useState('')

  const D = periode === 'dag' ? [dag] : periode === 'periode' ? data.filter((d) => d >= van && d <= tot) : []
  const doelVan = (d: string) => (periode === 'dag' ? naarDag : plusDagen(d, naarWd - weekdag))

  /** Lessen van de klas op een dag en uur (zoals ze écht doorgaan). */
  const lessenOp = (d: string, u: number) => lessenOpDag(d, ids, basis, alle).filter((l) => l.lesuur === u)
  const huidig = lessenOp(dag, lesuur)
  const wEcht = (w?: Roosterwijziging) => (w?.activiteit_id ? undefined : w)
  const wNu = wEcht(bezet ? huidig.find((l) => l.lesgroep_id === L && l.status !== 'extra')?.wijziging : huidig.find((l) => l.status === 'extra')?.wijziging)

  // Vul het formulier in met wat er al gepland is (enkel bij het openen of bij een andere dag/periode)
  const vorige = useRef('')
  useEffect(() => {
    const sleutel = `${periode}|${dag}|${wijz.isSuccess}`
    if (sleutel === vorige.current || !wijz.isSuccess) return
    vorige.current = sleutel
    const vrij = (d: string) => UREN().find((u) => u !== lesuur && !lessenOp(d, u).some((l) => l.status !== 'vervalt')) ?? lesuur
    setLokaal(''); setVervanger(''); setOpmerking('')
    setNaarDag(dag); setNaarWd(weekdag); setNaarUur(vrij(dag))
    if (periode !== 'dag') { setWat(bezet ? 'vervalt' : 'extra'); return }
    const w = wNu
    if (!w) { setWat(bezet ? 'normaal' : 'extra'); return }
    if (w.soort === 'extra') { setWat('extra'); setLesgroep(w.lesgroep_id); setLokaal(w.lokaal ?? ''); setVervanger(w.vervanger_id ?? ''); setOpmerking(w.koppel ? '' : w.opmerking ?? ''); return }
    const partner = w.koppel ? alle.find((x) => x.koppel === w.koppel && x.id !== w.id) : undefined
    if (partner) { setWat('verplaatsen'); setNaarDag(partner.datum); setNaarUur(partner.lesuur); setLokaal(partner.lokaal ?? ''); return }
    setWat(w.soort)
    setLokaal(w.lokaal ?? ''); setVervanger(w.vervanger_id ?? ''); setOpmerking(w.opmerking ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periode, dag, wijz.isSuccess])

  /* ───── Controle ───── */
  const doelLg = bezet ? L : lesgroep
  const bezetDoor = (d: string, u: number) => {
    const l = lessenOp(d, u).find((x) => x.status !== 'vervalt' && !(x.lesgroep_id === L && x.wijziging?.koppel) && !(d === dag && u === lesuur && periode === 'dag'))
    return l ? basis.vakVan(l.lesgroep_id)?.naam ?? 'een les' : ''
  }
  const fout = (() => {
    if (periode === 'week') return ''
    if (periode === 'periode' && tot < van) return 'De einddatum ligt vóór de begindatum.'
    if (!D.length) return 'Kies minstens één dag.'
    if (!bezet && wat === 'extra' && !lesgroep) return 'Kies een vak.'
    if (!bezet && wat === 'extra') for (const d of D) { const geen = geenLesdag(basis, d, true, lesuur); if (geen) return geen }
    if (bezet && !magLg(L)) return 'Je kan enkel lessen van je eigen vak aanpassen.'
    if (wat === 'verplaatsen') {
      for (const d of D) {
        const t = doelVan(d)
        if (!t) return 'Kies een dag.'
        const geen = geenLesdag(basis, t, true, naarUur)
        if (geen) return geen
        if (t === d && naarUur === lesuur) return 'Kies een ander moment om naartoe te verplaatsen.'
        const b = bezetDoor(t, naarUur)
        if (b) return `${hoofdletter(fmt(t, 'EEEE d MMMM'))} heeft ${klas?.naam} het ${naarUur}e uur al ${b}. Kies een ander moment.`
      }
    }
    return ''
  })()

  /** Leerkrachten die op dat moment al elders lesgeven (vast rooster). */
  const waarschuwing = (() => {
    if (periode === 'week' || !D.length) return ''
    const [d, u, lks]: [string, number, string[]] = wat === 'verplaatsen' ? [doelVan(D[0]), naarUur, basis.lkVanLesgroep(L).map((k) => k.id)]
      : wat === 'wijziging' && vervanger ? [D[0], lesuur, [vervanger]]
        : wat === 'extra' && lesgroep ? [D[0], lesuur, vervanger ? [vervanger] : basis.lkVanLesgroep(lesgroep).map((k) => k.id)]
          : ['', 0, []]
    if (!d || !lks.length) return ''
    const wd = ISO_WEEKDAG(d)
    for (const s of basis.rooster) {
      if (s.weekdag !== wd || s.lesuur !== u || s.lesgroep_id === doelLg) continue
      const b = basis.lkVanSlot(s).find((k) => lks.includes(k.id))
      if (b) return `${lkNaam(b)} geeft dan al ${basis.vakVan(s.lesgroep_id)?.naam ?? 'les'} in ${basis.klas.get(basis.lesgroep.get(s.lesgroep_id)?.klas_id ?? '')?.naam ?? ''}.`
    }
    return ''
  })()

  /* ───── Wie krijgt een bericht ───── */
  const leerlingIds = basis.profielen.filter((p) => p.rol === 'leerling' && p.klas_id === klasId).map((p) => p.id)
  const ouders = useQuery({
    queryKey: ['ouders-van-klas', klasId],
    queryFn: async () => [...new Set(((await supabase.from('ouder_kind').select('ouder_id,kind_id').in('kind_id', leerlingIds)).data ?? []).map((r) => r.ouder_id as string))],
  })
  const vasteLk = slot ? basis.lkVanSlot(slot) : basis.lkVanLesgroep(lesgroep)
  const vervangerLk = vervanger ? basis.leerkracht.get(vervanger) : undefined
  const lkMetAccount = [...vasteLk, ...(vervangerLk && !vasteLk.includes(vervangerLk) ? [vervangerLk] : [])].filter((k) => k.profiel_id)
  const ontvangers = [
    `${leerlingIds.length} ${leerlingIds.length === 1 ? 'leerling' : 'leerlingen'}`,
    `${ouders.data?.length ?? 0} ${ouders.data?.length === 1 ? 'ouder' : 'ouders'}`,
    ...lkMetAccount.map((k) => lkNaam(k) + (k.id === vervanger ? ' (vervanger)' : '')),
  ]

  /* ───── Teksten ───── */
  const vakNaam = basis.vakVan(doelLg)?.naam ?? 'Les'
  const wanneer = periode === 'dag'
    ? `${fmt(dag, 'EEEE d MMMM')}, ${uurTekst(lesuur)}`
    : `elke ${DAGEN[weekdag]}, ${uurTekst(lesuur)}, van ${fmt(van, 'd MMMM')} tot en met ${fmt(tot, 'd MMMM')} (${D.length} ${D.length === 1 ? 'les' : 'lessen'})`
  const naarTekst = periode === 'dag' ? `${naarDag ? fmt(naarDag, 'EEEE d MMMM') : '…'}, ${uurTekst(naarUur)}` : `${DAGEN[naarWd]} van dezelfde week, ${uurTekst(naarUur)}`

  // Bestaande wijzigingen die deze actie overschrijft of weghaalt
  const bestaand = alle.filter((w) => D.includes(w.datum) && w.lesuur === lesuur && (bezet ? w.lesgroep_id === L && w.soort !== 'extra' : ids.has(w.lesgroep_id) && w.soort === 'extra' && magLg(w.lesgroep_id)))
  const verandert = wat !== 'normaal' || bestaand.length > 0

  const samenvatting = (() => {
    if (!bezet) return wat === 'extra' ? `extra les ${basis.vakVan(lesgroep)?.naam ?? ''}` : bestaand.length ? 'extra les gaat niet door' : 'geen les'
    if (wat === 'normaal') return bestaand.length ? 'gaat weer gewoon door' : 'gaat gewoon door (geen wijziging)'
    if (wat === 'vervalt') return 'valt weg'
    if (wat === 'verplaatsen') return `verplaatst naar ${naarTekst}`
    return [lokaal.trim() && `lokaal ${lokaal.trim()}`, vervanger && `vervanger ${lkNaam(vervangerLk)}`].filter(Boolean).join(', ') || 'gewijzigd'
  })()

  const berichtTekst = () => {
    const extra = opmerking.trim() ? `\n\n${opmerking.trim()}` : ''
    if (!bezet) {
      if (wat === 'extra') return `Extra les ${vakNaam} op ${wanneer}${lokaal.trim() ? ` in lokaal ${lokaal.trim()}` : ''}.${extra}`
      return `De extra les ${opsomming([...new Set(bestaand.map((w) => basis.vakVan(w.lesgroep_id)?.naam ?? ''))])} op ${wanneer} gaat niet door.`
    }
    if (wat === 'normaal') return `${vakNaam} op ${wanneer} gaat gewoon door zoals gepland.`
    if (wat === 'vervalt') return `${vakNaam} op ${wanneer} valt weg.${extra}`
    if (wat === 'verplaatsen') {
      const plek = lokaal.trim() ? ` in lokaal ${lokaal.trim()}` : ''
      return periode === 'dag'
        ? `${vakNaam} op ${fmt(dag, 'EEEE d MMMM')}, ${uurTekst(lesuur)} wordt verplaatst naar ${naarTekst}${plek}.${extra}`
        : `${vakNaam} op ${DAGEN[weekdag]}, ${uurTekst(lesuur)} wordt van ${fmt(van, 'd MMMM')} tot en met ${fmt(tot, 'd MMMM')} telkens verplaatst naar ${naarTekst}${plek}.${extra}`
    }
    return `${vakNaam} op ${wanneer} gaat door${lokaal.trim() ? ` in lokaal ${lokaal.trim()}` : ''}${vervanger ? ` met ${lkNaam(vervangerLk)} als vervanger` : ''}.${extra}`
  }

  const stuurBericht = async (tekst: string) => {
    const aan = [...new Set([...leerlingIds, ...(ouders.data ?? []), ...lkMetAccount.map((k) => k.profiel_id!)])]
    if (!aan.length) return
    const wie = rol === 'admin' ? 'De directie' : naam(ik)
    const wanneerKort = periode === 'dag' ? kortDag(dag, 'd/M') : `${fmt(van, 'd/M')} – ${fmt(tot, 'd/M')}`
    await supabase.rpc('stuur_bericht', { p_ontvangers: aan, p_onderwerp: `Lessenrooster ${klas?.naam}: ${vakNaam} ${wanneerKort}`, p_inhoud: `${tekst}\n\n${wie}` })
  }

  /* ───── Opslaan ───── */
  const bewaar = async () => {
    if (periode === 'week') return elkeWeek?.bewaar()
    if (fout) return meld(fout, true)
    if (!verandert) { meld('Er verandert niets aan deze les.'); return sluit() }
    setBezig(true)
    try {
      const reeks = D.length > 1 ? crypto.randomUUID() : null
      const rw = () => supabase.from('roosterwijzigingen')
      const opm = opmerking.trim() || null
      if (bezet) {
        // Weg met wat er al stond (een verplaatste les verdwijnt mee op haar nieuwe plek)
        if (wat === 'normaal' || wat === 'verplaatsen') check(await rw().delete().eq('lesgroep_id', L).eq('lesuur', lesuur).in('datum', D).neq('soort', 'extra'))
        else check(await rw().delete().eq('lesgroep_id', L).eq('lesuur', lesuur).in('datum', D).not('koppel', 'is', null))
        if (wat === 'vervalt' || wat === 'wijziging') {
          check(await rw().upsert(D.map((d) => ({
            datum: d, lesgroep_id: L, lesuur, soort: wat,
            lokaal: wat === 'vervalt' ? null : lokaal.trim() || null,
            vervanger_id: wat === 'vervalt' ? null : vervanger || null,
            opmerking: opm, reeks, koppel: null,
          })), { onConflict: 'datum,lesgroep_id,lesuur' }))
        }
        if (wat === 'verplaatsen') {
          const paren = D.map((d) => ({ d, t: doelVan(d), k: crypto.randomUUID() }))
          check(await rw().upsert(paren.map(({ d, t, k }) => ({
            datum: d, lesgroep_id: L, lesuur, soort: 'vervalt', reeks, koppel: k, lokaal: null, vervanger_id: null,
            opmerking: [`Verplaatst naar ${fmt(t, 'EEEE d/M')}, ${naarUur}e uur`, opm].filter(Boolean).join(' · '),
          })), { onConflict: 'datum,lesgroep_id,lesuur' }))
          check(await rw().upsert(paren.map(({ d, t, k }) => ({
            datum: t, lesgroep_id: L, lesuur: naarUur, soort: 'extra', reeks, koppel: k,
            lokaal: lokaal.trim() || slot?.lokaal || null, vervanger_id: null,
            opmerking: [`Verplaatst van ${fmt(d, 'EEEE d/M')}, ${lesuur}e uur`, opm].filter(Boolean).join(' · '),
          })), { onConflict: 'datum,lesgroep_id,lesuur' }))
        }
      } else {
        const weg = bestaand.filter((w) => wat === 'normaal' || w.lesgroep_id !== lesgroep).map((w) => w.id)
        if (weg.length) check(await rw().delete().in('id', weg))
        if (wat === 'extra') {
          check(await rw().upsert(D.map((d) => ({
            datum: d, lesgroep_id: lesgroep, lesuur, soort: 'extra',
            lokaal: lokaal.trim() || null, vervanger_id: vervanger || null, opmerking: opm, reeks,
          })), { onConflict: 'datum,lesgroep_id,lesuur' }))
        }
      }
      if (bericht) await stuurBericht(berichtTekst())
      await qc.invalidateQueries({ queryKey: ['wijzigingen'] })
      meld(bericht ? `Opgeslagen. Bericht verstuurd naar ${opsomming(ontvangers)}.` : 'Opgeslagen. Er is geen bericht verstuurd.')
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }

  /* ───── Al gepland op dit uur ───── */
  const gepland = useMemo(() => {
    const m = new Map<string, Roosterwijziging[]>()
    for (const w of alle) {
      if (w.datum < nu || w.lesuur !== lesuur || ISO_WEEKDAG(w.datum) !== weekdag || !ids.has(w.lesgroep_id) || !magLg(w.lesgroep_id)) continue
      const k = w.reeks ?? w.id
      m.set(k, [...(m.get(k) ?? []), w])
    }
    return [...m.entries()].map(([k, rijen]) => ({ k, rijen }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alle, nu, lesuur, weekdag, klasId])
  const soortTekst = (w: Roosterwijziging) => (w.soort === 'vervalt' ? (w.koppel ? 'verplaatst' : 'valt weg') : w.soort === 'extra' ? `extra les ${basis.vakVan(w.lesgroep_id)?.naam ?? ''}` : [w.lokaal && `lokaal ${w.lokaal}`, w.vervanger_id && `vervanger ${lkNaam(basis.leerkracht.get(w.vervanger_id))}`].filter(Boolean).join(', ') || 'gewijzigd')
  const wisGepland = async (k: string) => {
    const g = gepland.find((x) => x.k === k)
    if (!g) return
    try {
      check(await supabase.from('roosterwijzigingen').delete().in('id', g.rijen.map((w) => w.id)))
      await qc.invalidateQueries({ queryKey: ['wijzigingen'] })
      meld(g.rijen.length === 1 ? 'Wijziging verwijderd' : `${g.rijen.length} wijzigingen verwijderd`)
    } catch (e) { meld((e as Error).message, true) }
    setWisVraag('')
  }
  const openGepland = (rijen: Roosterwijziging[]) => {
    if (rijen.length === 1) { setPeriode('dag'); setDag(rijen[0].datum) }
    else { setPeriode('periode'); setVan(rijen[0].datum); setTot(rijen[rijen.length - 1].datum) }
  }

  /* ───── Weergave ───── */
  const watOpties: { w: Wat; label: string }[] = bezet
    ? [{ w: 'normaal', label: 'Gaat door' }, { w: 'vervalt', label: 'Valt weg' }, { w: 'wijziging', label: 'Lokaal of leerkracht' }, { w: 'verplaatsen', label: 'Verplaatsen' }]
    : [{ w: 'normaal', label: 'Geen les' }, { w: 'extra', label: 'Extra les' }]
  const datumLabel = (d: string) => `${hoofdletter(fmt(d, 'EEEE d MMMM'))}${d === nu ? ' (vandaag)' : d < nu ? ' (voorbij)' : ''}`
  const urenOpties = UREN().map((u) => {
    const b = periode === 'week' ? '' : D.map((d) => bezetDoor(doelVan(d), u)).find(Boolean)
    return <option key={u} value={u}>{u}e · {LESUREN[u][0]}{b ? ` – ${b}` : ''}</option>
  })

  return (
    <Venster open sluit={sluit} titel={`${hoofdletter(DAGEN[weekdag])}, ${lesuur}e lesuur`}
      voet={
        <>
          {nieuwItem && periode === 'dag' && bezet && (
            <Knop variant="rand" className="mr-auto" aria-label="Taak of toets" onClick={() => nieuwItem(L, dag)}><CalendarPlus className="size-4" /><span className="hidden sm:inline">Taak of toets</span></Knop>
          )}
          <Knop variant="rand" onClick={sluit}>Annuleren</Knop>
          <Knop onClick={bewaar} bezig={periode === 'week' ? elkeWeek?.bezig : bezig}>Opslaan</Knop>
        </>
      }>
      <div className="space-y-4">
        <div className="rounded-xl bg-surface-2 p-3">
          <p className="font-semibold">{bezet ? `${vak?.naam} · ${klas?.naam}` : `${klas?.naam} · geen vaste les`}</p>
          <p className="text-sm text-muted">{LESUREN[lesuur]?.[0]} – {LESUREN[lesuur]?.[1]}{slot && <> · lokaal {slot.lokaal ?? '–'} · {lkNamen(basis.lkVanSlot(slot))}</>}</p>
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium">Voor wanneer?</p>
          <Segment<Periode> className="w-full [&>button]:flex-1" label="Voor wanneer" waarde={periode} kies={setPeriode}
            opties={[...(elkeWeek ? [{ w: 'week' as const, label: 'Elke week' }] : []), { w: 'dag', label: 'Eén dag' }, { w: 'periode', label: 'Periode' }]} />
        </div>

        {periode === 'week' && elkeWeek && (
          <>
            <p className="text-sm text-muted">Dit verandert het vaste rooster van {klas?.naam} voor elke week.</p>
            {elkeWeek.inhoud}
          </>
        )}

        {periode !== 'week' && (
          <>
            {periode === 'dag' ? (
              <Veld label="Dag">
                <Keuze value={dag} onChange={(e) => setDag(e.target.value)}>
                  {data.map((d) => <option key={d} value={d}>{datumLabel(d)}</option>)}
                </Keuze>
              </Veld>
            ) : (
              <div>
                <div className="grid grid-cols-2 gap-3">
                  <Veld label="Van">
                    <Keuze value={van} onChange={(e) => { setVan(e.target.value); if (tot < e.target.value) setTot(e.target.value) }}>
                      {data.map((d) => <option key={d} value={d}>{kortDag(d)}</option>)}
                    </Keuze>
                  </Veld>
                  <Veld label="Tot en met">
                    <Keuze value={tot} onChange={(e) => setTot(e.target.value)}>
                      {data.filter((d) => d >= van).map((d) => <option key={d} value={d}>{kortDag(d)}</option>)}
                    </Keuze>
                  </Veld>
                </div>
                <p className="mt-1.5 text-xs text-muted">Elke {DAGEN[weekdag]}: {D.length} {D.length === 1 ? 'les' : 'lessen'}</p>
              </div>
            )}

            {(bezet ? magLg(L) : mijnGroepen.length > 0) ? (
              <>
                <div>
                  <p className="mb-1.5 text-sm font-medium">Wat verandert er?</p>
                  <div role="group" aria-label="Wat verandert er" className={cn('grid gap-1 rounded-xl bg-surface-2 p-1', bezet ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2')}>
                    {watOpties.map((o) => (
                      <button key={o.w} type="button" aria-pressed={wat === o.w} onClick={() => setWat(o.w)}
                        className={cn('min-h-10 rounded-lg px-2 text-sm font-medium leading-tight transition-colors', wat === o.w ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink')}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>

                {!bezet && wat === 'extra' && (
                  <Veld label="Vak">
                    <Keuze value={lesgroep} onChange={(e) => setLesgroep(e.target.value)}>
                      {mijnGroepen.map((g) => <option key={g.id} value={g.id}>{basis.vak.get(g.vak_id)?.naam} · {lkNamen(basis.lkVanLesgroep(g.id))}</option>)}
                    </Keuze>
                  </Veld>
                )}
                {(wat === 'wijziging' || wat === 'extra') && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Veld label="Lokaal"><Invoer value={lokaal} onChange={(e) => setLokaal(e.target.value)} placeholder={slot?.lokaal ?? 'Bv. A12'} /></Veld>
                    <Veld label={wat === 'extra' ? 'Andere leerkracht' : 'Vervanger'}>
                      <Keuze value={vervanger} onChange={(e) => setVervanger(e.target.value)}>
                        <option value="">{wat === 'extra' ? 'Leerkracht(en) van het vak' : 'Geen vervanger'}</option>
                        {basis.leerkrachten.map((k) => <option key={k.id} value={k.id}>{lkNaam(k)}{k.profiel_id ? '' : ' (geen account)'}</option>)}
                      </Keuze>
                    </Veld>
                  </div>
                )}
                {wat === 'verplaatsen' && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {periode === 'dag' ? (
                      <Veld label="Naar dag"><Invoer type="date" value={naarDag} onChange={(e) => setNaarDag(e.target.value)} /></Veld>
                    ) : (
                      <Veld label="Naar dag (zelfde week)">
                        <Keuze value={naarWd} onChange={(e) => setNaarWd(Number(e.target.value))}>
                          {[1, 2, 3, 4, 5].map((w) => <option key={w} value={w}>{hoofdletter(DAGEN[w])}</option>)}
                        </Keuze>
                      </Veld>
                    )}
                    <Veld label="Naar lesuur"><Keuze value={naarUur} onChange={(e) => setNaarUur(Number(e.target.value))}>{urenOpties}</Keuze></Veld>
                    <Veld label="Lokaal"><Invoer value={lokaal} onChange={(e) => setLokaal(e.target.value)} placeholder={slot?.lokaal ?? 'Bv. A12'} /></Veld>
                  </div>
                )}
                {wat !== 'normaal' && (
                  <Veld label="Uitleg voor leerlingen (optioneel)">
                    <Invoer value={opmerking} maxLength={250} onChange={(e) => setOpmerking(e.target.value)} placeholder={wat === 'vervalt' ? 'Bv. leerkracht afwezig, studie in de refter' : ''} />
                  </Veld>
                )}

                {fout && <p role="alert" className="flex gap-2 rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{fout}</p>}
                {!fout && waarschuwing && <p className="flex gap-2 rounded-xl bg-[color-mix(in_srgb,var(--krijt)_30%,transparent)] px-3 py-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-oranje" />Let op: {waarschuwing}</p>}

                <div className="rounded-xl border border-line p-3 text-sm" aria-live="polite">
                  <p className="font-semibold">Samenvatting</p>
                  <p className="mt-0.5"><span className="inline-block first-letter:uppercase">{wanneer}</span> · {bezet ? vak?.naam : klas?.naam}: <b className="font-semibold">{samenvatting}</b></p>
                  {verandert && (
                    <label className="mt-2.5 flex min-h-11 items-start gap-2.5">
                      <input type="checkbox" checked={bericht} onChange={(e) => setBericht(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--bord)]" />
                      <span>Bericht sturen naar {opsomming(ontvangers)}<span className="block text-xs text-muted">Staat standaard aan. Vink uit als je niemand wil verwittigen.</span></span>
                    </label>
                  )}
                </div>
              </>
            ) : <p className="text-sm text-muted">Je kan enkel lessen van je eigen vak aanpassen.</p>}
          </>
        )}

        {periode !== 'week' && gepland.length > 0 && (
          <div>
            <p className="mb-1 text-sm font-medium">Al gepland op dit uur</p>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {gepland.map(({ k, rijen }) => {
                const eerste = rijen[0].datum, laatste = rijen[rijen.length - 1].datum
                return (
                  <li key={k} className="flex items-center gap-2 pl-3">
                    <button type="button" onClick={() => openGepland(rijen)} className="min-h-11 min-w-0 flex-1 py-1.5 text-left text-sm">
                      <span className="block truncate font-medium first-letter:uppercase">{rijen.length === 1 ? fmt(eerste, 'EEEE d MMMM') : `${fmt(eerste, 'd MMM')} – ${fmt(laatste, 'd MMM')} · ${rijen.length} lessen`}</span>
                      <span className="block truncate text-xs text-muted">{soortTekst(rijen[0])}{rijen[0].opmerking ? ` · ${rijen[0].opmerking}` : ''}</span>
                    </button>
                    {wisVraag === k ? (
                      <Knop variant="gevaar" klein className="mr-1.5 shrink-0" onClick={() => wisGepland(k)}>Verwijderen</Knop>
                    ) : (
                      <button type="button" onClick={() => setWisVraag(k)} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-rood-soft hover:text-rood" aria-label="Wijziging verwijderen"><Trash2 className="size-4" /></button>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </Venster>
  )
}
