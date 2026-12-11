import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarClock, ClipboardList, Eye, EyeOff, MapPin, Pencil, Plus, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { geenLesdag, lkNaam, useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { Examen, Examenperiode, Pauze, Toezicht } from '../lib/types'
import { cn, dagenTot, fmt, klasVolgorde, naam, vandaag } from '../lib/utils'
import { pauzeFout, nogTeGaan, overlapt, uurTekst, useExamens, useToezichten } from '../lib/examens'
import { IconKnop, Invoer, Kaart, Keuze, Knop, Laden, Leeg, PaginaKop, Segment, Tekstvak, VakBlok, Veld, Venster, useMeld } from '../components/ui'
import { BeheerKaart, useInBeheerApp } from '../components/NaarBeheer'
import { KlasOpties } from '../components/Rooster'

/** Periodes: lopende of komende eerst, daarna voorbije. */
function sorteer(lijst: Examenperiode[]) {
  const v = vandaag()
  return [...lijst.filter((p) => p.tot >= v).sort((a, b) => a.van.localeCompare(b.van)), ...lijst.filter((p) => p.tot < v).sort((a, b) => b.van.localeCompare(a.van))]
}
const perDag = <T extends { datum: string; begin_tijd?: string }>(l: T[]) => {
  const m = new Map<string, T[]>()
  for (const x of [...l].sort((a, b) => (a.begin_tijd ?? '').localeCompare(b.begin_tijd ?? ''))) m.set(x.datum, [...(m.get(x.datum) ?? []), x])
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b))
}
const dagKop = (d: string) => <h3 className="mb-1.5 text-sm font-semibold first-letter:uppercase">{fmt(d, 'EEEE d MMMM')}{d === vandaag() ? ' · vandaag' : ''}</h3>

export function Examens() {
  const { rol, basis } = useMij()
  const periodes = sorteer(basis.examenperiodes)
  const [id, setId] = useState('')
  const periode = periodes.find((p) => p.id === id) ?? periodes[0]
  const inBeheer = useInBeheerApp()
  if (rol === 'admin' && !inBeheer) return <BeheerKaart titel="Examens" pad="examens" tekst="Examenperiodes, het examenrooster en toezichten beheer je in Krijt Beheer." />
  if (rol === 'admin') return <ExamenBeheer periodes={periodes} periode={periode} kies={setId} />
  if (!periode) return <><PaginaKop titel="Examens" /><Kaart><Leeg icoon={<ClipboardList className="size-5" />} titel="Nog geen examenrooster" tekst="Zodra de directie het examenrooster bekendmaakt, staat het hier." /></Kaart></>
  const keuze = periodes.length > 1 && (
    <Keuze value={periode.id} onChange={(e) => setId(e.target.value)} className="!h-10 !w-auto" aria-label="Examenperiode">
      {periodes.map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}
    </Keuze>
  )
  return rol === 'leerkracht' ? <ExamensLeerkracht periode={periode} keuze={keuze} /> : <ExamensLeerling periode={periode} keuze={keuze} />
}

