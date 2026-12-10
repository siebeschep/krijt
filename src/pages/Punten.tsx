import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Eye, EyeOff, FileText, GraduationCap, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEvaluaties, useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { Evaluatie, Rapportperiode } from '../lib/types'
import { afronden, cn, fmt, klasVolgorde, komma, naam, pctKleur, pctStatus, vandaag } from '../lib/utils'
import { huidigePeriode, inPeriode, procent, useLive, useRapportOpen, useRapportperiodes, vakResultaat } from '../lib/resultaten'
import { Invoer, Kaart, Keuze, Knop, Laden, Leeg, PaginaKop, PctBalk, Segment, Tekstvak, VakBlok, Veld, Venster, useMeld } from '../components/ui'
import { LesgroepOpties } from '../components/Rooster'
import { Verloop } from '../components/Verloop'

export function Punten() {
  const { beheert } = useMij()
  return beheert ? <PuntenIngeven /> : <ResultatenLeerling />
}

const soortNaam = (s?: string) => (s === 'PW' ? 'Proefwerk' : s === 'FO' ? 'Formatief (telt niet mee)' : 'Dagelijks werk')
const pctTekst = (p: number | null | undefined) => (p == null ? '–' : `${procent(p)}%`)

/** Keuzelijst met de rapportperiodes (+ heel het schooljaar). Waarde 'alles' = geen periode. */
function PeriodeKeuze({ periodes, waarde, kies, zonderAlles }: { periodes: Rapportperiode[]; waarde: string; kies: (id: string) => void; zonderAlles?: boolean }) {
  return (
    <Keuze value={waarde} onChange={(e) => kies(e.target.value)} className="!h-10 !w-auto max-w-full" aria-label="Periode">
      {periodes.map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}
      {!zonderAlles && <option value="alles">Heel het schooljaar</option>}
    </Keuze>
  )
}
function usePeriodeKeuze() {
  const periodes = useRapportperiodes()
  const [id, setId] = useState<string | null>(null)
  const lijst = periodes.data ?? []
  const gekozen = id ?? huidigePeriode(lijst)?.id ?? 'alles'
  const periode = lijst.find((p) => p.id === gekozen) ?? null
  return { periodes: lijst, id: gekozen, periode, kies: setId }
}

