import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarRange, Clock, MapPin, Pencil, Plus, Search, Trash2, UsersRound } from 'lucide-react'
import { lkNaam, useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { Activiteit } from '../lib/types'
import { cn, fmt, ISO_WEEKDAG, jaarLabel, jaarVan, naam, perJaar, plusDagen, vandaag } from '../lib/utils'
import { klasDoetMee, leerlingDoetMee, opDag, overlaptLesuur, periodeTekst, tijdTekst, wieTekst } from '../lib/activiteiten'
import { Invoer, Kaart, Knop, Tekstvak, Veld, Venster, useMeld } from './ui'
import { LeerkrachtKiezer } from './Rooster'

/** Activiteiten op een dag die deze gebruiker aanbelangen (bij de directie: voor de gekozen klas, of alle). */
export function useActiviteitenOp(klasId?: string) {
  const { basis, rol, doel, ik } = useMij()
  const mijnLk = basis.mijnLk(ik.id)?.id
  return (datum: string) => basis.activiteiten.filter((a) => {
    if (!opDag(a, datum)) return false
    if (rol === 'leerling' || rol === 'ouder') return leerlingDoetMee(a, doel, basis)
    if (klasId) return klasDoetMee(a, klasId, basis)
    if (rol === 'leerkracht') return (!!mijnLk && a.leerkrachten.includes(mijnLk)) || basis.lesgroepen.some((l) => basis.geeftLes(l.id, ik.id) && klasDoetMee(a, l.klas_id, basis))
    return true
  })
}

/** Klein label voor in de agenda; opent de details. */
export function ActiviteitPil({ a, open, className }: { a: Activiteit; open: (a: Activiteit) => void; className?: string }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); open(a) }}
      className={cn('flex w-full min-w-0 items-center gap-1.5 rounded-md bg-[color-mix(in_srgb,var(--krijt)_35%,var(--surface))] px-1.5 py-0.5 text-left text-xs font-semibold text-ink hover:brightness-95', className)}>
      <CalendarRange className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{a.naam}</span>
    </button>
  )
}