/* ═════════ Leerling en ouder ═════════ */
function ExamensLeerling({ periode, keuze }: { periode: Examenperiode; keuze: React.ReactNode }) {
  const { basis, lesgroepIds, rol, doel } = useMij()
  const ex = useExamens([periode.id])
  const lijst = (ex.data ?? []).filter((e) => lesgroepIds.includes(e.lesgroep_id))
  const komend = lijst.filter((e) => nogTeGaan(e))
  const volgende = komend[0]
  return (
    <>
      <PaginaKop titel={rol === 'ouder' && doel ? `Examens van ${doel.voornaam}` : 'Examens'} sub={`${periode.naam} · ${fmt(periode.van, 'd MMM')} – ${fmt(periode.tot, 'd MMM yyyy')}`}
        acties={<>{keuze}<Link to="/planner" className="rounded-xl"><Knop tabIndex={-1}><Sparkles className="size-4" />Studieplanner</Knop></Link></>} />
      {ex.isLoading ? <Laden regels={5} /> : !lijst.length ? <Kaart><Leeg icoon={<ClipboardList className="size-5" />} titel="Geen examens" tekst="Er staan nog geen examens voor jouw klas in deze periode." /></Kaart> : (
        <>
          {volgende && (
            <div className="mb-4 flex items-start gap-4 rounded-2xl bg-bord p-5 text-bord-ink sm:items-center">
              <CalendarClock className="size-7 shrink-0 opacity-90" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm opacity-80">{volgende.datum === vandaag() ? 'Vandaag' : `Volgend examen · over ${dagenTot(volgende.datum)} ${dagenTot(volgende.datum) === 1 ? 'dag' : 'dagen'}`}</p>
                <p className="text-xl font-semibold">{basis.vakVan(volgende.lesgroep_id)?.naam}</p>
                <p className="text-sm opacity-90"><span className="first-letter:uppercase inline-block">{fmt(volgende.datum, 'EEEE d MMMM')}</span> · {uurTekst(volgende)}{volgende.lokaal ? ` · lokaal ${volgende.lokaal}` : ''}</p>
                <p className="mt-2 text-sm opacity-80 sm:hidden">{komend.length} {komend.length === 1 ? 'examen' : 'examens'} te gaan</p>
              </div>
              <p className="hidden shrink-0 text-sm opacity-90 sm:block">{komend.length} {komend.length === 1 ? 'examen' : 'examens'} te gaan</p>
            </div>
          )}
          <Kaart titel="Examenrooster">
            <div className="space-y-4">
              {perDag(lijst).map(([d, l]) => (
                <section key={d} className={cn(d < vandaag() && 'opacity-60')}>
                  {dagKop(d)}
                  <ul className="space-y-1.5">
                    {l.map((e) => (
                      <li key={e.id} className={cn('flex items-center gap-3 rounded-xl border border-line px-3 py-2.5', d === vandaag() && !nogTeGaan(e) && 'opacity-60')}>
                        <VakBlok vak={basis.vakVan(e.lesgroep_id)} />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{basis.vakVan(e.lesgroep_id)?.naam}</p>
                          <p className="text-sm text-muted">{uurTekst(e)}{e.lokaal ? ` · lokaal ${e.lokaal}` : ''}</p>
                          {e.opmerking && <p className="mt-0.5 text-sm">{e.opmerking}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </Kaart>
        </>
      )}
    </>
  )
}

/* ═════════ Leerkracht ═════════ */
function ExamensLeerkracht({ periode, keuze }: { periode: Examenperiode; keuze: React.ReactNode }) {
  const { basis, ik } = useMij()
  const mijnLk = basis.mijnLk(ik.id)?.id
  const [tab, setTab] = useState<'toezicht' | 'rooster'>('toezicht')
  const ex = useExamens([periode.id])
  const tz = useToezichten([periode.id])
  // Enkel de examens van de vakken die je zelf geeft, in al je klassen
  const mijnGroepen = useMemo(() => new Set(basis.lesgroepen.filter((l) => basis.geeftLes(l.id, ik.id)).map((l) => l.id)), [basis, ik.id])
  const mijn = (tz.data ?? []).filter((t) => t.leerkracht_id === mijnLk)
  const examensBij = (t: Toezicht) => (ex.data ?? []).filter((e) => overlapt(e, t) && (!t.lokaal || !e.lokaal || e.lokaal === t.lokaal))
  return (
    <>
      <PaginaKop titel="Examens" sub={`${periode.naam} · ${fmt(periode.van, 'd MMM')} – ${fmt(periode.tot, 'd MMM yyyy')}`} acties={keuze} />
      <div className="mb-4"><Segment<typeof tab> label="Weergave" waarde={tab} kies={setTab} opties={[{ w: 'toezicht', label: `Mijn toezichten${mijn.length ? ` (${mijn.length})` : ''}` }, { w: 'rooster', label: 'Examenrooster' }]} /></div>
      {tab === 'toezicht' ? (
        tz.isLoading ? <Laden regels={4} /> : !mijn.length ? <Kaart><Leeg icoon={<Eye className="size-5" />} titel="Geen toezichten" tekst="Je hebt in deze periode (nog) geen toezichten." /></Kaart> : (
          <Kaart titel="Mijn toezichten">
            <div className="space-y-4">
              {perDag(mijn).map(([d, l]) => (
                <section key={d} className={cn(d < vandaag() && 'opacity-60')}>
                  {dagKop(d)}
                  <ul className="space-y-1.5">
                    {l.map((t) => (
                      <li key={t.id} className="rounded-xl border border-line px-3 py-2.5">
                        <p className="font-medium">{uurTekst(t)}{t.lokaal && <span className="font-normal text-muted"> · lokaal {t.lokaal}</span>}</p>
                        {examensBij(t).length > 0 && <p className="text-sm text-muted">{examensBij(t).map((e) => `${basis.klas.get(basis.lesgroep.get(e.lesgroep_id)?.klas_id ?? '')?.naam} ${basis.vakVan(e.lesgroep_id)?.naam ?? ''}`).join(', ')}</p>}
                        {t.opmerking && <p className="mt-0.5 text-sm">{t.opmerking}</p>}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </Kaart>
        )
      ) : (
        <RoosterLijst examens={(ex.data ?? []).filter((e) => mijnGroepen.has(e.lesgroep_id))} laden={ex.isLoading} toonKlas leeg="Er staan nog geen examens voor jouw vakken in deze periode." />
      )}
    </>
  )
}

function RoosterLijst({ examens, laden, bewerk, wis, toonKlas, leeg }: { examens: Examen[]; laden?: boolean; bewerk?: (e: Examen) => void; wis?: (e: Examen) => void; toonKlas?: boolean; leeg?: string }) {
  const { basis } = useMij()
  if (laden) return <Laden regels={4} />
  if (!examens.length) return <Kaart><Leeg icoon={<ClipboardList className="size-5" />} titel="Geen examens" tekst={leeg ?? (bewerk ? 'Voeg het eerste examen toe.' : 'Er staan nog geen examens voor deze klas.')} /></Kaart>
  return (
    <Kaart>
      <div className="space-y-4">
        {perDag(examens).map(([d, l]) => (
          <section key={d}>
            {dagKop(d)}
            <ul className="space-y-1.5">
              {l.map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                  <VakBlok vak={basis.vakVan(e.lesgroep_id)} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{basis.vakVan(e.lesgroep_id)?.naam}{toonKlas && <span className="font-normal text-muted"> · {basis.klas.get(basis.lesgroep.get(e.lesgroep_id)?.klas_id ?? '')?.naam}</span>}</p>
                    <p className="text-sm text-muted">{uurTekst(e)}{e.lokaal ? ` · lokaal ${e.lokaal}` : ''}{e.opmerking ? ` · ${e.opmerking}` : ''}</p>
                  </div>
                  {bewerk && <Knop variant="rand" klein onClick={() => bewerk(e)} aria-label={`Examen ${basis.vakVan(e.lesgroep_id)?.naam} bewerken`}><Pencil className="size-4" /></Knop>}
                  {wis && <Knop variant="rand" klein onClick={() => wis(e)} aria-label={`Examen ${basis.vakVan(e.lesgroep_id)?.naam} verwijderen`}><Trash2 className="size-4" /></Knop>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Kaart>
  )
}

/* ═════════ Directie ═════════ */
function ExamenBeheer({ periodes, periode, kies }: { periodes: Examenperiode[]; periode?: Examenperiode; kies: (id: string) => void }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const [tab, setTab] = useState<'rooster' | 'toezicht'>('rooster')
  const [pv, setPv] = useState<Partial<Examenperiode> | null>(null)
  const [wisP, setWisP] = useState(false)
  const ververs = () => qc.invalidateQueries({ queryKey: ['basis'] })
  const publiceer = async () => {
    if (!periode) return
    try {
      check(await supabase.from('examenperiodes').update({ gepubliceerd: !periode.gepubliceerd }).eq('id', periode.id))
      await ververs()
      meld(periode.gepubliceerd ? 'Examenrooster weer verborgen' : 'Examenrooster bekendgemaakt: leerlingen en ouders zien het nu')
    } catch (e) { meld((e as Error).message, true) }
  }
  const verwijder = async () => {
    if (!periode) return
    try { check(await supabase.from('examenperiodes').delete().eq('id', periode.id)); await ververs(); meld(`${periode.naam} verwijderd`); kies('') } catch (e) { meld((e as Error).message, true) }
    setWisP(false)
  }
  return (
    <>
      <PaginaKop titel="Examens" sub="Examenrooster per klas en toezichten. Tijdens de examens verdwijnen de gewone lessen en taken; de studieplanner komt naar voren."
        acties={<Knop onClick={() => setPv({ naam: '', van: vandaag(), tot: vandaag(), gepubliceerd: false, lessen_verbergen: true, studietijd: 240 })}><Plus className="size-4" />Examenperiode</Knop>} />
      {!periode ? <Kaart><Leeg icoon={<ClipboardList className="size-5" />} titel="Nog geen examenperiode" tekst="Maak een examenperiode aan, bv. Examens december." /></Kaart> : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {periodes.length > 1 ? (
              <Keuze value={periode.id} onChange={(e) => kies(e.target.value)} className="!h-10 !w-auto" aria-label="Examenperiode">
                {periodes.map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}
              </Keuze>
            ) : <span className="font-semibold">{periode.naam}</span>}
            <span className="text-sm text-muted">{fmt(periode.van, 'd MMM')} – {fmt(periode.tot, 'd MMM yyyy')}{periode.lessen_verbergen ? ' · lessen en taken verborgen' : ''}</span>
            <span className="flex-1" />
            <Knop variant="rand" klein onClick={() => setPv(periode)} aria-label="Examenperiode bewerken"><Pencil className="size-4" /></Knop>
            <Knop variant="rand" klein onClick={() => setWisP(true)} aria-label="Examenperiode verwijderen"><Trash2 className="size-4" /></Knop>
          </div>
          <div className={cn('mb-4 flex flex-col gap-2 rounded-xl px-3 py-2.5 text-sm sm:flex-row sm:items-center sm:gap-3', periode.gepubliceerd ? 'bg-bord-soft text-bord' : 'bg-surface-2 text-muted')}>
            <span className="flex min-w-0 flex-1 gap-2">{periode.gepubliceerd ? <Eye className="mt-0.5 size-4 shrink-0" aria-hidden /> : <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden />}<span className="min-w-0">{periode.gepubliceerd ? 'Bekendgemaakt: leerlingen en ouders zien het examenrooster. De examenmodus start twee weken vooraf.' : 'Nog niet bekendgemaakt. Enkel de directie en leerkrachten zien dit.'}</span>
            </span>
            <Knop klein variant={periode.gepubliceerd ? 'rand' : 'primair'} onClick={publiceer} className="self-start sm:self-auto">{periode.gepubliceerd ? 'Weer verbergen' : 'Bekendmaken'}</Knop>
          </div>
          <div className="mb-4"><Segment<typeof tab> label="Weergave" waarde={tab} kies={setTab} opties={[{ w: 'rooster', label: 'Examenrooster' }, { w: 'toezicht', label: 'Toezichten' }]} /></div>
          {tab === 'rooster' ? <RoosterBeheer periode={periode} /> : <ToezichtBeheer periode={periode} />}
        </>
      )}
      {pv && <PeriodeVenster p={pv} sluit={() => setPv(null)} klaar={(id) => { kies(id); setPv(null) }} />}
      <Venster open={wisP} sluit={() => setWisP(false)} titel="Examenperiode verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWisP(false)}>Annuleren</Knop><Knop variant="gevaar" onClick={verwijder}>Verwijderen</Knop></>}>
        <p>“{periode?.naam}” met het hele examenrooster en alle toezichten wordt verwijderd.</p>
      </Venster>
    </>
  )
}

function PeriodeVenster({ p, sluit, klaar }: { p: Partial<Examenperiode>; sluit: () => void; klaar: (id: string) => void }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const [f, setF] = useState({ naam: p.naam ?? '', van: p.van ?? vandaag(), tot: p.tot ?? vandaag(), lessen: p.lessen_verbergen ?? true, studietijd: String(p.studietijd ?? 240) })
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const bewaar = async () => {
    if (!f.naam.trim()) return setFout('Geef de periode een naam.')
    if (f.tot < f.van) return setFout('De einddatum ligt vóór de begindatum.')
    setFout('')
    setBezig(true)
    try {
      const rij = { naam: f.naam.trim(), van: f.van, tot: f.tot, lessen_verbergen: f.lessen, studietijd: Math.min(2000, Number(f.studietijd) || 0) }
      const id = p.id
        ? (check(await supabase.from('examenperiodes').update(rij).eq('id', p.id)), p.id)
        : (check(await supabase.from('examenperiodes').insert(rij).select('id').single()) as { id: string }).id
      await qc.invalidateQueries({ queryKey: ['basis'] })
      meld(p.id ? 'Examenperiode aangepast' : 'Examenperiode aangemaakt')
      klaar(id)
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  return (
    <Venster open sluit={sluit} titel={p.id ? 'Examenperiode bewerken' : 'Nieuwe examenperiode'}
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop bezig={bezig} onClick={bewaar}>Bewaren</Knop></>}>
      <form onSubmit={(e) => { e.preventDefault(); bewaar() }} className="space-y-4">
        <Veld label="Naam" verplicht fout={fout}><Invoer value={f.naam} onChange={(e) => setF({ ...f, naam: e.target.value })} placeholder="Bv. Examens december" maxLength={80} /></Veld>
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Van"><Invoer type="date" value={f.van} onChange={(e) => setF({ ...f, van: e.target.value, tot: f.tot < e.target.value ? e.target.value : f.tot })} /></Veld>
          <Veld label="Tot en met"><Invoer type="date" value={f.tot} min={f.van} onChange={(e) => setF({ ...f, tot: e.target.value })} /></Veld>
        </div>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-2.5">
          <input type="checkbox" checked={f.lessen} onChange={(e) => setF({ ...f, lessen: e.target.checked })} className="mt-0.5 size-5 shrink-0 accent-[var(--bord)]" />
          <span className="text-sm"><span className="block font-medium">Lessen en taken verbergen</span><span className="text-muted">In deze periode staan enkel de examens in de agenda.</span></span>
        </label>
        <Veld label="Studietijd per examen (minuten)" hint="De studieplanner van de leerlingen plant zoveel leertijd vóór elk examen. Per examen kun je dit aanpassen.">
          <Invoer inputMode="numeric" value={f.studietijd} onChange={(e) => setF({ ...f, studietijd: e.target.value.replace(/\D/g, '').slice(0, 4) })} className="!w-28" />
        </Veld>
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}

/* ───── Examenrooster per klas ───── */
/** Standaard een pauze halverwege het examen (afgerond op 5 minuten) */
const middenPauze = (begin: string, einde: string) => {
  const m = (t: string) => { const [h, mm] = t.split(':').map(Number); return h * 60 + mm }
  const x = Math.round((m(begin) + m(einde)) / 2 / 5) * 5
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`
}
type ExVorm = { id?: string; lesgroep_id: string; datum: string; begin: string; einde: string; lokaal: string; opmerking: string; studietijd: string; ook: string[]; pauzes: Pauze[] }

function RoosterBeheer({ periode }: { periode: Examenperiode }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const ex = useExamens([periode.id])
  const [klasId, setKlasId] = useState(basis.klassen.find((k) => basis.lesgroepen.some((l) => l.klas_id === k.id))?.id ?? basis.klassen[0]?.id ?? '')
  const [vorm, setVorm] = useState<ExVorm | null>(null)
  const heeftVakken = basis.lesgroepen.some((l) => l.klas_id === klasId)
  const lijst = (ex.data ?? []).filter((e) => basis.lesgroep.get(e.lesgroep_id)?.klas_id === klasId)
  const telPerKlas = (k: string) => (ex.data ?? []).filter((e) => basis.lesgroep.get(e.lesgroep_id)?.klas_id === k).length
  const wis = async (e: Examen) => {
    try { check(await supabase.from('examens').delete().eq('id', e.id)); await qc.invalidateQueries({ queryKey: ['examens'] }); meld('Examen verwijderd') } catch (err) { meld((err as Error).message, true) }
  }
  const nieuw = (): ExVorm => {
    const lgs = basis.lesgroepen.filter((l) => l.klas_id === klasId).sort((a, b) => (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? ''))
    const laatste = lijst[lijst.length - 1]
    return { lesgroep_id: lgs.find((l) => !lijst.some((e) => e.lesgroep_id === l.id))?.id ?? lgs[0]?.id ?? '', datum: laatste?.datum ?? (periode.van < vandaag() ? vandaag() : periode.van), begin: '08:30', einde: '10:30', lokaal: '', opmerking: '', studietijd: '', ook: [], pauzes: [] }
  }
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Keuze value={klasId} onChange={(e) => setKlasId(e.target.value)} className="!h-10 !w-auto" aria-label="Klas"><KlasOpties klassen={basis.klassen} /></Keuze>
        <span className="text-sm text-muted">{lijst.length} {lijst.length === 1 ? 'examen' : 'examens'}</span>
        <span className="flex-1" />
        <Knop onClick={() => setVorm(nieuw())} disabled={!heeftVakken}><Plus className="size-4" />Examen</Knop>
      </div>
      {basis.klassen.some((k) => k.id !== klasId && telPerKlas(k.id) === 0) && (ex.data ?? []).length > 0 && (
        <p className="mb-3 text-sm text-muted">Nog zonder examens: {basis.klassen.filter((k) => telPerKlas(k.id) === 0).map((k) => k.naam).join(', ')}</p>
      )}
      {!heeftVakken && <p className="mb-3 text-sm text-muted">Deze klas heeft nog geen vakken. Koppel eerst vakken bij Beheer → Klassen.</p>}
      <RoosterLijst examens={lijst} laden={ex.isLoading} bewerk={(e) => setVorm({ id: e.id, lesgroep_id: e.lesgroep_id, datum: e.datum, begin: e.begin_tijd.slice(0, 5), einde: e.eind_tijd.slice(0, 5), lokaal: e.lokaal ?? '', opmerking: e.opmerking ?? '', studietijd: e.studietijd == null ? '' : String(e.studietijd), ook: [], pauzes: e.pauzes ?? [] })} wis={wis} />
      {vorm && <ExamenVenster vorm={vorm} periode={periode} klasId={klasId} sluit={() => setVorm(null)} />}
    </>
  )
}

function ExamenVenster({ vorm, periode, klasId, sluit }: { vorm: ExVorm; periode: Examenperiode; klasId: string; sluit: () => void }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [f, setF] = useState(vorm)
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const lgs = basis.lesgroepen.filter((l) => l.klas_id === klasId).sort((a, b) => (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? ''))
  const vakId = basis.lesgroep.get(f.lesgroep_id)?.vak_id
  // Andere klassen met hetzelfde vak: in één keer hetzelfde examen inplannen
  const parallel = basis.lesgroepen.filter((l) => l.vak_id === vakId && l.klas_id !== klasId).sort((a, b) => klasVolgorde(basis.klas.get(a.klas_id)?.naam ?? '', basis.klas.get(b.klas_id)?.naam ?? ''))
  const bewaar = async () => {
    if (!f.lesgroep_id) return setFout('Kies een vak.')
    if (f.datum < periode.van || f.datum > periode.tot) return setFout(`Kies een dag tussen ${fmt(periode.van, 'd MMM')} en ${fmt(periode.tot, 'd MMM')}.`)
    if (f.einde <= f.begin) return setFout('Het einduur ligt vóór het beginuur.')
    const geen = geenLesdag(basis, f.datum, false)
    if (geen) return setFout(geen)
    const pf = pauzeFout(f.begin, f.einde, f.pauzes)
    if (pf) return setFout(pf)
    setFout('')
    setBezig(true)
    try {
      const rij = { periode_id: periode.id, datum: f.datum, begin_tijd: f.begin, eind_tijd: f.einde, pauzes: [...f.pauzes].sort((a, b) => a.van.localeCompare(b.van)), lokaal: f.lokaal.trim() || null, opmerking: f.opmerking.trim() || null, studietijd: f.studietijd ? Math.min(2000, Number(f.studietijd)) : null }
      if (f.id) check(await supabase.from('examens').update({ ...rij, lesgroep_id: f.lesgroep_id }).eq('id', f.id))
      else check(await supabase.from('examens').insert([f.lesgroep_id, ...f.ook].map((lg) => ({ ...rij, lesgroep_id: lg }))))
      await qc.invalidateQueries({ queryKey: ['examens'] })
      meld(f.id ? 'Examen aangepast' : f.ook.length ? `Examen ingepland voor ${f.ook.length + 1} klassen` : 'Examen ingepland')
      sluit()
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  return (
    <Venster open sluit={sluit} titel={f.id ? 'Examen bewerken' : `Examen · ${basis.klas.get(klasId)?.naam ?? ''}`}
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop bezig={bezig} onClick={bewaar}>Bewaren</Knop></>}>
      <form onSubmit={(e) => { e.preventDefault(); bewaar() }} className="space-y-4">
        <Veld label="Vak" fout={fout}>
          <Keuze value={f.lesgroep_id} onChange={(e) => setF({ ...f, lesgroep_id: e.target.value, ook: [] })}>
            {lgs.map((l) => <option key={l.id} value={l.id}>{basis.vak.get(l.vak_id)?.naam}</option>)}
          </Keuze>
        </Veld>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Veld label="Dag" className="col-span-2 sm:col-span-1"><Invoer type="date" value={f.datum} min={periode.van} max={periode.tot} onChange={(e) => setF({ ...f, datum: e.target.value })} /></Veld>
          <Veld label="Van"><Invoer type="time" value={f.begin} onChange={(e) => setF({ ...f, begin: e.target.value })} /></Veld>
          <Veld label="Tot"><Invoer type="time" value={f.einde} onChange={(e) => setF({ ...f, einde: e.target.value })} /></Veld>
        </div>
        <div>
          {f.pauzes.length > 0 && <p className="mb-1.5 text-sm font-medium">Pauzes</p>}
          <ul className="space-y-2">
            {f.pauzes.map((p, i) => {
              const zet = (n: Partial<Pauze>) => setF({ ...f, pauzes: f.pauzes.map((x, j) => (j === i ? { ...x, ...n } : x)) })
              return (
                <li key={i} className="flex items-center gap-2">
                  <span className="text-sm text-muted">Om</span>
                  <Invoer type="time" value={p.van} onChange={(e) => zet({ van: e.target.value })} aria-label={`Pauze ${i + 1}: begin`} className="!w-auto" />
                  <Keuze value={p.minuten} onChange={(e) => zet({ minuten: Number(e.target.value) })} aria-label={`Pauze ${i + 1}: duur`} className="!w-auto">
                    {[5, 10, 15, 20, 25, 30, 45, 60].map((m) => <option key={m} value={m}>{m} min</option>)}
                  </Keuze>
                  <IconKnop label={`Pauze ${i + 1} verwijderen`} onClick={() => setF({ ...f, pauzes: f.pauzes.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></IconKnop>
                </li>
              )
            })}
          </ul>
          {f.pauzes.length < 4 && (
            <Knop type="button" variant="rand" klein className="mt-2" onClick={() => setF({ ...f, pauzes: [...f.pauzes, { van: middenPauze(f.begin, f.einde), minuten: 15 }] })}><Plus className="size-4" />Pauze toevoegen</Knop>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Lokaal (optioneel)"><Invoer value={f.lokaal} onChange={(e) => setF({ ...f, lokaal: e.target.value })} maxLength={40} placeholder="Bv. Refter" /></Veld>
          <Veld label="Studietijd (min, optioneel)"><Invoer inputMode="numeric" value={f.studietijd} onChange={(e) => setF({ ...f, studietijd: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder={String(periode.studietijd)} /></Veld>
        </div>
        <Veld label="Opmerking (optioneel)"><Tekstvak value={f.opmerking} onChange={(e) => setF({ ...f, opmerking: e.target.value })} maxLength={1000} className="min-h-16" placeholder="Bv. Rekenmachine en formularium meebrengen" /></Veld>
        {!f.id && parallel.length > 0 && (
          <div>
            <p className="mb-1.5 text-sm font-medium">Ook inplannen voor</p>
            <div className="flex flex-wrap gap-1.5">
              {parallel.map((l) => {
                const aan = f.ook.includes(l.id)
                return (
                  <button key={l.id} type="button" aria-pressed={aan} onClick={() => setF({ ...f, ook: aan ? f.ook.filter((x) => x !== l.id) : [...f.ook, l.id] })}
                    className={cn('min-h-9 rounded-lg border px-3 text-sm font-medium', aan ? 'border-bord bg-bord-soft text-bord' : 'border-line bg-surface text-muted hover:text-ink')}>
                    {basis.klas.get(l.klas_id)?.naam}
                  </button>
                )
              })}
            </div>
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}

/* ───── Toezichten ───── */
function ToezichtBeheer({ periode }: { periode: Examenperiode }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const ex = useExamens([periode.id])
  const tz = useToezichten([periode.id])
  const [nieuw, setNieuw] = useState(false)
  const [bezig, setBezig] = useState(false)
  const lijst = tz.data ?? []
  const leerkrachten = [...basis.leerkrachten].sort((a, b) => naam(a).localeCompare(naam(b)))
  const ververs = () => qc.invalidateQueries({ queryKey: ['toezichten'] })

  // Sessies uit het examenrooster: dag + uur + lokaal
  const sessies = useMemo(() => {
    const m = new Map<string, { datum: string; begin_tijd: string; eind_tijd: string; lokaal: string | null }>()
    for (const e of ex.data ?? []) m.set([e.datum, e.begin_tijd, e.eind_tijd, e.lokaal ?? ''].join('|'), { datum: e.datum, begin_tijd: e.begin_tijd, eind_tijd: e.eind_tijd, lokaal: e.lokaal })
    return [...m.values()]
  }, [ex.data])
  const zonder = sessies.filter((s) => !lijst.some((t) => t.datum === s.datum && t.begin_tijd === s.begin_tijd && t.eind_tijd === s.eind_tijd && (t.lokaal ?? '') === (s.lokaal ?? '')))
  const maakUitRooster = async () => {
    setBezig(true)
    try {
      check(await supabase.from('toezichten').insert(zonder.map((s) => ({ ...s, periode_id: periode.id }))))
      await ververs()
      meld(`${zonder.length} ${zonder.length === 1 ? 'toezicht' : 'toezichten'} aangemaakt. Kies nu wie toezicht doet.`)
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const pas = async (t: Toezicht, veld: Partial<Toezicht>) => {
    try { check(await supabase.from('toezichten').update(veld).eq('id', t.id)); await ververs() } catch (e) { meld((e as Error).message, true) }
  }
  const wis = async (t: Toezicht) => {
    try { check(await supabase.from('toezichten').delete().eq('id', t.id)); await ververs() } catch (e) { meld((e as Error).message, true) }
  }
  const dubbel = (t: Toezicht) => !!t.leerkracht_id && lijst.some((x) => x.id !== t.id && x.leerkracht_id === t.leerkracht_id && overlapt(x, t))
  const verdeling = leerkrachten.map((k) => ({ k, n: lijst.filter((t) => t.leerkracht_id === k.id).length })).sort((a, b) => b.n - a.n || naam(a.k).localeCompare(naam(b.k)))
  const open = lijst.filter((t) => !t.leerkracht_id).length

  if (tz.isLoading || ex.isLoading) return <Laden regels={5} />
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">{lijst.length} {lijst.length === 1 ? 'toezicht' : 'toezichten'}{open ? ` · ${open} nog zonder leerkracht` : ''}</span>
        <span className="flex-1" />
        {zonder.length > 0 && <Knop variant="rand" bezig={bezig} onClick={maakUitRooster}><Wand2 className="size-4" />Maak {zonder.length} uit het examenrooster</Knop>}
        <Knop onClick={() => setNieuw(true)}><Plus className="size-4" />Toezicht</Knop>
      </div>
      {!lijst.length ? <Kaart><Leeg icoon={<Eye className="size-5" />} titel="Nog geen toezichten" tekst={sessies.length ? 'Maak ze in één keer uit het examenrooster (per dag, uur en lokaal).' : 'Plan eerst examens in, of voeg zelf een toezicht toe.'} /></Kaart> : (
        <Kaart>
          <div className="space-y-4">
            {perDag(lijst).map(([d, l]) => (
              <section key={d}>
                {dagKop(d)}
                <ul className="space-y-1.5">
                  {l.map((t) => {
                    const examens = (ex.data ?? []).filter((e) => overlapt(e, t) && (e.lokaal ?? '') === (t.lokaal ?? ''))
                    return (
                      <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-line px-3 py-2">
                        <div className="min-w-0 flex-1 basis-48">
                          <p className="font-medium">{uurTekst(t)}{t.lokaal && <span className="font-normal text-muted"> · <MapPin className="inline size-3.5 align-[-2px]" aria-hidden /> {t.lokaal}</span>}</p>
                          {examens.length > 0 && <p className="truncate text-xs text-muted">{examens.map((e) => `${basis.klas.get(basis.lesgroep.get(e.lesgroep_id)?.klas_id ?? '')?.naam} ${basis.vakVan(e.lesgroep_id)?.kort ?? ''}`).join(', ')}</p>}
                        </div>
                        {dubbel(t) && <span className="inline-flex items-center gap-1 text-xs font-semibold text-rood"><AlertTriangle className="size-3.5" aria-hidden />Dubbel ingepland</span>}
                        <Keuze value={t.leerkracht_id ?? ''} onChange={(e) => pas(t, { leerkracht_id: e.target.value || null })} className={cn('!h-9 !w-auto max-w-52 text-sm', !t.leerkracht_id && 'text-oranje')} aria-label={`Toezicht ${fmt(t.datum, 'd MMM')} ${uurTekst(t)}`}>
                          <option value="">Nog niemand</option>
                          {leerkrachten.map((k) => <option key={k.id} value={k.id}>{lkNaam(k)}</option>)}
                        </Keuze>
                        <Knop variant="rand" klein onClick={() => wis(t)} aria-label="Toezicht verwijderen"><Trash2 className="size-4" /></Knop>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        </Kaart>
      )}
      {lijst.length > 0 && (
        <Kaart titel="Verdeling">
          <ul className="flex flex-wrap gap-1.5">
            {verdeling.map(({ k, n }) => <li key={k.id} className={cn('rounded-lg px-2.5 py-1 text-sm', n ? 'bg-surface-2' : 'border border-dashed border-line text-muted')}>{lkNaam(k)} <b className="font-semibold num">{n}</b></li>)}
          </ul>
        </Kaart>
      )}
      {nieuw && <ToezichtVenster periode={periode} sluit={() => setNieuw(false)} />}
    </div>
  )
}

function ToezichtVenster({ periode, sluit }: { periode: Examenperiode; sluit: () => void }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [f, setF] = useState({ datum: periode.van < vandaag() && vandaag() <= periode.tot ? vandaag() : periode.van, begin: '08:30', einde: '10:30', lokaal: '', leerkracht: '', opmerking: '' })
  const [fout, setFout] = useState('')
  const bewaar = async () => {
    if (f.einde <= f.begin) return setFout('Het einduur ligt vóór het beginuur.')
    try {
      check(await supabase.from('toezichten').insert({ periode_id: periode.id, datum: f.datum, begin_tijd: f.begin, eind_tijd: f.einde, lokaal: f.lokaal.trim() || null, leerkracht_id: f.leerkracht || null, opmerking: f.opmerking.trim() || null }))
      await qc.invalidateQueries({ queryKey: ['toezichten'] })
      meld('Toezicht toegevoegd')
      sluit()
    } catch (e) { setFout((e as Error).message) }
  }
  return (
    <Venster open sluit={sluit} titel="Toezicht toevoegen" voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop onClick={bewaar}>Bewaren</Knop></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Veld label="Dag" fout={fout} className="col-span-2 sm:col-span-1"><Invoer type="date" value={f.datum} min={periode.van} max={periode.tot} onChange={(e) => setF({ ...f, datum: e.target.value })} /></Veld>
          <Veld label="Van"><Invoer type="time" value={f.begin} onChange={(e) => setF({ ...f, begin: e.target.value })} /></Veld>
          <Veld label="Tot"><Invoer type="time" value={f.einde} onChange={(e) => setF({ ...f, einde: e.target.value })} /></Veld>
        </div>
        <Veld label="Lokaal (optioneel)"><Invoer value={f.lokaal} onChange={(e) => setF({ ...f, lokaal: e.target.value })} maxLength={40} /></Veld>
        <Veld label="Leerkracht">
          <Keuze value={f.leerkracht} onChange={(e) => setF({ ...f, leerkracht: e.target.value })}>
            <option value="">Nog niemand</option>
            {[...basis.leerkrachten].sort((a, b) => naam(a).localeCompare(naam(b))).map((k) => <option key={k.id} value={k.id}>{lkNaam(k)}</option>)}
          </Keuze>
        </Veld>
        <Veld label="Opmerking (optioneel)"><Invoer value={f.opmerking} onChange={(e) => setF({ ...f, opmerking: e.target.value })} maxLength={500} /></Veld>
      </div>
    </Venster>
  )
}