/* ═════════ Leerling / ouder ═════════ */
function ResultatenLeerling() {
  const { doel, basis, lesgroepIds, rol } = useMij()
  const evals = useEvaluaties(lesgroepIds)
  const { periodes, id: periodeId, periode, kies } = usePeriodeKeuze()
  const open = useRapportOpen()
  const [uit, setUit] = useState<string | null>(null)
  useLive(['evaluaties', 'scores', 'rapport_open'], ['evaluaties', 'rapport_open'])

  const perVak = useMemo(() => {
    if (!doel) return []
    const m = new Map<string, Evaluatie[]>()
    for (const e of evals.data ?? []) m.set(e.lesgroep_id, [...(m.get(e.lesgroep_id) ?? []), e])
    return [...m.entries()]
      .map(([lg, lijst]) => ({ lg, vak: basis.vakVan(lg), evals: lijst.filter((e) => inPeriode(e.datum, periode)).sort((a, b) => a.datum.localeCompare(b.datum)), r: vakResultaat(lijst, doel.id, periode) }))
      .filter((v) => v.evals.length)
      .sort((a, b) => (a.vak?.naam ?? '').localeCompare(b.vak?.naam ?? ''))
  }, [evals.data, doel, periode, basis])

  const metPct = perVak.filter((v) => v.r.totaal != null)
  const totaal = metPct.length ? metPct.reduce((a, v) => a + v.r.totaal!, 0) / metPct.length : null
  const tekorten = metPct.filter((v) => v.r.totaal! < 50).length
  const slechtste = [...metPct].sort((a, b) => a.r.totaal! - b.r.totaal!)[0]
  const rapportOpen = !!doel && (open.data ?? []).some((o) => o.klas_id === doel.klas_id)

  if (!doel) return <Leeg titel="Geen leerling gekozen" />
  return (
    <>
      <PaginaKop titel={rol === 'ouder' ? `Resultaten van ${doel.voornaam}` : 'Resultaten'} sub="Enkel evaluaties die je leerkracht al vrijgaf."
        acties={<>
          {periodes.length > 0 && <PeriodeKeuze periodes={periodes} waarde={periodeId} kies={kies} />}
          {rapportOpen && <Link to="/rapport" className="rounded-xl"><Knop variant="rand" tabIndex={-1}><FileText className="size-4" />Rapport</Knop></Link>}
        </>} />

      {evals.isLoading ? <Laden regels={6} /> : !perVak.length ? (
        <Kaart><Leeg icoon={<GraduationCap className="size-5" />} titel={evals.data?.length ? 'Geen punten in deze periode' : 'Nog geen punten'} tekst="Zodra een leerkracht punten vrijgeeft, verschijnen ze hier." /></Kaart>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2 rounded-2xl bg-bord p-5 text-bord-ink sm:col-span-1">
              <p className="text-sm opacity-80">Gemiddelde over {metPct.length} {metPct.length === 1 ? 'vak' : 'vakken'}</p>
              <p className="mt-1 text-[52px] leading-none font-semibold tracking-tight num">{procent(totaal)}<span className="text-2xl">%</span></p>
              <p className="mt-1 text-xs opacity-80">{periode ? periode.naam : 'Heel het schooljaar'}{periode?.met_pw ? ` · DW ${periode.dw_gewicht}% · PW ${100 - periode.dw_gewicht}%` : ''}</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-5">
              <p className="text-sm text-muted">Tekorten</p>
              <p className="mt-1 text-[40px] leading-none font-semibold num" style={{ color: tekorten ? 'var(--rood)' : 'var(--bord)' }}>{tekorten}</p>
              <p className="mt-1 text-xs text-muted">{tekorten ? 'Vakken onder 50%' : 'Geen enkel vak onder 50%'}</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-5">
              <p className="text-sm text-muted">Slechtste vak</p>
              <p className="mt-1 truncate text-xl font-semibold">{slechtste?.vak?.naam ?? '–'}</p>
              <p className="text-sm font-medium num" style={{ color: pctKleur(slechtste?.r.totaal) }}>{pctTekst(slechtste?.r.totaal)}</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            {perVak.map((v) => {
              const isOpen = uit === v.lg
              const metPw = v.r.pw != null
              const punten = v.evals.flatMap((e) => {
                const s = e.scores.find((x) => x.leerling_id === doel.id)?.score
                return s == null ? [] : [{ id: e.id, datum: e.datum, titel: e.titel, pct: (s / e.max_score) * 100, score: `${komma(s)} / ${komma(e.max_score, 1)}`, soort: e.soort ?? 'DW' }]
              })
              return (
                <div key={v.lg} className="border-b border-line last:border-0">
                  <button onClick={() => setUit(isOpen ? null : v.lg)} aria-expanded={isOpen} aria-controls={`vak-${v.lg}`} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/60 md:px-5">
                    <VakBlok vak={v.vak} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{v.vak?.naam}</p>
                      <div className="mt-1.5 max-w-xs"><PctBalk pct={v.r.totaal ?? 0} kleur={pctKleur(v.r.totaal)} /></div>
                      {metPw && <p className="mt-1 text-xs text-muted num">DW {pctTekst(v.r.dw)} · PW {pctTekst(v.r.pw)}</p>}
                    </div>
                    <span className="w-20 text-right">
                      <span className="block text-lg leading-tight font-semibold num">{pctTekst(v.r.totaal)}</span>
                      <span className="block text-[11px] font-semibold" style={{ color: pctKleur(v.r.totaal) }}>{pctStatus(v.r.totaal)}</span>
                    </span>
                    <ChevronDown className={cn('size-4 text-muted transition-transform', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <div id={`vak-${v.lg}`} className="bg-surface-2/40 px-4 pt-3 pb-3 md:px-5">
                      {punten.length > 0 && <Verloop punten={punten} totaal={v.r.totaal} label={`Verloop ${v.vak?.naam ?? ''}`} />}
                      <ul aria-label={`Evaluaties ${v.vak?.naam}`}>
                        {[...v.evals].reverse().map((e) => {
                          const s = e.scores.find((x) => x.leerling_id === doel.id)
                          const p = s?.score != null ? (s.score / e.max_score) * 100 : null
                          return (
                            <li key={e.id} className="border-b border-line/70 py-2.5 last:border-0">
                              <div className="flex items-center gap-3">
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-medium" title={e.titel}>{e.titel}</p>
                                  <p className="text-xs text-muted">{fmt(e.datum, 'd MMM yyyy')} · {soortNaam(e.soort)}</p>
                                </div>
                                <span className="text-right text-sm font-semibold whitespace-nowrap num">
                                  {s?.score == null ? 'Geen score' : `${komma(s.score)} / ${komma(e.max_score, 1)}`}
                                  {p != null && <span className="block text-[11px]" style={{ color: pctKleur(p) }}>{procent(p)}% · {pctStatus(p).toLowerCase()}</span>}
                                </span>
                              </div>
                              {(e.commentaar || s?.opmerking) && (
                                <div className="mt-1.5 space-y-1 text-sm">
                                  {e.commentaar && <p className="rounded-lg bg-surface px-2.5 py-1.5"><span className="text-xs font-medium text-muted">Voor de klas · </span>{e.commentaar}</p>}
                                  {s?.opmerking && <p className="rounded-lg border-l-2 border-bord bg-surface px-2.5 py-1.5"><span className="text-xs font-medium text-muted">Voor jou · </span>{s.opmerking}</p>}
                                </div>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}

/* ═════════ Leerkracht / directie ═════════ */
function ScoreCel({ evaluatie, leerlingId, leerlingNaam, waarde, opmerking, rij, kol, bewaar }: { evaluatie: Evaluatie; leerlingId: string; leerlingNaam: string; waarde: number | null; opmerking?: string | null; rij: number; kol: number; bewaar: (e: Evaluatie, l: string, v: string) => Promise<boolean> }) {
  const [v, setV] = useState(waarde == null ? '' : String(waarde).replace('.', ','))
  const [status, setStatus] = useState<'ok' | 'fout' | 'bezig' | null>(null)
  useEffect(() => { setV(waarde == null ? '' : String(waarde).replace('.', ',')) }, [waarde])
  const opslaan = async () => {
    const oud = waarde == null ? '' : String(waarde).replace('.', ',')
    if (v.trim() === oud) return
    setStatus('bezig')
    setStatus((await bewaar(evaluatie, leerlingId, v)) ? 'ok' : 'fout')
    setTimeout(() => setStatus((s) => (s === 'fout' ? s : null)), 1200)
  }
  const cel = (r: number, k: number) => document.querySelector<HTMLInputElement>(`[data-cel="${r}-${k}"]`)
  const ga = (dr: number, dk: number) => cel(rij + dr, kol + dk)?.focus()
  const laatsteRij = () => { let r = rij; while (cel(r + 1, kol)) r++; return r }
  const getal = Number(v.replace(',', '.'))
  const pct = v.trim() && !Number.isNaN(getal) ? (getal / evaluatie.max_score) * 100 : null
  return (
    <div className="relative">
      <input
        data-cel={`${rij}-${kol}`} value={v} inputMode="decimal" aria-label={`Score ${evaluatie.titel} voor ${leerlingNaam}, op ${komma(evaluatie.max_score)}`} aria-invalid={status === 'fout' || undefined}
        onChange={(e) => setV(e.target.value.replace(/[^0-9.,]/g, ''))}
        onBlur={opslaan} onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          // Tab: naar de volgende leerling (onder), Enter: naar de volgende toets (rechts)
          if (e.key === 'Tab' && !e.shiftKey) { const n = cel(rij + 1, kol) ?? cel(0, kol + 1); if (n) { e.preventDefault(); n.focus() } }
          if (e.key === 'Tab' && e.shiftKey) { const n = cel(rij - 1, kol) ?? (kol > 0 ? cel(laatsteRij(), kol - 1) : null); if (n) { e.preventDefault(); n.focus() } }
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (cel(rij, kol + 1) ?? cel(rij + 1, 0))?.focus() }
          if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); ga(0, -1) }
          if (e.key === 'ArrowDown') { e.preventDefault(); ga(1, 0) }
          if (e.key === 'ArrowUp') { e.preventDefault(); ga(-1, 0) }
          if (e.key === 'ArrowRight' && (e.currentTarget.selectionStart ?? 0) >= v.length) ga(0, 1)
          if (e.key === 'ArrowLeft' && (e.currentTarget.selectionStart ?? 0) === 0) ga(0, -1)
        }}
        className={cn('h-10 w-full rounded-lg border bg-transparent px-2 text-center font-medium num transition-colors focus:bg-surface focus:outline-none',
          status === 'fout' ? 'border-rood' : status === 'ok' ? 'border-bord' : 'border-transparent hover:border-line focus:border-bord')}
        style={{ color: pctKleur(pct) }}
      />
      {opmerking && <span className="pointer-events-none absolute top-1 right-1 size-1.5 rounded-full bg-bord" title="Heeft commentaar" aria-hidden />}
    </div>
  )
}

type EvalVorm = { id?: string; titel: string; max: string; datum: string; soort: 'DW' | 'PW' | 'FO'; commentaar: string }

function PuntenIngeven() {
  const { basis, lesgroepIds, rol, ik } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const mijn = useMemo(() => lesgroepIds
    .map((id) => basis.lesgroep.get(id)!)
    .filter((l) => l && (rol === 'admin' || basis.geeftLes(l.id, ik.id)))
    .sort((a, b) => klasVolgorde(basis.klas.get(a.klas_id)?.naam ?? '', basis.klas.get(b.klas_id)?.naam ?? '') || (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? '')), [lesgroepIds, basis, rol, ik.id])
  const [lgId, setLgId] = useState(() => {
    const q = new URLSearchParams(window.location.search).get('lesgroep')
    if (q && mijn.some((m) => m.id === q)) return q
    try { const s = localStorage.getItem('krijt-lesgroep'); if (s && mijn.some((m) => m.id === s)) return s } catch { /* */ }
    return mijn[0]?.id ?? ''
  })
  const evals = useEvaluaties(lgId ? [lgId] : [], 'grid')
  const { periodes, id: periodeId, periode, kies } = usePeriodeKeuze()
  const [tab, setTab] = useState<'punten' | 'rapport'>('punten')
  const [vorm, setVorm] = useState<EvalVorm | null>(null)
  const [commentaar, setCommentaar] = useState<Evaluatie | null>(null)
  const [opslaan, setOpslaan] = useState<{ soort: 'bezig' | 'ok' | 'fout'; tekst: string } | null>(null)
  const tabel = useRef<HTMLDivElement>(null)
  useLive(['evaluaties', 'scores'], ['evaluaties'])

  const lg = basis.lesgroep.get(lgId)
  const leerlingen = basis.profielen.filter((p) => p.rol === 'leerling' && p.klas_id === lg?.klas_id).sort((a, b) => naam(a).localeCompare(naam(b)))
  const alle = evals.data ?? []
  const kolommen = alle.filter((e) => inPeriode(e.datum, periode)).sort((a, b) => a.datum.localeCompare(b.datum))
  const metPw = periode ? periode.met_pw : kolommen.some((e) => e.soort === 'PW')

  const kiesLg = (id: string) => { setLgId(id); try { localStorage.setItem('krijt-lesgroep', id) } catch { /* */ } }
  const ververs = () => qc.invalidateQueries({ queryKey: ['evaluaties'] })

  const bewaar = async (e: Evaluatie, leerlingId: string, v: string) => {
    const t = v.trim().replace(',', '.')
    const getal = t === '' ? null : Number(t)
    const wie = naam(basis.profiel.get(leerlingId))
    if (getal != null && (Number.isNaN(getal) || getal < 0 || getal > e.max_score)) {
      setOpslaan({ soort: 'fout', tekst: `Niet bewaard: ${wie} – ${e.titel}. Een score moet tussen 0 en ${komma(e.max_score)} liggen.` })
      return false
    }
    setOpslaan({ soort: 'bezig', tekst: 'Bewaren…' })
    const oud = e.scores.find((s) => s.leerling_id === leerlingId)
    const res = await supabase.from('scores').upsert({ evaluatie_id: e.id, leerling_id: leerlingId, score: getal, opmerking: oud?.opmerking ?? null, updated_at: new Date().toISOString() })
    if (res.error) { setOpslaan({ soort: 'fout', tekst: `Niet bewaard: ${wie} – ${e.titel}. ${res.error.message}` }); return false }
    setOpslaan({ soort: 'ok', tekst: `Bewaard: ${wie} – ${e.titel}: ${getal == null ? 'leeg' : komma(getal)}` })
    qc.setQueryData<Evaluatie[]>(['evaluaties', 'grid', 1, lgId], (o) => o?.map((x) => x.id !== e.id ? x : {
      ...x, scores: [...x.scores.filter((s) => s.leerling_id !== leerlingId), { evaluatie_id: e.id, leerling_id: leerlingId, score: getal, opmerking: oud?.opmerking ?? null }],
    }))
    qc.invalidateQueries({ queryKey: ['evaluaties', 'alle'] })
    return true
  }
  const publiceer = async (e: Evaluatie) => {
    try {
      check(await supabase.from('evaluaties').update({ gepubliceerd: !e.gepubliceerd }).eq('id', e.id))
      await ververs()
      meld(e.gepubliceerd ? 'Verborgen voor leerlingen en ouders' : 'Zichtbaar voor leerlingen en ouders')
    } catch (err) { meld((err as Error).message, true) }
  }
  const nieuweEval = () => setVorm({ titel: '', max: '20', datum: vandaag(), soort: periode?.met_pw && vandaag() > periode.tot ? 'PW' : 'DW', commentaar: '' })

  if (!mijn.length) return <><PaginaKop titel="Resultaten" /><Kaart><Leeg titel="Je geeft nog geen vakken" tekst="De directie koppelt je aan je klassen en vakken." /></Kaart></>

  const res = (lid: string) => vakResultaat(alle, lid, periode)
  const gem = (l: (number | null)[]) => { const x = l.filter((v): v is number => v != null); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null }
  const resultaten = leerlingen.map((l) => res(l.id))

  return (
    <>
      <PaginaKop titel="Resultaten" sub={tab === 'punten' ? 'Typ een score; ze wordt meteen bewaard. Tab gaat naar de volgende leerling, Enter naar de volgende toets.' : 'Commentaar per leerling voor het rapport. Wordt bewaard zodra je het vak verlaat.'}
        acties={<>
          <Link to="/rapport" className="rounded-xl"><Knop variant="rand" tabIndex={-1}><FileText className="size-4" />Rapporten</Knop></Link>
          {tab === 'punten' && <Knop onClick={nieuweEval}><Plus className="size-4" />Evaluatie</Knop>}
        </>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Keuze value={lgId} onChange={(e) => kiesLg(e.target.value)} className="!h-10 !w-auto max-w-full" aria-label="Vak en klas">
          <LesgroepOpties lesgroepen={mijn} />
        </Keuze>
        {periodes.length > 0 && <PeriodeKeuze periodes={periodes} waarde={periodeId} kies={kies} zonderAlles={tab === 'rapport'} />}
        <Segment<'punten' | 'rapport'> label="Weergave" waarde={tab} kies={(t) => { if (t === 'rapport' && !periode && periodes[0]) kies(huidigePeriode(periodes)!.id); setTab(t) }} opties={[{ w: 'punten', label: 'Punten' }, { w: 'rapport', label: 'Rapportcommentaar' }]} />
      </div>

      {tab === 'rapport' ? (periode && lg ? <RapportCommentaar lesgroepId={lg.id} periode={periode} leerlingen={leerlingen} resultaten={resultaten} /> : <Laden regels={4} />) :
      evals.isLoading ? <Laden regels={6} /> : !kolommen.length ? (
        <Kaart><Leeg icoon={<GraduationCap className="size-5" />} titel={alle.length ? 'Geen evaluaties in deze periode' : 'Nog geen evaluaties'} tekst="Maak een evaluatie aan en vul de punten in." actie={<Knop onClick={nieuweEval}><Plus className="size-4" />Evaluatie</Knop>} /></Kaart>
      ) : (
        <>
        <div role="status" aria-live="polite" className={cn('mb-2 min-h-10 rounded-xl px-3 py-2 text-sm', !opslaan ? 'text-muted' : opslaan.soort === 'fout' ? 'bg-rood-soft font-medium text-rood' : opslaan.soort === 'ok' ? 'bg-bord-soft text-bord' : 'text-muted')}>
          {opslaan?.tekst ?? `Kies een vakje om een score in te geven. Verborgen evaluaties zien leerlingen en ouders nog niet.${metPw ? ` Totaal: dagelijks werk ${periode?.dw_gewicht ?? 40}%, proefwerken ${100 - (periode?.dw_gewicht ?? 40)}%.` : ''}`}
        </div>
        <div ref={tabel} className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line align-bottom">
                <th scope="col" className="sticky left-0 z-10 min-w-40 bg-surface px-4 py-3 text-left font-medium text-muted">Leerling</th>
                {kolommen.map((e) => {
                  const n = e.scores.filter((s) => s.opmerking).length
                  return (
                    <th key={e.id} scope="col" className={cn('min-w-32 border-l border-line px-2 py-2 text-center font-normal', !e.gepubliceerd && 'bg-surface-2/60')}>
                      <p className="line-clamp-2 text-[13px] leading-tight font-semibold" title={e.titel}>{e.titel}</p>
                      <p className="mt-0.5 text-[11px] text-muted num">
                        <span className={cn('mr-1 rounded px-1 py-px text-[10px] font-semibold', e.soort === 'PW' ? 'bg-ink text-surface' : e.soort === 'FO' ? 'border border-dashed border-muted text-muted' : 'bg-surface-2 text-muted')} title={soortNaam(e.soort)}>{e.soort ?? 'DW'}</span>
                        /{komma(e.max_score, 1)} · {fmt(e.datum, 'd MMM')}
                      </p>
                      <div className="mt-1.5 flex justify-center gap-1">
                        <button onClick={() => publiceer(e)} className={cn('inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold', e.gepubliceerd ? 'bg-bord-soft text-bord' : 'bg-surface-2 text-muted')}
                          title={e.gepubliceerd ? 'Zichtbaar voor leerlingen – kies om te verbergen' : 'Verborgen – kies om zichtbaar te maken'}>
                          {e.gepubliceerd ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}{e.gepubliceerd ? 'Zichtbaar' : 'Verborgen'}<span className="sr-only"> voor leerlingen. Klik om te {e.gepubliceerd ? 'verbergen' : 'tonen'}.</span>
                        </button>
                        <button onClick={() => setCommentaar(e)} className={cn('relative inline-flex size-7 items-center justify-center rounded-md hover:bg-surface-2', n || e.commentaar ? 'text-bord' : 'text-muted')} aria-label={`Commentaar bij ${e.titel}${n ? ` (${n} leerlingen)` : ''}`} title="Commentaar">
                          <MessageSquare className="size-3.5" />{n > 0 && <span className="absolute -top-1 -right-1 min-w-4 rounded-full bg-bord px-1 text-[9px] leading-4 font-semibold text-bord-ink">{n}</span>}
                        </button>
                        <button onClick={() => setVorm({ id: e.id, titel: e.titel, max: String(e.max_score).replace('.', ','), datum: e.datum, soort: e.soort ?? 'DW', commentaar: e.commentaar ?? '' })} className="inline-flex size-7 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink" aria-label={`${e.titel} bewerken`} title="Bewerken"><Pencil className="size-3.5" /></button>
                      </div>
                    </th>
                  )
                })}
                {metPw && <><th className="min-w-16 border-l border-line px-2 py-3 text-right font-medium text-muted" title="Dagelijks werk">DW</th><th className="min-w-16 px-2 py-3 text-right font-medium text-muted" title="Proefwerken">PW</th></>}
                <th className="min-w-20 border-l border-line px-3 py-3 text-right font-medium text-muted">Totaal</th>
              </tr>
            </thead>
            <tbody>
              {leerlingen.map((l, r) => {
                const t = resultaten[r]
                return (
                  <tr key={l.id} className="border-b border-line last:border-0 hover:bg-surface-2/40">
                    <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-1 text-left font-medium whitespace-nowrap">{naam(l)}</th>
                    {kolommen.map((e, k) => {
                      const s = e.scores.find((x) => x.leerling_id === l.id)
                      return (
                        <td key={e.id} className="border-l border-line p-1">
                          <ScoreCel evaluatie={e} leerlingId={l.id} leerlingNaam={naam(l)} waarde={s?.score ?? null} opmerking={s?.opmerking} rij={r} kol={k} bewaar={bewaar} />
                        </td>
                      )
                    })}
                    {metPw && <><td className="border-l border-line px-2 text-right text-muted num">{pctTekst(t.dw)}</td><td className="px-2 text-right text-muted num">{pctTekst(t.pw)}</td></>}
                    <td className="border-l border-line px-3 text-right font-semibold num" style={{ color: pctKleur(t.totaal) }}>{pctTekst(t.totaal)}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line bg-surface-2/50 text-muted">
                <td className="sticky left-0 z-10 bg-surface-2 px-4 py-2.5 text-xs font-semibold">Klasgemiddelde</td>
                {kolommen.map((e) => {
                  const sc = e.scores.filter((s) => s.score != null && leerlingen.some((l) => l.id === s.leerling_id)).map((s) => s.score!)
                  const g = sc.length ? sc.reduce((a, b) => a + b, 0) / sc.length : null
                  return <td key={e.id} className="border-l border-line px-2 text-center text-xs font-semibold num">{g == null ? '–' : `${komma(afronden(g))} · ${sc.length}/${leerlingen.length}`}</td>
                })}
                {metPw && <><td className="border-l border-line px-2 text-right text-xs font-semibold num">{pctTekst(gem(resultaten.map((x) => x.dw)))}</td><td className="px-2 text-right text-xs font-semibold num">{pctTekst(gem(resultaten.map((x) => x.pw)))}</td></>}
                <td className="border-l border-line px-3 text-right text-xs font-semibold num" style={{ color: pctKleur(gem(resultaten.map((x) => x.totaal))) }}>{pctTekst(gem(resultaten.map((x) => x.totaal)))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        </>
      )}

      {vorm && <EvaluatieVenster vorm={vorm} lesgroepId={lgId} evaluatie={alle.find((e) => e.id === vorm.id)} sluit={() => setVorm(null)}
        klaar={async (nieuw) => { await ververs(); if (nieuw) setTimeout(() => tabel.current?.scrollTo({ left: tabel.current.scrollWidth, behavior: 'smooth' }), 300) }} />}
      {commentaar && <CommentaarVenster evaluatie={alle.find((e) => e.id === commentaar.id) ?? commentaar} leerlingen={leerlingen} sluit={() => setCommentaar(null)} klaar={ververs} />}
    </>
  )
}

/* ───── Evaluatie maken of bewerken ───── */
function EvaluatieVenster({ vorm, lesgroepId, evaluatie, sluit, klaar }: { vorm: EvalVorm; lesgroepId: string; evaluatie?: Evaluatie; sluit: () => void; klaar: (nieuw: boolean) => Promise<void> }) {
  const meld = useMeld()
  const [f, setF] = useState(vorm)
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const [wis, setWis] = useState(false)
  const maxGegeven = Math.max(0, ...(evaluatie?.scores ?? []).map((s) => s.score ?? 0))

  const bewaar = async () => {
    const max = Number(f.max.replace(',', '.'))
    if (!f.titel.trim()) return setFout('Geef de evaluatie een titel.')
    if (!(max > 0)) return setFout('Het maximum moet groter zijn dan 0.')
    if (max < maxGegeven) return setFout(`Er staat al een score van ${komma(maxGegeven)}. Het maximum kan niet lager.`)
    setFout('')
    setBezig(true)
    try {
      const rij = { titel: f.titel.trim(), max_score: max, datum: f.datum, soort: f.soort, periode: f.soort, commentaar: f.commentaar.trim() || null }
      if (f.id) check(await supabase.from('evaluaties').update(rij).eq('id', f.id))
      else check(await supabase.from('evaluaties').insert({ ...rij, lesgroep_id: lesgroepId, gepubliceerd: false }))
      await klaar(!f.id)
      meld(f.id ? 'Evaluatie aangepast' : 'Evaluatie toegevoegd. Vul de punten in en maak ze zichtbaar wanneer je klaar bent.')
      sluit()
    } catch (err) { setFout((err as Error).message) } finally { setBezig(false) }
  }
  const verwijder = async () => {
    try { check(await supabase.from('evaluaties').delete().eq('id', f.id!)); await klaar(false); meld('Evaluatie verwijderd'); sluit() } catch (err) { meld((err as Error).message, true) }
  }

  if (wis) return (
    <Venster open sluit={() => setWis(false)} titel="Evaluatie verwijderen?"
      voet={<><Knop variant="rand" onClick={() => setWis(false)}>Annuleren</Knop><Knop variant="gevaar" onClick={verwijder}>Verwijderen</Knop></>}>
      <p>“{f.titel}” en alle punten erin worden definitief verwijderd.</p>
    </Venster>
  )
  return (
    <Venster open sluit={sluit} titel={f.id ? 'Evaluatie bewerken' : 'Nieuwe evaluatie'}
      voet={<>
        {f.id && <Knop variant="rand" className="mr-auto text-rood" onClick={() => setWis(true)}><Trash2 className="size-4" />Verwijderen</Knop>}
        <Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop bezig={bezig} onClick={bewaar}>{f.id ? 'Bewaren' : 'Aanmaken'}</Knop>
      </>}>
      <form onSubmit={(e) => { e.preventDefault(); bewaar() }} className="space-y-4">
        <Veld label="Titel" verplicht fout={fout}><Invoer value={f.titel} onChange={(e) => setF({ ...f, titel: e.target.value })} placeholder="Bv. Toets hoofdstuk 5" autoFocus={!f.id} /></Veld>
        <div>
          <Segment<'DW' | 'PW' | 'FO'> label="Soort evaluatie" waarde={f.soort} kies={(s) => setF({ ...f, soort: s })} opties={[{ w: 'DW', label: 'Dagelijks werk' }, { w: 'PW', label: 'Proefwerk' }, { w: 'FO', label: 'Formatief' }]} />
          {f.soort === 'FO' && <p className="mt-1.5 text-sm text-muted">Formatief: leerlingen zien de punten bij hun resultaten, maar ze tellen niet mee voor het totaal of het rapport.</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Op"><Invoer inputMode="decimal" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value.replace(/[^0-9.,]/g, '') })} /></Veld>
          <Veld label="Datum"><Invoer type="date" value={f.datum} onChange={(e) => setF({ ...f, datum: e.target.value })} /></Veld>
        </div>
        <Veld label="Commentaar voor de hele klas (optioneel)" hint="Leerlingen en ouders zien dit bij de evaluatie. Commentaar per leerling geef je via het tekstballonnetje.">
          <Tekstvak value={f.commentaar} onChange={(e) => setF({ ...f, commentaar: e.target.value })} maxLength={1000} className="min-h-20" />
        </Veld>
        {!f.id && <p className="text-sm text-muted">Nieuwe evaluaties zijn verborgen tot je ze zichtbaar maakt.</p>}
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}

/* ───── Commentaar bij een evaluatie: hele klas, enkele leerlingen of per leerling ───── */
function CommentaarVenster({ evaluatie, leerlingen, sluit, klaar }: { evaluatie: Evaluatie; leerlingen: { id: string; voornaam: string; achternaam: string }[]; sluit: () => void; klaar: () => Promise<unknown> }) {
  const meld = useMeld()
  const begin = useMemo(() => Object.fromEntries(leerlingen.map((l) => [l.id, evaluatie.scores.find((s) => s.leerling_id === l.id)?.opmerking ?? ''])), [evaluatie, leerlingen])
  const [klas, setKlas] = useState(evaluatie.commentaar ?? '')
  const [per, setPer] = useState<Record<string, string>>(begin)
  const [kies, setKies] = useState<Set<string>>(new Set())
  const [zelfde, setZelfde] = useState('')
  const [bezig, setBezig] = useState(false)
  const alleGekozen = kies.size === leerlingen.length && leerlingen.length > 0

  const bewaar = async () => {
    setBezig(true)
    try {
      if ((evaluatie.commentaar ?? '') !== klas.trim()) check(await supabase.from('evaluaties').update({ commentaar: klas.trim() || null }).eq('id', evaluatie.id))
      const gewijzigd = leerlingen.filter((l) => (per[l.id] ?? '').trim() !== (begin[l.id] ?? ''))
      if (gewijzigd.length) check(await supabase.from('scores').upsert(gewijzigd.map((l) => ({
        evaluatie_id: evaluatie.id, leerling_id: l.id, score: evaluatie.scores.find((s) => s.leerling_id === l.id)?.score ?? null, opmerking: per[l.id].trim() || null, updated_at: new Date().toISOString(),
      }))))
      await klaar()
      meld('Commentaar bewaard')
      sluit()
    } catch (err) { meld((err as Error).message, true) } finally { setBezig(false) }
  }

  return (
    <Venster open sluit={sluit} breed titel={`Commentaar · ${evaluatie.titel}`}
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop bezig={bezig} onClick={bewaar}>Bewaren</Knop></>}>
      <div className="space-y-5">
        <Veld label="Voor de hele klas" hint="Optioneel. Iedereen ziet dit bij de evaluatie.">
          <Tekstvak value={klas} onChange={(e) => setKlas(e.target.value)} maxLength={1000} className="min-h-16" placeholder="Bv. Let op de eenheden bij vraag 3." />
        </Veld>
        <div>
          <p className="mb-1 text-sm font-medium">Per leerling</p>
          <p className="mb-2 text-sm text-muted">Enkel de leerling (en de ouders) ziet dit. Laat leeg als er niets te zeggen is.</p>
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-surface-2/60 p-2">
            <Invoer value={zelfde} onChange={(e) => setZelfde(e.target.value)} placeholder="Zelfde commentaar voor de aangevinkte leerlingen" className="!h-10 min-w-48 flex-1" aria-label="Zelfde commentaar voor de aangevinkte leerlingen" />
            <Knop variant="rand" klein disabled={!kies.size || !zelfde.trim()} onClick={() => { setPer((p) => ({ ...p, ...Object.fromEntries([...kies].map((id) => [id, zelfde.trim()])) })); setZelfde('') }}>
              Invullen bij {kies.size || '…'}
            </Knop>
          </div>
          <ul className="divide-y divide-line rounded-xl border border-line">
            <li className="flex items-center gap-3 px-3 py-2">
              <input type="checkbox" className="size-4 accent-[var(--bord)]" checked={alleGekozen} onChange={() => setKies(alleGekozen ? new Set() : new Set(leerlingen.map((l) => l.id)))} aria-label="Alle leerlingen aanvinken" />
              <span className="text-sm font-medium text-muted">Alle leerlingen</span>
            </li>
            {leerlingen.map((l) => {
              const s = evaluatie.scores.find((x) => x.leerling_id === l.id)?.score
              return (
                <li key={l.id} className="flex items-start gap-3 px-3 py-2">
                  <input type="checkbox" className="mt-2.5 size-4 accent-[var(--bord)]" checked={kies.has(l.id)} onChange={() => setKies((k) => { const n = new Set(k); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); return n })} aria-label={`${naam(l)} aanvinken`} />
                  <div className="w-36 shrink-0 pt-2">
                    <p className="truncate text-sm font-medium">{naam(l)}</p>
                    <p className="text-xs text-muted num">{s == null ? 'geen score' : `${komma(s)} / ${komma(evaluatie.max_score, 1)}`}</p>
                  </div>
                  <textarea value={per[l.id] ?? ''} onChange={(e) => setPer({ ...per, [l.id]: e.target.value })} rows={1} maxLength={1000} aria-label={`Commentaar voor ${naam(l)}`}
                    className="min-h-10 flex-1 resize-y rounded-lg border border-line bg-surface px-2.5 py-2 text-sm focus:border-bord focus:outline-none" />
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </Venster>
  )
}

/* ───── Rapportcommentaar per leerling voor dit vak ───── */
function RapportCommentaar({ lesgroepId, periode, leerlingen, resultaten }: { lesgroepId: string; periode: Rapportperiode; leerlingen: { id: string; voornaam: string; achternaam: string }[]; resultaten: ReturnType<typeof vakResultaat>[] }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const sleutel = ['rapport_commentaar', periode.id, lesgroepId]
  const lijst = useQuery({
    queryKey: sleutel,
    queryFn: async () => check(await supabase.from('rapport_commentaar').select('leerling_id,tekst').eq('periode_id', periode.id).eq('lesgroep_id', lesgroepId)) as { leerling_id: string; tekst: string }[],
  })
  const [kies, setKies] = useState<Set<string>>(new Set())
  const [zelfde, setZelfde] = useState('')
  const [status, setStatus] = useState('')
  const tekst = (id: string) => lijst.data?.find((x) => x.leerling_id === id)?.tekst ?? ''

  const bewaar = async (ids: string[], t: string) => {
    try {
      check(await supabase.from('rapport_commentaar').upsert(ids.map((id) => ({ periode_id: periode.id, leerling_id: id, lesgroep_id: lesgroepId, tekst: t.trim(), updated_at: new Date().toISOString() })), { onConflict: 'periode_id,leerling_id,lesgroep_id' }))
      await qc.invalidateQueries({ queryKey: ['rapport_commentaar'] })
      setStatus(ids.length === 1 ? `Bewaard: ${naam(leerlingen.find((l) => l.id === ids[0]))}` : `Bewaard voor ${ids.length} leerlingen`)
    } catch (err) { meld((err as Error).message, true) }
  }
  const alleGekozen = kies.size === leerlingen.length && leerlingen.length > 0

  if (lijst.isLoading) return <Laden regels={5} />
  return (
    <Kaart titel={`Vakcommentaar · ${periode.naam}`}>
      <p role="status" aria-live="polite" className="mb-3 min-h-5 text-sm text-muted">{status || 'Dit verschijnt op het rapport bij dit vak.'}</p>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-surface-2/60 p-2">
        <Invoer value={zelfde} onChange={(e) => setZelfde(e.target.value)} placeholder="Zelfde commentaar voor de aangevinkte leerlingen" className="!h-10 min-w-48 flex-1" aria-label="Zelfde rapportcommentaar voor de aangevinkte leerlingen" />
        <Knop variant="rand" klein disabled={!kies.size || !zelfde.trim()} onClick={async () => { await bewaar([...kies], zelfde); setZelfde('') }}>Bewaren bij {kies.size || '…'}</Knop>
      </div>
      <ul className="divide-y divide-line rounded-xl border border-line">
        <li className="flex items-center gap-3 px-3 py-2">
          <input type="checkbox" className="size-4 accent-[var(--bord)]" checked={alleGekozen} onChange={() => setKies(alleGekozen ? new Set() : new Set(leerlingen.map((l) => l.id)))} aria-label="Alle leerlingen aanvinken" />
          <span className="text-sm font-medium text-muted">Alle leerlingen</span>
        </li>
        {leerlingen.map((l, i) => {
          const r = resultaten[i]
          return (
            <li key={l.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2 sm:flex-nowrap">
              <input type="checkbox" className="mt-2.5 size-4 accent-[var(--bord)]" checked={kies.has(l.id)} onChange={() => setKies((k) => { const n = new Set(k); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); return n })} aria-label={`${naam(l)} aanvinken`} />
              <div className="w-40 shrink-0 pt-1.5">
                <p className="truncate text-sm font-medium">{naam(l)}</p>
                <p className="text-xs text-muted num">{periode.met_pw ? `DW ${pctTekst(r.dw)} · PW ${pctTekst(r.pw)} · ` : ''}<b className="font-semibold" style={{ color: pctKleur(r.totaal) }}>{pctTekst(r.totaal)}</b></p>
              </div>
              <textarea key={`${l.id}-${tekst(l.id)}`} defaultValue={tekst(l.id)} rows={2} maxLength={3000} aria-label={`Rapportcommentaar voor ${naam(l)}`}
                onBlur={(e) => { if (e.target.value.trim() !== tekst(l.id)) bewaar([l.id], e.target.value) }}
                className="min-h-14 w-full flex-1 resize-y rounded-lg border border-line bg-surface px-2.5 py-2 text-sm focus:border-bord focus:outline-none sm:w-auto" />
            </li>
          )
        })}
      </ul>
    </Kaart>
  )
}
