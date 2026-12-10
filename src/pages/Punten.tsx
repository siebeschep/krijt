import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Eye, EyeOff, GraduationCap, Plus, Trash2 } from 'lucide-react'
import { useEvaluaties, useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { Evaluatie } from '../lib/types'
import { afronden, cn, fmt, klasVolgorde, komma, naam, pctKleur, pctStatus, vandaag } from '../lib/utils'
import { Invoer, Kaart, Keuze, Knop, Laden, Leeg, PaginaKop, PctBalk, Segment, VakBlok, Veld, Venster, useMeld } from '../components/ui'
import { LesgroepOpties } from '../components/Rooster'

export function Punten() {
  const { beheert } = useMij()
  return beheert ? <PuntenIngeven /> : <Rapport />
}

/* ═════════ Leerling / ouder ═════════ */
function Sparkline({ waarden }: { waarden: number[] }) {
  if (waarden.length < 2) return <span className="hidden w-14 shrink-0 sm:block" />
  const w = 56, h = 20
  const pts = waarden.map((v, i) => `${(i / (waarden.length - 1)) * w},${h - (Math.max(0, Math.min(100, v)) / 100) * h}`).join(' ')
  return (
    <svg width={w} height={h} className="hidden shrink-0 sm:block" aria-hidden>
      <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="var(--line)" strokeDasharray="2 3" />
      <polyline points={pts} fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

function Rapport() {
  const { doel, basis, lesgroepIds, rol } = useMij()
  const evals = useEvaluaties(lesgroepIds)
  const [periode, setPeriode] = useState('alles')
  const [open, setOpen] = useState<string | null>(null)

  const periodes = useMemo(() => [...new Set((evals.data ?? []).map((e) => e.periode))].sort(), [evals.data])
  const perVak = useMemo(() => {
    if (!doel) return []
    const m = new Map<string, { evals: (Evaluatie & { mijn: number | null })[]; som: number; max: number }>()
    for (const e of evals.data ?? []) {
      if (periode !== 'alles' && e.periode !== periode) continue
      const s = e.scores.find((x) => x.leerling_id === doel.id)
      const r = m.get(e.lesgroep_id) ?? { evals: [], som: 0, max: 0 }
      r.evals.push({ ...e, mijn: s?.score ?? null })
      if (s?.score != null) { r.som += s.score; r.max += e.max_score }
      m.set(e.lesgroep_id, r)
    }
    return [...m.entries()]
      .map(([lg, r]) => ({ lg, vak: basis.vakVan(lg), ...r, pct: r.max ? (r.som / r.max) * 100 : null }))
      .sort((a, b) => (a.vak?.naam ?? '').localeCompare(b.vak?.naam ?? ''))
  }, [evals.data, doel, periode, basis])

  const metPct = perVak.filter((v) => v.pct != null)
  const totaal = metPct.length ? metPct.reduce((a, v) => a + v.pct!, 0) / metPct.length : null
  const tekorten = metPct.filter((v) => v.pct! < 50).length
  const beste = [...metPct].sort((a, b) => b.pct! - a.pct!)[0]

  if (!doel) return <Leeg titel="Geen leerling gekozen" />
  return (
    <>
      <PaginaKop titel={rol === 'ouder' ? `Resultaten van ${doel.voornaam}` : 'Resultaten'} sub="Enkel evaluaties die je leerkracht al vrijgaf."
        acties={periodes.length > 1 && <Segment waarde={periode} kies={setPeriode} opties={[{ w: 'alles', label: 'Alles' }, ...periodes.map((p) => ({ w: p, label: p }))]} />} />

      {evals.isLoading ? <Laden regels={6} /> : !perVak.length ? (
        <Kaart><Leeg icoon={<GraduationCap className="size-5" />} titel="Nog geen punten" tekst="Zodra een leerkracht punten vrijgeeft, verschijnen ze hier." /></Kaart>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2 rounded-2xl bg-bord p-5 text-bord-ink sm:col-span-1">
              <p className="text-sm opacity-80">Gemiddelde over {metPct.length} vakken</p>
              <p className="mt-1 text-[52px] leading-none font-semibold tracking-tight num">{komma(totaal)}<span className="text-2xl">%</span></p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-5">
              <p className="text-sm text-muted">Tekorten</p>
              <p className="mt-1 text-[40px] leading-none font-semibold num" style={{ color: tekorten ? 'var(--rood)' : 'var(--bord)' }}>{tekorten}</p>
              <p className="mt-1 text-xs text-muted">{tekorten ? 'Vakken onder 50%' : 'Geen enkel vak onder 50%'}</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-5">
              <p className="text-sm text-muted">Sterkste vak</p>
              <p className="mt-1 truncate text-xl font-semibold">{beste?.vak?.naam ?? '–'}</p>
              <p className="text-sm font-medium num" style={{ color: 'var(--bord)' }}>{komma(beste?.pct)}%</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            {perVak.map((v) => {
              const isOpen = open === v.lg
              const reeks = [...v.evals].filter((e) => e.mijn != null).sort((a, b) => a.datum.localeCompare(b.datum)).map((e) => (e.mijn! / e.max_score) * 100)
              return (
                <div key={v.lg} className="border-b border-line last:border-0">
                  <button onClick={() => setOpen(isOpen ? null : v.lg)} aria-expanded={isOpen} aria-controls={`vak-${v.lg}`} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/60 md:px-5">
                    <VakBlok vak={v.vak} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{v.vak?.naam}</p>
                      <div className="mt-1.5 max-w-xs"><PctBalk pct={v.pct ?? 0} kleur={pctKleur(v.pct)} /></div>
                    </div>
                    <Sparkline waarden={reeks} />
                    <span className="w-20 text-right">
                      <span className="block text-lg leading-tight font-semibold num" style={{ color: pctKleur(v.pct) }}>{v.pct == null ? '–' : `${komma(v.pct)}%`}</span>
                      <span className="block text-[11px] font-semibold" style={{ color: pctKleur(v.pct) }}>{pctStatus(v.pct)}</span>
                    </span>
                    <ChevronDown className={cn('size-4 text-muted transition-transform', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <ul id={`vak-${v.lg}`} className="bg-surface-2/40 px-4 pb-3 md:px-5" aria-label={`Evaluaties ${v.vak?.naam}`}>
                      {v.evals.map((e) => {
                        const p = e.mijn != null ? (e.mijn / e.max_score) * 100 : null
                        const s = e.scores.find((x) => x.leerling_id === doel.id)
                        return (
                          <li key={e.id} className="flex items-center gap-3 border-b border-line/70 py-2.5 last:border-0">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium" title={e.titel}>{e.titel}</p>
                              <p className="text-xs text-muted">{fmt(e.datum, 'd MMM yyyy')} · {e.periode === 'DW1' || e.periode.startsWith('DW') ? 'Dagelijks werk' : e.periode.startsWith('EX') ? 'Examen' : e.periode} ({e.periode}){s?.opmerking ? ` · “${s.opmerking}”` : ''}</p>
                            </div>
                            <span className="text-right text-sm font-semibold whitespace-nowrap num" style={{ color: pctKleur(p) }}>
                              {e.mijn == null ? 'Geen score' : `${komma(e.mijn)} / ${komma(e.max_score, 0)}`}
                              {p != null && <span className="block text-[11px]">{komma(p, 0)}% · {pctStatus(p).toLowerCase()}</span>}
                            </span>
                          </li>
                        )
                      })}
                      <li className="pt-2 text-xs text-muted num">Totaal: {komma(v.som)} / {komma(v.max)}</li>
                    </ul>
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
function ScoreCel({ evaluatie, leerlingId, leerlingNaam, waarde, rij, kol, bewaar }: { evaluatie: Evaluatie; leerlingId: string; leerlingNaam: string; waarde: number | null; rij: number; kol: number; bewaar: (e: Evaluatie, l: string, v: string) => Promise<boolean> }) {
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
  )
}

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
  const [periode, setPeriode] = useState('alles')
  const [nieuw, setNieuw] = useState(false)
  const [wis, setWis] = useState<Evaluatie | null>(null)
  const [f, setF] = useState({ titel: '', max: '20', periode: 'DW1', datum: vandaag() })
  const [opslaan, setOpslaan] = useState<{ soort: 'bezig' | 'ok' | 'fout'; tekst: string } | null>(null)
  const [nieuwFout, setNieuwFout] = useState('')
  const tabel = useRef<HTMLDivElement>(null)

  const lg = basis.lesgroep.get(lgId)
  const leerlingen = basis.profielen.filter((p) => p.rol === 'leerling' && p.klas_id === lg?.klas_id)
  const periodes = [...new Set((evals.data ?? []).map((e) => e.periode))].sort()
  const kolommen = (evals.data ?? []).filter((e) => periode === 'alles' || e.periode === periode).sort((a, b) => a.datum.localeCompare(b.datum))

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
    const res = await supabase.from('scores').upsert({ evaluatie_id: e.id, leerling_id: leerlingId, score: getal, updated_at: new Date().toISOString() })
    if (res.error) { setOpslaan({ soort: 'fout', tekst: `Niet bewaard: ${wie} – ${e.titel}. ${res.error.message}` }); return false }
    setOpslaan({ soort: 'ok', tekst: `Bewaard: ${wie} – ${e.titel}: ${getal == null ? 'leeg' : komma(getal)}` })
    qc.setQueryData<Evaluatie[]>(['evaluaties', 'grid', 1, lgId], (oud) => oud?.map((x) => x.id !== e.id ? x : {
      ...x, scores: [...x.scores.filter((s) => s.leerling_id !== leerlingId), { evaluatie_id: e.id, leerling_id: leerlingId, score: getal, opmerking: null }],
    }))
    qc.invalidateQueries({ queryKey: ['evaluaties', 'alle'] })
    return true
  }

  const maak = async () => {
    const max = Number(f.max.replace(',', '.'))
    if (!f.titel.trim()) return setNieuwFout('Geef de evaluatie een titel.')
    if (!(max > 0)) return setNieuwFout('Het maximum moet groter zijn dan 0.')
    setNieuwFout('')
    try {
      check(await supabase.from('evaluaties').insert({ lesgroep_id: lgId, titel: f.titel.trim(), max_score: max, periode: f.periode.trim() || 'DW1', datum: f.datum, gepubliceerd: false }))
      await ververs()
      setNieuw(false)
      setF({ ...f, titel: '' })
      meld('Evaluatie toegevoegd. Vul de punten in en maak ze zichtbaar wanneer je klaar bent.')
      setTimeout(() => tabel.current?.scrollTo({ left: tabel.current.scrollWidth, behavior: 'smooth' }), 300)
    } catch (err) { meld((err as Error).message, true) }
  }
  const publiceer = async (e: Evaluatie) => {
    try {
      check(await supabase.from('evaluaties').update({ gepubliceerd: !e.gepubliceerd }).eq('id', e.id))
      await ververs()
      meld(e.gepubliceerd ? 'Verborgen voor leerlingen en ouders' : 'Zichtbaar voor leerlingen en ouders')
    } catch (err) { meld((err as Error).message, true) }
  }
  const verwijder = async () => {
    if (!wis) return
    try { check(await supabase.from('evaluaties').delete().eq('id', wis.id)); await ververs(); meld('Evaluatie verwijderd') } catch (err) { meld((err as Error).message, true) }
    setWis(null)
  }

  if (!mijn.length) return <><PaginaKop titel="Resultaten" /><Kaart><Leeg titel="Je geeft nog geen vakken" tekst="De directie koppelt je aan je klassen en vakken." /></Kaart></>

  const totaalVan = (lid: string) => {
    let s = 0, m = 0
    for (const e of kolommen) { const x = e.scores.find((y) => y.leerling_id === lid)?.score; if (x != null) { s += x; m += e.max_score } }
    return m ? (s / m) * 100 : null
  }

  return (
    <>
      <PaginaKop titel="Resultaten" sub="Typ een score; ze wordt meteen bewaard. Tab gaat naar de volgende leerling, Enter naar de volgende toets."
        acties={<Knop onClick={() => setNieuw(true)}><Plus className="size-4" />Evaluatie</Knop>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Keuze value={lgId} onChange={(e) => kiesLg(e.target.value)} className="!h-10 !w-auto max-w-full" aria-label="Vak en klas">
          <LesgroepOpties lesgroepen={mijn} />
        </Keuze>
        {periodes.length > 1 && <Segment waarde={periode} kies={setPeriode} opties={[{ w: 'alles', label: 'Alles' }, ...periodes.map((p) => ({ w: p, label: p }))]} />}
      </div>

      {evals.isLoading ? <Laden regels={6} /> : !kolommen.length ? (
        <Kaart><Leeg icoon={<GraduationCap className="size-5" />} titel="Nog geen evaluaties" tekst="Maak een evaluatie aan en vul de punten in." actie={<Knop onClick={() => setNieuw(true)}><Plus className="size-4" />Evaluatie</Knop>} /></Kaart>
      ) : (
        <>
        <div role="status" aria-live="polite" className={cn('mb-2 min-h-10 rounded-xl px-3 py-2 text-sm', !opslaan ? 'text-muted' : opslaan.soort === 'fout' ? 'bg-rood-soft font-medium text-rood' : opslaan.soort === 'ok' ? 'bg-bord-soft text-bord' : 'text-muted')}>
          {opslaan?.tekst ?? 'Kies een vakje om een score in te geven. Verborgen evaluaties zien leerlingen en ouders nog niet.'}
        </div>
        <div ref={tabel} className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line align-bottom">
                <th scope="col" className="sticky left-0 z-10 min-w-40 bg-surface px-4 py-3 text-left font-medium text-muted">Leerling</th>
                {kolommen.map((e) => (
                  <th key={e.id} scope="col" className={cn('min-w-28 border-l border-line px-2 py-2 text-center font-normal', !e.gepubliceerd && 'bg-surface-2/60')}>
                    <p className="line-clamp-2 text-[13px] leading-tight font-semibold" title={e.titel}>{e.titel}</p>
                    <p className="mt-0.5 text-[11px] text-muted num">/{komma(e.max_score, 1)} · {fmt(e.datum, 'd MMM')}</p>
                    <div className="mt-1.5 flex justify-center gap-1">
                      <button onClick={() => publiceer(e)} className={cn('inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold', e.gepubliceerd ? 'bg-bord-soft text-bord' : 'bg-surface-2 text-muted')}
                        title={e.gepubliceerd ? 'Zichtbaar voor leerlingen – kies om te verbergen' : 'Verborgen – kies om zichtbaar te maken'}>
                        {e.gepubliceerd ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}{e.gepubliceerd ? 'Zichtbaar' : 'Verborgen'}<span className="sr-only"> voor leerlingen. Klik om te {e.gepubliceerd ? 'verbergen' : 'tonen'}.</span>
                      </button>
                      <button onClick={() => setWis(e)} className="inline-flex size-7 items-center justify-center rounded-md text-muted hover:bg-rood-soft hover:text-rood" aria-label={`${e.titel} verwijderen`}><Trash2 className="size-3.5" /></button>
                    </div>
                  </th>
                ))}
                <th className="min-w-20 border-l border-line px-3 py-3 text-right font-medium text-muted">Totaal</th>
              </tr>
            </thead>
            <tbody>
              {leerlingen.map((l, r) => {
                const t = totaalVan(l.id)
                return (
                  <tr key={l.id} className="border-b border-line last:border-0 hover:bg-surface-2/40">
                    <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-1 text-left font-medium whitespace-nowrap">{naam(l)}</th>
                    {kolommen.map((e, k) => (
                      <td key={e.id} className="border-l border-line p-1">
                        <ScoreCel evaluatie={e} leerlingId={l.id} leerlingNaam={naam(l)} waarde={e.scores.find((s) => s.leerling_id === l.id)?.score ?? null} rij={r} kol={k} bewaar={bewaar} />
                      </td>
                    ))}
                    <td className="border-l border-line px-3 text-right font-semibold num" style={{ color: pctKleur(t) }}>{t == null ? '–' : `${komma(t)}%`}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line bg-surface-2/50 text-muted">
                <td className="sticky left-0 z-10 bg-surface-2 px-4 py-2.5 text-xs font-semibold">Klasgemiddelde</td>
                {kolommen.map((e) => {
                  const sc = e.scores.filter((s) => s.score != null && leerlingen.some((l) => l.id === s.leerling_id)).map((s) => s.score!)
                  const gem = sc.length ? sc.reduce((a, b) => a + b, 0) / sc.length : null
                  return <td key={e.id} className="border-l border-line px-2 text-center text-xs font-semibold num">{gem == null ? '–' : `${komma(afronden(gem))} · ${sc.length}/${leerlingen.length}`}</td>
                })}
                <td className="border-l border-line" />
              </tr>
            </tfoot>
          </table>
        </div>
        </>
      )}

      <Venster open={nieuw} sluit={() => setNieuw(false)} titel="Nieuwe evaluatie" voet={<><Knop variant="rand" onClick={() => setNieuw(false)}>Annuleren</Knop><Knop onClick={maak}>Aanmaken</Knop></>}>
        <form onSubmit={(e) => { e.preventDefault(); maak() }} className="space-y-4">
          <Veld label="Titel" verplicht fout={nieuwFout}><Invoer value={f.titel} onChange={(e) => setF({ ...f, titel: e.target.value })} placeholder="Bv. Toets hoofdstuk 5" /></Veld>
          <div className="grid grid-cols-3 gap-3">
            <Veld label="Op"><Invoer inputMode="decimal" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} /></Veld>
            <Veld label="Periode"><Invoer value={f.periode} onChange={(e) => setF({ ...f, periode: e.target.value.toUpperCase() })} list="periodes" /></Veld>
            <Veld label="Datum"><Invoer type="date" value={f.datum} onChange={(e) => setF({ ...f, datum: e.target.value })} /></Veld>
          </div>
          <datalist id="periodes"><option value="DW1" /><option value="EX1" /><option value="DW2" /><option value="EX2" /></datalist>
          <p className="text-sm text-muted">Nieuwe evaluaties zijn verborgen tot je ze zichtbaar maakt.</p>
          <button type="submit" hidden />
        </form>
      </Venster>
      <Venster open={!!wis} sluit={() => setWis(null)} titel="Evaluatie verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWis(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={verwijder}>Verwijderen</Knop></>}>
        <p>“{wis?.titel}” en alle punten erin worden definitief verwijderd.</p>
      </Venster>
    </>
  )
}
