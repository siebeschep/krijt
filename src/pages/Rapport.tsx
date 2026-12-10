import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, FileText, Lock, LockOpen, Printer } from 'lucide-react'
import { lkNaam, useEvaluaties, useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { Evaluatie, Profiel, Rapportperiode } from '../lib/types'
import { cn, fmt, naam, pctKleur, relTijd } from '../lib/utils'
import { huidigePeriode, jaarResultaat, procent, telAfwezig, useAfwezigheden, useLive, useRapportOpen, useRapportperiodes, vakResultaat } from '../lib/resultaten'
import { Kaart, Keuze, Knop, Laden, Leeg, PaginaKop, useMeld } from '../components/ui'
import { KlasOpties } from '../components/Rooster'

type Commentaar = { lesgroep_id: string | null; tekst: string; updated_at: string }

export function Rapport() {
  const { rol, basis, ik, doel, beheert } = useMij()
  const periodes = useRapportperiodes()
  const open = useRapportOpen()
  useLive(['evaluaties', 'scores', 'rapport_commentaar', 'rapport_open', 'afwezigheden'], ['evaluaties', 'rapport_commentaar', 'rapport_open', 'afwezigheden'])

  // Welke klassen mag ik bekijken?
  const mijnLk = basis.mijnLk(ik.id)?.id
  const klassen = useMemo(() => {
    if (!beheert) return []
    if (rol === 'admin') return basis.klassen
    return basis.klassen.filter((k) => (basis.titularissen.get(k.id) ?? []).includes(mijnLk ?? '-') || basis.lesgroepen.some((l) => l.klas_id === k.id && basis.geeftLes(l.id, ik.id)))
  }, [beheert, rol, basis, ik.id, mijnLk])
  const [klasId, setKlasId] = useState(() => new URLSearchParams(location.search).get('klas') ?? '')
  const klas = beheert ? (klassen.find((k) => k.id === klasId) ?? klassen.find((k) => basis.profielen.some((p) => p.rol === 'leerling' && p.klas_id === k.id)) ?? klassen[0]) : basis.klas.get(doel?.klas_id ?? '')
  const leerlingen = useMemo(() => basis.profielen.filter((p) => p.rol === 'leerling' && p.klas_id === klas?.id).sort((a, b) => naam(a).localeCompare(naam(b))), [basis, klas?.id])
  const [leerlingId, setLeerlingId] = useState('')
  const leerling = beheert ? (leerlingen.find((l) => l.id === leerlingId) ?? leerlingen[0]) : doel
  useEffect(() => { if (beheert && leerlingId && !leerlingen.some((l) => l.id === leerlingId)) setLeerlingId('') }, [beheert, leerlingId, leerlingen])

  const alle = periodes.data ?? []
  const openVoorKlas = (open.data ?? []).filter((o) => o.klas_id === klas?.id)
  const beschikbaar = beheert ? alle : alle.filter((p) => openVoorKlas.some((o) => o.periode_id === p.id))
  const [periodeId, setPeriodeId] = useState('')
  const periode = beschikbaar.find((p) => p.id === periodeId) ?? (beheert ? huidigePeriode(beschikbaar) : [...beschikbaar].sort((a, b) => b.tot.localeCompare(a.tot))[0])

  if (periodes.isLoading || open.isLoading) return <><PaginaKop titel="Rapport" /><Laden regels={6} /></>
  if (beheert && !klassen.length) return <><PaginaKop titel="Rapporten" /><Kaart><Leeg titel="Geen klassen" tekst="Je geeft nog geen les in een klas." /></Kaart></>
  if (!beheert && (!leerling || !klas)) return <><PaginaKop titel="Rapport" /><Kaart><Leeg titel="Geen leerling gekozen" /></Kaart></>
  if (!periode) return <><PaginaKop titel={beheert ? 'Rapporten' : 'Rapport'} /><Kaart><Leeg icoon={<FileText className="size-5" />} titel="Nog geen rapport" tekst={beheert ? 'De directie maakt rapporten aan bij Beheer → Rapporten.' : 'Zodra de directie het rapport openzet, verschijnt het hier.'} /></Kaart></>
  if (!klas) return null

  const idx = leerling ? leerlingen.findIndex((l) => l.id === leerling.id) : -1
  const isOpen = openVoorKlas.find((o) => o.periode_id === periode.id)
  return (
    <>
      <div className="print:hidden">
        <PaginaKop titel={beheert ? 'Rapporten' : 'Rapport'} sub={beheert ? 'Past zich live aan als er punten, commentaar of afwezigheden bijkomen.' : undefined}
          acties={<Knop variant="rand" onClick={() => print()}><Printer className="size-4" />Afdrukken of PDF</Knop>} />
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {beheert && (
            <Keuze value={klas.id} onChange={(e) => { setKlasId(e.target.value); setLeerlingId('') }} className="!h-10 !w-auto" aria-label="Klas">
              <KlasOpties klassen={klassen} />
            </Keuze>
          )}
          {beschikbaar.length > 1 && (
            <Keuze value={periode.id} onChange={(e) => setPeriodeId(e.target.value)} className="!h-10 !w-auto" aria-label="Rapport">
              {beschikbaar.map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}
            </Keuze>
          )}
          {beheert && leerling && (
            <div className="flex items-center gap-1">
              <Knop variant="rand" klein aria-label="Vorige leerling" disabled={idx <= 0} onClick={() => setLeerlingId(leerlingen[idx - 1].id)}><ChevronLeft className="size-4" /></Knop>
              <Keuze value={leerling.id} onChange={(e) => setLeerlingId(e.target.value)} className="!h-10 !w-auto" aria-label="Leerling">
                {leerlingen.map((l) => <option key={l.id} value={l.id}>{naam(l)}</option>)}
              </Keuze>
              <Knop variant="rand" klein aria-label="Volgende leerling" disabled={idx >= leerlingen.length - 1} onClick={() => setLeerlingId(leerlingen[idx + 1].id)}><ChevronRight className="size-4" /></Knop>
            </div>
          )}
        </div>
        {beheert && <OpenBalk periode={periode} klasId={klas.id} klasNaam={klas.naam} open={isOpen?.geopend_op} admin={rol === 'admin'} />}
      </div>
      {leerling ? <RapportBlad periode={periode} periodes={alle} leerling={leerling} klasId={klas.id} /> : <Kaart><Leeg titel="Geen leerlingen" tekst="Er zitten nog geen leerlingen in deze klas." /></Kaart>}
    </>
  )
}

function OpenBalk({ periode, klasId, klasNaam, open, admin }: { periode: Rapportperiode; klasId: string; klasNaam: string; open?: string; admin: boolean }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const [bezig, setBezig] = useState(false)
  const wissel = async () => {
    setBezig(true)
    try {
      if (open) check(await supabase.from('rapport_open').delete().eq('periode_id', periode.id).eq('klas_id', klasId))
      else check(await supabase.from('rapport_open').insert({ periode_id: periode.id, klas_id: klasId }))
      await qc.invalidateQueries({ queryKey: ['rapport_open'] })
      meld(open ? `${periode.naam} weer verborgen voor ${klasNaam}` : `${periode.naam} staat open voor ${klasNaam}`)
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  return (
    <div className={cn('mb-4 flex flex-wrap items-center gap-3 rounded-xl px-3 py-2.5 text-sm', open ? 'bg-bord-soft text-bord' : 'bg-surface-2 text-muted')}>
      {open ? <LockOpen className="size-4 shrink-0" aria-hidden /> : <Lock className="size-4 shrink-0" aria-hidden />}
      <span className="min-w-0 flex-1">{open ? <>Leerlingen en ouders van {klasNaam} zien dit rapport (open sinds {relTijd(open)}).</> : <>Nog niet zichtbaar voor leerlingen en ouders van {klasNaam}.</>}</span>
      {admin && <Knop klein variant={open ? 'rand' : 'primair'} bezig={bezig} onClick={wissel}>{open ? 'Weer verbergen' : 'Openzetten'}</Knop>}
    </div>
  )
}

/* ───── Het rapport zelf (zoals op papier) ───── */
function RapportBlad({ periode, periodes, leerling, klasId }: { periode: Rapportperiode; periodes: Rapportperiode[]; leerling: Profiel; klasId: string }) {
  const { basis, ik, rol, beheert } = useMij()
  const lesgroepen = useMemo(() => basis.lesgroepen.filter((l) => l.klas_id === klasId).sort((a, b) => (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? '')), [basis, klasId])
  const evals = useEvaluaties(lesgroepen.map((l) => l.id), 'rapport')
  const afw = useAfwezigheden(periode.van, periode.tot, [leerling.id])
  const com = useQuery({
    queryKey: ['rapport_commentaar', periode.id, 'leerling', leerling.id],
    queryFn: async () => check(await supabase.from('rapport_commentaar').select('lesgroep_id,tekst,updated_at').eq('periode_id', periode.id).eq('leerling_id', leerling.id)) as Commentaar[],
  })
  const gepubliceerd = (evals.data ?? []).filter((e) => e.gepubliceerd)
  const verborgen = beheert ? (evals.data ?? []).filter((e) => !e.gepubliceerd && periode.van <= e.datum && e.datum <= periode.tot).length : 0
  const perLg = (id: string) => gepubliceerd.filter((e) => e.lesgroep_id === id) as Evaluatie[]
  const rijen = lesgroepen.map((l) => {
    const r = vakResultaat(perLg(l.id), leerling.id, periode)
    return { l, vak: basis.vak.get(l.vak_id), uren: basis.rooster.filter((s) => s.lesgroep_id === l.id).length, r, jaar: periode.jaartotaal ? jaarResultaat(perLg(l.id), leerling.id, periode, periodes) : null }
  })
  const metTotaal = rijen.filter((x) => x.r.totaal != null)
  const gemiddelde = metTotaal.length ? metTotaal.reduce((a, x) => a + x.r.totaal!, 0) / metTotaal.length : null
  const jaarRijen = rijen.filter((x) => x.jaar != null)
  const jaarGem = jaarRijen.length ? jaarRijen.reduce((a, x) => a + x.jaar!, 0) / jaarRijen.length : null
  const tel = telAfwezig(afw.data ?? [], leerling.id, periode.van, periode.tot)
  const titularissen = (basis.titularissen.get(klasId) ?? []).map((id) => basis.leerkracht.get(id))
  const ikTitularis = rol === 'admin' || titularissen.some((t) => t?.profiel_id === ik.id)
  const tekst = (lg: string | null) => com.data?.find((c) => c.lesgroep_id === lg)?.tekst ?? ''
  // Vakcommentaar is voor de vakleerkracht; de directie leest mee en schrijft het titulariscommentaar mee
  const magVak = (lg: string) => basis.geeftLes(lg, ik.id)

  if (evals.isLoading || com.isLoading) return <Laden regels={8} />
  return (
    <article className="rapport mx-auto max-w-3xl rounded-2xl border border-line bg-surface p-5 sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0" aria-label={`Rapport ${periode.naam} van ${naam(leerling)}`}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink pb-4">
        <div>
          <p className="text-sm font-medium text-muted">Rapport</p>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{periode.naam}</h2>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
          <dt className="text-muted">Leerling</dt><dd className="font-semibold">{naam(leerling)}</dd>
          <dt className="text-muted">Klas</dt><dd className="font-medium">{basis.klas.get(klasId)?.naam}</dd>
          <dt className="text-muted">Schooljaar</dt><dd className="font-medium">{periode.schooljaar}</dd>
          {titularissen.length > 0 && <><dt className="text-muted">Titularis</dt><dd className="font-medium">{titularissen.map(lkNaam).join(', ')}</dd></>}
        </dl>
      </header>

      {verborgen > 0 && <p className="mb-4 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted print:hidden">{verborgen} {verborgen === 1 ? 'evaluatie is' : 'evaluaties zijn'} nog verborgen voor leerlingen en {verborgen === 1 ? 'telt' : 'tellen'} hier nog niet mee.</p>}

      <section className="mb-6" aria-labelledby="r-vakken">
        <h3 id="r-vakken" className="mb-2 text-base font-semibold">Vakken</h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th scope="col" className="py-2 pr-3 font-medium">Vak <span className="font-normal">(lesuren)</span></th>
                <th scope="col" className="w-16 px-2 py-2 text-right font-medium">DW</th>
                {periode.met_pw && <th scope="col" className="w-16 px-2 py-2 text-right font-medium">PW</th>}
                {periode.met_pw && <th scope="col" className="w-20 px-2 py-2 text-right font-medium">Totaal</th>}
                {periode.jaartotaal && <th scope="col" className="w-20 px-2 py-2 text-right font-medium">Jaar</th>}
              </tr>
            </thead>
            <tbody>
              {rijen.map(({ l, vak, uren, r, jaar }) => {
                const hoofd = periode.met_pw ? r.totaal : r.dw
                return (
                  <tr key={l.id} className="border-b border-line/70">
                    <th scope="row" className="py-2 pr-3 text-left font-medium">{vak?.naam}{uren > 0 && <span className="font-normal text-muted"> ({uren})</span>}</th>
                    <td className={cn('px-2 py-2 text-right num', !periode.met_pw && 'font-semibold')} style={!periode.met_pw ? { color: pctKleur(hoofd) } : undefined}>{r.dw == null ? '–' : procent(r.dw)}</td>
                    {periode.met_pw && <td className="px-2 py-2 text-right num">{r.pw == null ? '–' : procent(r.pw)}</td>}
                    {periode.met_pw && <td className="px-2 py-2 text-right font-semibold num" style={{ color: pctKleur(r.totaal) }}>{r.totaal == null ? '–' : procent(r.totaal)}</td>}
                    {periode.jaartotaal && <td className="px-2 py-2 text-right font-semibold num" style={{ color: pctKleur(jaar) }}>{jaar == null ? '–' : procent(jaar)}</td>}
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-ink">
                <th scope="row" className="py-2 pr-3 text-left font-semibold">Gemiddelde</th>
                {periode.met_pw && <><td /><td /></>}
                <td className="px-2 py-2 text-right font-semibold num" style={{ color: pctKleur(gemiddelde) }}>{gemiddelde == null ? '–' : `${procent(gemiddelde)}%`}</td>
                {periode.jaartotaal && <td className="px-2 py-2 text-right font-semibold num" style={{ color: pctKleur(jaarGem) }}>{jaarGem == null ? '–' : `${procent(jaarGem)}%`}</td>}
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-1.5 text-xs text-muted">Percentages, afgerond. {periode.met_pw ? `Totaal = dagelijks werk ${periode.dw_gewicht}% + proefwerken ${100 - periode.dw_gewicht}%.` : 'DW = dagelijks werk.'}</p>
      </section>

      <section className="mb-6" aria-labelledby="r-vakcom">
        <h3 id="r-vakcom" className="mb-2 text-base font-semibold">Vakcommentaar</h3>
        {(() => {
          const lijst = rijen.filter(({ l }) => tekst(l.id) || (beheert && magVak(l.id)))
          if (!lijst.length) return <p className="text-sm text-muted">Geen commentaar.</p>
          return (
            <dl className="space-y-3">
              {lijst.map(({ l, vak }) => (
                <div key={l.id} className="break-inside-avoid">
                  <dt className="text-sm font-semibold">{vak?.naam}</dt>
                  <dd><CommentaarVeld periodeId={periode.id} leerlingId={leerling.id} lesgroepId={l.id} tekst={tekst(l.id)} mag={beheert && magVak(l.id)} /></dd>
                </div>
              ))}
            </dl>
          )
        })()}
      </section>

      <section className="mb-6 break-inside-avoid" aria-labelledby="r-titcom">
        <h3 id="r-titcom" className="mb-2 text-base font-semibold">Titulariscommentaar</h3>
        {tekst(null) || (beheert && ikTitularis)
          ? <CommentaarVeld periodeId={periode.id} leerlingId={leerling.id} lesgroepId={null} tekst={tekst(null)} mag={beheert && ikTitularis} />
          : <p className="text-sm text-muted">Geen commentaar.</p>}
      </section>

      <section className="break-inside-avoid" aria-labelledby="r-afw">
        <h3 id="r-afw" className="mb-2 text-base font-semibold">Afwezigheden</h3>
        <p className="mb-1 text-xs text-muted">In halve dagen, van {fmt(periode.van, 'd MMMM')} tot {fmt(periode.tot, 'd MMMM yyyy')}.</p>
        <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <li>Doktersattest: <b className="font-semibold num">{tel.doktersattest}</b></li>
          <li>Gewettigd: <b className="font-semibold num">{tel.gewettigd}</b></li>
          <li>Ongewettigd: <b className="font-semibold num">{tel.ongewettigd}</b></li>
          {tel.teWettigen > 0 && <li>Nog te wettigen: <b className="font-semibold num">{tel.teWettigen}</b></li>}
          <li>Te laat: <b className="font-semibold num">{tel.teLaat}</b></li>
        </ul>
      </section>
    </article>
  )
}

/** Commentaar op het rapport: gewone tekst voor lezers, bewerkbaar voor wie het mag (bewaart bij verlaten). */
function CommentaarVeld({ periodeId, leerlingId, lesgroepId, tekst, mag }: { periodeId: string; leerlingId: string; lesgroepId: string | null; tekst: string; mag: boolean }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const [status, setStatus] = useState('')
  if (!mag) return <p className="text-sm whitespace-pre-line">{tekst}</p>
  const bewaar = async (t: string) => {
    if (t.trim() === tekst) return
    setStatus('Bewaren…')
    try {
      check(await supabase.from('rapport_commentaar').upsert({ periode_id: periodeId, leerling_id: leerlingId, lesgroep_id: lesgroepId, tekst: t.trim(), updated_at: new Date().toISOString() }, { onConflict: 'periode_id,leerling_id,lesgroep_id' }))
      await qc.invalidateQueries({ queryKey: ['rapport_commentaar'] })
      setStatus('Bewaard')
      setTimeout(() => setStatus(''), 1500)
    } catch (e) { setStatus(''); meld((e as Error).message, true) }
  }
  return (
    <>
      <textarea key={`${leerlingId}-${lesgroepId}-${tekst}`} defaultValue={tekst} rows={2} maxLength={3000} onBlur={(e) => bewaar(e.target.value)}
        aria-label={lesgroepId ? 'Vakcommentaar' : 'Titulariscommentaar'} placeholder="Typ hier je commentaar…"
        className="w-full resize-y rounded-lg border border-dashed border-line bg-transparent px-2.5 py-2 text-sm focus:border-solid focus:border-bord focus:outline-none print:hidden" />
      <p className="hidden text-sm whitespace-pre-line print:block">{tekst}</p>
      <p role="status" aria-live="polite" className="h-4 text-xs text-muted print:hidden">{status}</p>
    </>
  )
}