/** Details van een activiteit. */
export function ActiviteitVenster({ a, sluit }: { a: Activiteit | null; sluit: () => void }) {
  const { basis, rol } = useMij()
  if (!a) return null
  const begeleiders = a.leerkrachten.map((id) => lkNaam(basis.leerkracht.get(id))).filter(Boolean)
  return (
    <Venster open sluit={sluit} titel={a.naam}>
      <dl className="space-y-3 text-sm">
        <div className="flex items-start gap-2.5"><CalendarRange className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /><div><dt className="sr-only">Wanneer</dt><dd className="font-medium first-letter:uppercase">{periodeTekst(a)}</dd></div></div>
        <div className="flex items-start gap-2.5"><Clock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /><div><dt className="sr-only">Uren</dt><dd className="first-letter:uppercase">{tijdTekst(a)}</dd></div></div>
        {a.plaats && <div className="flex items-start gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /><div><dt className="sr-only">Plaats</dt><dd>{a.plaats}</dd></div></div>}
        {rol !== 'leerling' && rol !== 'ouder' && <div className="flex items-start gap-2.5"><UsersRound className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /><div><dt className="sr-only">Voor wie</dt><dd>Voor {wieTekst(a, basis)}{begeleiders.length ? ` · begeleiding: ${begeleiders.join(', ')}` : ''}</dd></div></div>}
        {(rol === 'leerling' || rol === 'ouder') && begeleiders.length > 0 && <div className="flex items-start gap-2.5"><UsersRound className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /><div><dt className="sr-only">Begeleiding</dt><dd>Begeleiding: {begeleiders.join(', ')}</dd></div></div>}
      </dl>
      {a.uitleg && <p className="mt-4 whitespace-pre-wrap leading-relaxed">{a.uitleg}</p>}
      <p className="mt-4 text-xs text-muted">Lessen tijdens de activiteit vallen weg voor wie meedoet.</p>
    </Venster>
  )
}

/* ═════════ Beheer ═════════ */
type Vorm = { id?: string; naam: string; van: string; tot: string; heleDag: boolean; begin: string; einde: string; plaats: string; uitleg: string; klassen: string[]; jaren: string[]; leerlingen: string[]; leerkrachten: string[]; bericht: boolean }
const leeg = (): Vorm => ({ naam: '', van: vandaag(), tot: vandaag(), heleDag: true, begin: '08:25', einde: '15:30', plaats: '', uitleg: '', klassen: [], jaren: [], leerlingen: [], leerkrachten: [], bericht: true })

export function ActiviteitBeheer() {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [vorm, setVorm] = useState<Vorm | null>(null)
  const [wis, setWis] = useState<Activiteit | null>(null)
  const [bekijk, setBekijk] = useState<Activiteit | null>(null)
  const v = vandaag()
  const komend = basis.activiteiten.filter((a) => a.tot >= v)
  const voorbij = basis.activiteiten.filter((a) => a.tot < v).reverse()
  const verwijder = async () => {
    if (!wis) return
    try { check(await supabase.from('activiteiten').delete().eq('id', wis.id)); await qc.invalidateQueries({ queryKey: ['basis'] }); meld(`${wis.naam} verwijderd`) } catch (e) { meld((e as Error).message, true) }
    setWis(null)
  }
  const rij = (a: Activiteit) => (
    <li key={a.id} className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-2/60">
      <button type="button" onClick={() => setBekijk(a)} className="min-w-0 flex-1 text-left">
        <p className="font-medium">{a.naam}</p>
        <p className="text-sm text-muted"><span className="first-letter:uppercase">{periodeTekst(a)}</span> · {tijdTekst(a)} · voor {wieTekst(a, basis)}</p>
      </button>
      <Knop variant="rand" klein aria-label={`${a.naam} bewerken`} onClick={() => setVorm({
        id: a.id, naam: a.naam, van: a.van, tot: a.tot, heleDag: !a.begin_tijd, begin: a.begin_tijd?.slice(0, 5) ?? '08:25', einde: a.eind_tijd?.slice(0, 5) ?? '15:30',
        plaats: a.plaats ?? '', uitleg: a.uitleg ?? '', klassen: a.klassen, jaren: a.jaren, leerlingen: a.leerlingen, leerkrachten: a.leerkrachten, bericht: false,
      })}><Pencil className="size-4" /></Knop>
      <Knop variant="rand" klein aria-label={`${a.naam} verwijderen`} onClick={() => setWis(a)}><Trash2 className="size-4" /></Knop>
    </li>
  )
  return (
    <div className="space-y-4">
      <Kaart titel="Activiteiten" actie={<Knop klein onClick={() => setVorm(leeg())}><Plus className="size-4" />Activiteit</Knop>}>
        <p className="mb-3 text-sm text-muted">Uitstappen, sportdagen, stages… voor enkele klassen, jaren of leerlingen. Hun lessen tijdens de activiteit vallen weg, net als de lessen van de begeleidende leerkrachten.</p>
        {komend.length ? <ul className="-mx-2">{komend.map(rij)}</ul> : <p className="py-4 text-center text-sm text-muted">Geen komende activiteiten.</p>}
        {voorbij.length > 0 && (
          <details className="mt-3">
            <summary className="min-h-9 cursor-pointer py-1.5 text-sm font-medium text-muted">Voorbij ({voorbij.length})</summary>
            <ul className="-mx-2 opacity-70">{voorbij.map(rij)}</ul>
          </details>
        )}
      </Kaart>
      {vorm && <ActiviteitVorm begin={vorm} sluit={() => setVorm(null)} />}
      <ActiviteitVenster a={bekijk} sluit={() => setBekijk(null)} />
      <Venster open={!!wis} sluit={() => setWis(null)} titel="Activiteit verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWis(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={verwijder}>Verwijderen</Knop></>}>
        <p>“{wis?.naam}” verdwijnt uit de agenda. De lessen gaan dan weer gewoon door.</p>
      </Venster>
    </div>
  )
}

function ActiviteitVorm({ begin, sluit }: { begin: Vorm; sluit: () => void }) {
  const { basis, ik, rol } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [f, setF] = useState(begin)
  const [zoek, setZoek] = useState('')
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const jaren = useMemo(() => perJaar(basis.klassen, (k) => k.naam), [basis.klassen])
  const wissel = <K extends 'klassen' | 'jaren' | 'leerlingen'>(veld: K, w: string) => setF((x) => ({ ...x, [veld]: x[veld].includes(w) ? x[veld].filter((y) => y !== w) : [...x[veld], w] }))
  const gevonden = zoek.trim().length >= 2 ? basis.profielen.filter((p) => p.rol === 'leerling' && !f.leerlingen.includes(p.id) && `${naam(p)} ${basis.klas.get(p.klas_id ?? '')?.naam ?? ''}`.toLowerCase().includes(zoek.trim().toLowerCase())).slice(0, 8) : []

  // Wie doet mee (leerlingen) en welke lessen vallen weg
  const deelnemers = basis.profielen.filter((p) => p.rol === 'leerling' && (f.leerlingen.includes(p.id) || (p.klas_id && (f.klassen.includes(p.klas_id) || f.jaren.includes(jaarVan(basis.klas.get(p.klas_id)?.naam ?? ''))))))
  const tijdelijk: Activiteit = { id: 'x', naam: f.naam, van: f.van, tot: f.tot, begin_tijd: f.heleDag ? null : f.begin, eind_tijd: f.heleDag ? null : f.einde, plaats: null, uitleg: null, klassen: f.klassen, jaren: f.jaren, leerlingen: f.leerlingen, leerkrachten: f.leerkrachten }
  const geraakt = useMemo(() => {
    const uit: { lesgroep: string; leerkrachten: string[]; datum: string; lesuur: number; begeleid: boolean; lk: string[] }[] = []
    for (let d = f.van, n = 0; d <= f.tot && n < 40; d = plusDagen(d, 1), n++) {
      if (ISO_WEEKDAG(d) > 5 || basis.vakantieOp(d)) continue
      const vrijVanaf = basis.vakantieVanaf(d)?.lesuur ?? 99
      for (const s of basis.rooster.filter((x) => x.weekdag === ISO_WEEKDAG(d) && x.lesuur < vrijVanaf && overlaptLesuur(tijdelijk, x.lesuur))) {
        const lk = basis.lkVanSlot(s)
        const klas = klasDoetMee(tijdelijk, basis.lesgroep.get(s.lesgroep_id)?.klas_id, basis)
        const begeleid = lk.length > 0 && lk.every((k) => f.leerkrachten.includes(k.id))
        if (klas || begeleid) uit.push({ lesgroep: s.lesgroep_id, leerkrachten: lk.map((k) => k.profiel_id).filter((x): x is string => !!x), datum: d, lesuur: s.lesuur, begeleid: !klas, lk: lk.map((k) => k.id) })
      }
    }
    return uit
  }, [f, basis]) // eslint-disable-line react-hooks/exhaustive-deps

  const bewaar = async () => {
    if (!f.naam.trim()) return setFout('Geef de activiteit een naam.')
    if (f.tot < f.van) return setFout('De einddatum ligt vóór de begindatum.')
    if (!f.heleDag && f.einde <= f.begin) return setFout('Het einduur ligt vóór het beginuur.')
    if (!f.klassen.length && !f.jaren.length && !f.leerlingen.length && !f.leerkrachten.length) return setFout('Kies voor wie de activiteit is.')
    setFout('')
    setBezig(true)
    try {
      const rij = { naam: f.naam.trim(), van: f.van, tot: f.tot, begin_tijd: f.heleDag ? null : f.begin, eind_tijd: f.heleDag ? null : f.einde, plaats: f.plaats.trim() || null, uitleg: f.uitleg.trim() || null, klassen: f.klassen, jaren: f.jaren, leerlingen: f.leerlingen, leerkrachten: f.leerkrachten }
      check(f.id ? await supabase.from('activiteiten').update(rij).eq('id', f.id) : await supabase.from('activiteiten').insert(rij))
      await qc.invalidateQueries({ queryKey: ['basis'] })
      let verstuurd = 0
      if (f.bericht) {
        const lln = deelnemers.map((p) => p.id)
        const ouders = lln.length ? ((await supabase.from('ouder_kind').select('ouder_id').in('kind_id', lln)).data ?? []).map((r) => r.ouder_id as string) : []
        const lk = [...f.leerkrachten.map((id) => basis.leerkracht.get(id)?.profiel_id), ...geraakt.flatMap((g) => g.leerkrachten)].filter((x): x is string => !!x && x !== ik.id)
        const aan = [...new Set([...lln, ...ouders, ...lk])]
        const begeleiders = f.leerkrachten.map((id) => lkNaam(basis.leerkracht.get(id))).filter(Boolean)
        const inhoud = [
          `${f.id ? 'Aangepast: ' : ''}${rij.naam}`,
          `Wanneer: ${periodeTekst({ ...tijdelijk })}, ${tijdTekst(tijdelijk)}`,
          rij.plaats && `Waar: ${rij.plaats}`,
          `Voor: ${wieTekst(tijdelijk, basis)}`,
          begeleiders.length ? `Begeleiding: ${begeleiders.join(', ')}` : '',
          rij.uitleg ?? '',
          'De lessen tijdens de activiteit vallen weg; dat staat al in het lessenrooster.',
          rol === 'admin' ? 'De directie' : naam(ik),
        ].filter(Boolean).join('\n\n')
        if (aan.length) { check(await supabase.rpc('stuur_bericht', { p_ontvangers: aan, p_onderwerp: `Activiteit: ${rij.naam} (${fmt(f.van, 'd/M')})`, p_inhoud: inhoud })); verstuurd = aan.length }

        // Andere klassen bij wie een les wegvalt omdat hun leerkracht begeleidt: een roosterwijziging per klas
        const perKlas = new Map<string, typeof geraakt>()
        for (const g of geraakt.filter((x) => x.begeleid)) {
          const k = basis.lesgroep.get(g.lesgroep)?.klas_id
          if (k) perKlas.set(k, [...(perKlas.get(k) ?? []), g])
        }
        for (const [klasId, lijst] of perKlas) {
          const kl = basis.profielen.filter((p) => p.rol === 'leerling' && p.klas_id === klasId && !lln.includes(p.id)).map((p) => p.id)
          if (!kl.length) continue
          const ou = ((await supabase.from('ouder_kind').select('ouder_id').in('kind_id', kl)).data ?? []).map((r) => r.ouder_id as string)
          const regels = [...lijst].sort((a, b) => a.datum.localeCompare(b.datum) || a.lesuur - b.lesuur)
            .map((g) => `• ${basis.vakVan(g.lesgroep)?.naam ?? 'Les'}: ${fmt(g.datum, 'EEEE d MMMM')}, ${g.lesuur}e lesuur`)
          const wie = [...new Set(lijst.flatMap((g) => g.lk))].map((id) => lkNaam(basis.leerkracht.get(id))).filter(Boolean)
          const ontv = [...new Set([...kl, ...ou])]
          check(await supabase.rpc('stuur_bericht', {
            p_ontvangers: ontv,
            p_onderwerp: `Roosterwijziging ${basis.klas.get(klasId)?.naam ?? ''}: ${regels.length === 1 ? 'les valt weg' : 'lessen vallen weg'}`,
            p_inhoud: [`Deze ${regels.length === 1 ? 'les valt' : 'lessen vallen'} weg omdat ${wie.join(' en ')} ${rij.naam} ${wie.length === 1 ? 'begeleidt' : 'begeleiden'}:`, regels.join('\n'), 'Dit staat al in het lessenrooster.', rol === 'admin' ? 'De directie' : naam(ik)].join('\n\n'),
          }))
          verstuurd += ontv.length
        }
      }
      meld(`${rij.naam} ${f.id ? 'aangepast' : 'toegevoegd'}${verstuurd ? `. Bericht verstuurd naar ${verstuurd} ${verstuurd === 1 ? 'persoon' : 'personen'}.` : ''}`)
      sluit()
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }

  const chip = (aan: boolean, label: string, klik: () => void, key: string) => (
    <button key={key} type="button" aria-pressed={aan} onClick={klik}
      className={cn('min-h-9 rounded-lg border px-3 text-sm font-medium', aan ? 'border-bord bg-bord-soft text-bord' : 'border-line bg-surface text-muted hover:text-ink')}>{label}</button>
  )
  const lessenWeg = new Set(geraakt.map((g) => `${g.lesgroep}`)).size
  return (
    <Venster open sluit={sluit} breed titel={f.id ? 'Activiteit bewerken' : 'Nieuwe activiteit'}
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop bezig={bezig} onClick={bewaar}>Bewaren</Knop></>}>
      <div className="space-y-4">
        <Veld label="Naam" verplicht><Invoer value={f.naam} onChange={(e) => setF({ ...f, naam: e.target.value })} placeholder="Bv. Uitstap naar Brussel, sportdag, stage" maxLength={120} autoFocus={!f.id} /></Veld>
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Van"><Invoer type="date" value={f.van} onChange={(e) => setF({ ...f, van: e.target.value, tot: f.tot < e.target.value ? e.target.value : f.tot })} /></Veld>
          <Veld label="Tot en met"><Invoer type="date" value={f.tot} min={f.van} onChange={(e) => setF({ ...f, tot: e.target.value })} /></Veld>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={f.heleDag} onChange={(e) => setF({ ...f, heleDag: e.target.checked })} className="size-5 accent-[var(--bord)]" />Hele dag
          </label>
          {!f.heleDag && <>
            <Veld label="Van" className="w-32"><Invoer type="time" value={f.begin} onChange={(e) => setF({ ...f, begin: e.target.value })} /></Veld>
            <Veld label="Tot" className="w-32"><Invoer type="time" value={f.einde} onChange={(e) => setF({ ...f, einde: e.target.value })} /></Veld>
          </>}
        </div>
        <Veld label="Plaats (optioneel)"><Invoer value={f.plaats} onChange={(e) => setF({ ...f, plaats: e.target.value })} maxLength={200} placeholder="Bv. Atomium, Brussel" /></Veld>
        <Veld label="Uitleg (optioneel)" hint="Wat meebrengen, vertrek en terugkomst, kostprijs…"><Tekstvak value={f.uitleg} onChange={(e) => setF({ ...f, uitleg: e.target.value })} maxLength={4000} className="min-h-24" /></Veld>

        <fieldset className="space-y-3 rounded-xl border border-line p-3">
          <legend className="px-1 text-sm font-semibold">Voor wie</legend>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted uppercase">Hele jaren</p>
            <div className="flex flex-wrap gap-1.5">{jaren.filter(([j]) => j).map(([j]) => chip(f.jaren.includes(j), jaarLabel(j), () => wissel('jaren', j), j))}</div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted uppercase">Klassen</p>
            <div className="space-y-1.5">
              {jaren.map(([j, klassen]) => (
                <div key={j} className="flex flex-wrap gap-1.5">{klassen.map((k) => chip(f.klassen.includes(k.id) || f.jaren.includes(j), k.naam, () => !f.jaren.includes(j) && wissel('klassen', k.id), k.id))}</div>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted uppercase">Losse leerlingen</p>
            <div className="mb-1.5 flex flex-wrap gap-1.5" aria-live="polite">
              {f.leerlingen.map((id) => {
                const p = basis.profiel.get(id)
                return <span key={id} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-surface-2 pr-1 pl-2.5 text-sm">{naam(p)} <span className="text-xs text-muted">{basis.klas.get(p?.klas_id ?? '')?.naam}</span><button type="button" onClick={() => wissel('leerlingen', id)} className="flex size-8 items-center justify-center rounded-md text-muted hover:text-ink" aria-label={`${naam(p)} weghalen`}>×</button></span>
              })}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted" aria-hidden />
              <Invoer value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek een leerling…" className="pl-9" aria-label="Zoek een leerling" />
            </div>
            {gevonden.length > 0 && (
              <ul className="mt-1 rounded-xl border border-line">
                {gevonden.map((p) => <li key={p.id}><button type="button" onClick={() => { wissel('leerlingen', p.id); setZoek('') }} className="flex min-h-10 w-full items-center justify-between px-3 text-left text-sm hover:bg-surface-2">{naam(p)}<span className="text-xs text-muted">{basis.klas.get(p.klas_id ?? '')?.naam}</span></button></li>)}
              </ul>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted uppercase">Begeleidende leerkrachten</p>
            <LeerkrachtKiezer gekozen={f.leerkrachten} zet={(ids) => setF({ ...f, leerkrachten: ids })} label="Begeleider toevoegen" />
          </div>
          <p className="text-sm text-muted" role="status">{deelnemers.length} {deelnemers.length === 1 ? 'leerling' : 'leerlingen'}{f.leerkrachten.length ? `, ${f.leerkrachten.length} ${f.leerkrachten.length === 1 ? 'begeleider' : 'begeleiders'}` : ''} · {geraakt.length ? `${geraakt.length} ${geraakt.length === 1 ? 'les valt' : 'lessen vallen'} weg (${lessenWeg} ${lessenWeg === 1 ? 'vak' : 'vakken'})` : 'geen lessen vallen weg'}</p>
        </fieldset>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-2.5">
          <input type="checkbox" checked={f.bericht} onChange={(e) => setF({ ...f, bericht: e.target.checked })} className="mt-0.5 size-5 shrink-0 accent-[var(--bord)]" />
          <span className="text-sm"><span className="block font-medium">{f.id ? 'Bericht sturen over de wijziging' : 'Bericht sturen'}</span><span className="text-muted">Naar de leerlingen, hun ouders, de begeleiders en de leerkrachten van wie een les wegvalt.</span></span>
        </label>
        {fout && <p className="text-sm font-medium text-rood" role="alert">{fout}</p>}
      </div>
    </Venster>
  )
}
