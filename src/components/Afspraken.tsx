import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarHeart, Check, Clock, MapPin, Repeat, Search, Trash2, UserRound, UsersRound, X } from 'lucide-react'
import { useMij } from '../lib/data'
import { HERHAAL, tijdTekst, useAfsprakenData, useAntwoord, type AfspraakOp } from '../lib/afspraken'
import { check, supabase } from '../lib/supabase'
import type { Afspraak, Antwoord, Herhaal } from '../lib/types'
import { aantal, cn, fmt, jaarLabel, naam, perJaar, vandaag } from '../lib/utils'
import { Invoer, Keuze, Knop, Schakelaar, Tekstvak, Veld, Venster, useMeld } from './ui'

export type AfspraakOpen = { a?: Afspraak; datum?: string } | null

const kleur = 'bg-[color-mix(in_srgb,var(--bord)_16%,var(--surface))]'

/** Kleine knop in de agenda */
export function AfspraakPil({ x, open, className, zonderUur }: { x: AfspraakOp; open: (o: AfspraakOpen) => void; className?: string; zonderUur?: boolean }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); open({ a: x.a, datum: x.datum }) }}
      aria-label={`Afspraak: ${x.a.titel}, ${tijdTekst(x.a)}${x.a.plaats ? `, ${x.a.plaats}` : ''}`}
      className={cn('flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-xs font-semibold text-ink hover-tegel', kleur, className)}>
      <CalendarHeart className="size-3.5 shrink-0 text-bord" aria-hidden />
      {x.a.begin_tijd && !zonderUur && <span className="shrink-0 font-normal text-muted num">{x.a.begin_tijd.slice(0, 5)}</span>}
      <span className="truncate">{x.a.titel}</span>
      {zonderUur && x.a.plaats && <span className="ml-auto shrink-0 pl-1 font-normal text-muted">{x.a.plaats}</span>}
    </button>
  )
}

const herhaalTekst = (a: Pick<Afspraak, 'herhaal' | 'herhaal_tot'>) =>
  a.herhaal === 'nooit' ? '' : `${HERHAAL.find((h) => h.w === a.herhaal)?.label}${a.herhaal_tot ? ` tot en met ${fmt(a.herhaal_tot, 'd MMMM yyyy')}` : ''}`

/** Bekijken (uitnodiging beantwoorden) of zelf maken en aanpassen */
export function AfspraakVenster({ open, sluit }: { open: AfspraakOpen; sluit: () => void }) {
  const { ik } = useMij()
  if (!open) return null
  if (open.a && open.a.eigenaar_id !== ik.id) return <AfspraakBekijken a={open.a} datum={open.datum} sluit={sluit} />
  return <AfspraakBewerken a={open.a} datum={open.datum} sluit={sluit} />
}

function AfspraakBekijken({ a, datum, sluit }: { a: Afspraak; datum?: string; sluit: () => void }) {
  const { ik, doel, basis } = useMij()
  const data = useAfsprakenData().data
  const antwoord = useAntwoord()
  const meld = useMeld()
  const mijn = data?.genodigden.find((g) => g.afspraak_id === a.id && g.profiel_id === ik.id)
  const kind = doel && doel.id !== ik.id ? data?.genodigden.find((g) => g.afspraak_id === a.id && g.profiel_id === doel.id) : undefined
  const organisator = basis.profiel.get(a.eigenaar_id)
  const zeg = async (w: Antwoord) => {
    try { await antwoord(a.id, ik.id, w); meld(w === 'ja' ? 'Je komt: de afspraak staat nu in je agenda' : 'Je komt niet'); if (w === 'nee') sluit() } catch (e) { meld((e as Error).message, true) }
  }
  return (
    <Venster open sluit={sluit} titel={a.titel}
      voet={mijn ? <>
        <Knop variant="rand" onClick={() => zeg('nee')} aria-pressed={mijn.antwoord === 'nee'} className={cn(mijn.antwoord === 'nee' && 'ring-2 ring-rood')}><X className="size-4" />Ik kom niet</Knop>
        <Knop onClick={() => zeg('ja')} aria-pressed={mijn.antwoord === 'ja'} disabled={mijn.antwoord === 'ja'}><Check className="size-4" />{mijn.antwoord === 'ja' ? 'Je komt' : 'Ik kom'}</Knop>
      </> : <Knop variant="rand" onClick={sluit}>Sluiten</Knop>}>
      <AfspraakDetails a={a} datum={datum} />
      <p className="mt-3 flex items-center gap-2 text-sm"><UserRound className="size-4 text-muted" aria-hidden />{a.eigenaar_id === doel?.id ? `Afspraak van ${doel.voornaam}` : `Uitnodiging van ${naam(organisator)}`}</p>
      {mijn?.antwoord === 'open' && <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">Kom je? Pas als je ja zegt, verschijnt de afspraak in je agenda.</p>}
      {kind && <p className="mt-3 text-sm text-muted">{doel!.voornaam}: {kind.antwoord === 'ja' ? 'komt' : kind.antwoord === 'nee' ? 'komt niet' : 'heeft nog niet geantwoord'}</p>}
    </Venster>
  )
}

function AfspraakDetails({ a, datum }: { a: Afspraak; datum?: string }) {
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex gap-2"><Clock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /><dd className="first-letter:uppercase">{fmt(datum ?? a.datum, 'EEEE d MMMM yyyy')} · {tijdTekst(a)}</dd></div>
      {a.herhaal !== 'nooit' && <div className="flex gap-2"><Repeat className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /><dd>{herhaalTekst(a)}</dd></div>}
      {a.plaats && <div className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /><dd>{a.plaats}</dd></div>}
      {a.notitie && <dd className="whitespace-pre-line rounded-xl bg-surface-2 p-3">{a.notitie}</dd>}
    </dl>
  )
}

type Vorm = { titel: string; datum: string; heleDag: boolean; begin: string; einde: string; plaats: string; notitie: string; herhaal: Herhaal; tot: string; klassen: string[]; lesgroepen: string[]; personen: string[] }

function AfspraakBewerken({ a, datum, sluit }: { a?: Afspraak; datum?: string; sluit: () => void }) {
  const { ik, rol, basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const data = useAfsprakenData().data
  const magDelen = rol === 'leerkracht' || rol === 'admin'
  const [f, setF] = useState<Vorm>(() => a ? {
    titel: a.titel, datum: a.datum, heleDag: !a.begin_tijd, begin: a.begin_tijd?.slice(0, 5) ?? '14:00', einde: a.eind_tijd?.slice(0, 5) ?? '15:00',
    plaats: a.plaats ?? '', notitie: a.notitie ?? '', herhaal: a.herhaal, tot: a.herhaal_tot ?? '', klassen: a.klassen, lesgroepen: a.lesgroepen, personen: a.personen,
  } : { titel: '', datum: datum && datum >= vandaag() ? datum : vandaag(), heleDag: false, begin: '14:00', einde: '15:00', plaats: '', notitie: '', herhaal: 'nooit', tot: '', klassen: [], lesgroepen: [], personen: [] })
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const [zoek, setZoek] = useState('')
  const [wis, setWis] = useState(false)
  const jaren = useMemo(() => perJaar(basis.klassen, (k) => k.naam), [basis.klassen])
  const mijnLesgroepen = useMemo(() => (rol === 'leerkracht' ? basis.lesgroepen.filter((l) => basis.geeftLes(l.id, ik.id)) : [])
    .sort((x, y) => (basis.klas.get(x.klas_id)?.naam ?? '').localeCompare(basis.klas.get(y.klas_id)?.naam ?? '') || (basis.vak.get(x.vak_id)?.naam ?? '').localeCompare(basis.vak.get(y.vak_id)?.naam ?? '')), [basis, rol, ik.id])
  const gevonden = zoek.trim().length >= 2
    ? basis.profielen.filter((p) => p.id !== ik.id && p.rol !== 'ouder' && !f.personen.includes(p.id) && `${naam(p)} ${basis.klas.get(p.klas_id ?? '')?.naam ?? ''}`.toLowerCase().includes(zoek.trim().toLowerCase())).slice(0, 8)
    : []
  const wissel = (k: 'klassen' | 'lesgroepen' | 'personen', id: string) => setF({ ...f, [k]: f[k].includes(id) ? f[k].filter((x) => x !== id) : [...f[k], id] })
  const chip = (aan: boolean, label: string, klik: () => void, key: string) => (
    <button key={key} type="button" aria-pressed={aan} onClick={klik}
      className={cn('min-h-9 rounded-lg border px-3 text-sm font-medium', aan ? 'border-bord bg-bord-soft text-bord' : 'border-line bg-surface text-muted hover:text-ink')}>{label}</button>
  )
  const genodigden = a ? (data?.genodigden ?? []).filter((g) => g.afspraak_id === a.id) : []
  const perAntwoord = (w: Antwoord) => genodigden.filter((g) => g.antwoord === w)

  const bewaar = async () => {
    if (!f.titel.trim()) return setFout('Geef de afspraak een titel.')
    if (!f.datum) return setFout('Kies een dag.')
    if (!f.heleDag && f.einde <= f.begin) return setFout('Het einduur ligt vóór het beginuur.')
    if (f.herhaal !== 'nooit' && f.tot && f.tot < f.datum) return setFout('Herhalen tot een dag vóór de afspraak kan niet.')
    // Uitnodigen voor iets dat al voorbij is, heeft geen zin: niemand kan nog antwoorden
    const laatste = f.herhaal === 'nooit' ? f.datum : f.tot || '9999-12-31'
    if (magDelen && f.klassen.length + f.lesgroepen.length + f.personen.length > 0 && laatste < vandaag()) return setFout('Die dag is al voorbij. Kies een dag vanaf vandaag om iemand uit te nodigen.')
    setFout('')
    setBezig(true)
    try {
      const rij = {
        titel: f.titel.trim(), datum: f.datum, begin_tijd: f.heleDag ? null : f.begin, eind_tijd: f.heleDag ? null : f.einde,
        plaats: f.plaats.trim() || null, notitie: f.notitie.trim() || null, herhaal: f.herhaal, herhaal_tot: f.herhaal !== 'nooit' && f.tot ? f.tot : null,
        klassen: magDelen ? f.klassen : [], lesgroepen: magDelen ? f.lesgroepen : [], personen: magDelen ? f.personen : [],
      }
      check(a ? await supabase.from('afspraken').update(rij).eq('id', a.id) : await supabase.from('afspraken').insert(rij))
      await qc.invalidateQueries({ queryKey: ['afspraken'] })
      const gedeeld = rij.klassen.length + rij.lesgroepen.length + rij.personen.length > 0
      meld(a ? 'Afspraak aangepast' : gedeeld ? 'Afspraak gemaakt en uitnodigingen verstuurd' : 'Afspraak staat in je agenda')
      sluit()
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  const verwijder = async () => {
    if (!a) return
    if (!wis) return setWis(true)
    setBezig(true)
    try {
      check(await supabase.from('afspraken').delete().eq('id', a.id))
      await qc.invalidateQueries({ queryKey: ['afspraken'] })
      meld('Afspraak verwijderd')
      sluit()
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }

  return (
    <Venster open sluit={sluit} breed={magDelen} titel={a ? 'Afspraak bewerken' : 'Nieuwe afspraak'}
      voet={<>
        {a && <Knop variant="kaal" className="mr-auto px-3 text-rood" bezig={bezig && wis} onClick={verwijder}><Trash2 className="size-4" />{wis ? (a.herhaal !== 'nooit' ? 'Alle herhalingen wissen?' : 'Zeker verwijderen?') : <span className="hidden sm:inline">Verwijderen</span>}</Knop>}
        <Knop variant="rand" onClick={sluit}>Annuleren</Knop>
        <Knop bezig={bezig && !wis} onClick={bewaar}>{a ? 'Bewaren' : 'Inplannen'}</Knop>
      </>}>
      <div className="space-y-4">
        <Veld label="Titel" verplicht><Invoer value={f.titel} onChange={(e) => setF({ ...f, titel: e.target.value })} maxLength={120} placeholder="Bv. Tandarts, oudercontact, inhaaltoets" autoFocus={!a} /></Veld>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Veld label="Dag" className={cn('col-span-2', !f.heleDag && 'sm:col-span-1')} hint={f.datum && f.datum < vandaag() && f.herhaal === 'nooit' ? 'Die dag is al voorbij.' : undefined}><Invoer type="date" value={f.datum} onChange={(e) => setF({ ...f, datum: e.target.value })} /></Veld>
          {!f.heleDag && <>
            <Veld label="Van"><Invoer type="time" value={f.begin} onChange={(e) => setF({ ...f, begin: e.target.value })} /></Veld>
            <Veld label="Tot"><Invoer type="time" value={f.einde} onChange={(e) => setF({ ...f, einde: e.target.value })} /></Veld>
          </>}
        </div>
        <Schakelaar label="Hele dag" aan={f.heleDag} zet={(v) => setF({ ...f, heleDag: v })} />
        <div className={cn('grid gap-3', f.herhaal !== 'nooit' && 'sm:grid-cols-2')}>
          <Veld label="Herhalen">
            <Keuze value={f.herhaal} onChange={(e) => setF({ ...f, herhaal: e.target.value as Herhaal })}>{HERHAAL.map((h) => <option key={h.w} value={h.w}>{h.label}</option>)}</Keuze>
          </Veld>
          {f.herhaal !== 'nooit' && <Veld label="Tot en met (optioneel)"><Invoer type="date" value={f.tot} min={f.datum} onChange={(e) => setF({ ...f, tot: e.target.value })} /></Veld>}
        </div>
        <Veld label="Plaats (optioneel)"><Invoer value={f.plaats} onChange={(e) => setF({ ...f, plaats: e.target.value })} maxLength={200} placeholder="Bv. lokaal B12" /></Veld>
        <Veld label="Notitie (optioneel)"><Tekstvak value={f.notitie} onChange={(e) => setF({ ...f, notitie: e.target.value })} maxLength={4000} className="min-h-20" /></Veld>

        {magDelen && (
          <fieldset className="space-y-3 rounded-xl border border-line p-3">
            <legend className="px-1 text-sm font-semibold">Uitnodigen (optioneel)</legend>
            <p className="text-sm text-muted">Wie je uitnodigt, krijgt een melding en kiest zelf of hij komt. Pas dan staat de afspraak in zijn agenda.</p>
            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted uppercase">Hele klassen</p>
              <div className="space-y-1.5">{jaren.map(([j, klassen]) => <div key={j} className="flex flex-wrap gap-1.5" aria-label={jaarLabel(j)}>{klassen.map((k) => chip(f.klassen.includes(k.id), k.naam, () => wissel('klassen', k.id), k.id))}</div>)}</div>
            </div>
            {mijnLesgroepen.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted uppercase">Mijn lesgroepen</p>
                <div className="flex flex-wrap gap-1.5">{mijnLesgroepen.map((l) => chip(f.lesgroepen.includes(l.id) || f.klassen.includes(l.klas_id), `${basis.klas.get(l.klas_id)?.naam} · ${basis.vak.get(l.vak_id)?.naam}`, () => !f.klassen.includes(l.klas_id) && wissel('lesgroepen', l.id), l.id))}</div>
              </div>
            )}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted uppercase">Losse leerlingen of collega's</p>
              {f.personen.length > 0 && (
                <div className="mb-1.5 flex flex-wrap gap-1.5" aria-live="polite">
                  {f.personen.map((id) => {
                    const p = basis.profiel.get(id)
                    return <span key={id} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-surface-2 pr-1 pl-2.5 text-sm">{naam(p)} <span className="text-xs text-muted">{p?.rol === 'leerling' ? basis.klas.get(p.klas_id ?? '')?.naam : 'collega'}</span>
                      <button type="button" onClick={() => wissel('personen', id)} className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink" aria-label={`${naam(p)} niet uitnodigen`}><X className="size-3.5" /></button></span>
                  })}
                </div>
              )}
              <div className="relative">
                <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted" aria-hidden />
                <Invoer value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek een naam…" className="pl-9" aria-label="Zoek een leerling of collega" />
              </div>
              {gevonden.length > 0 && (
                <ul className="mt-1 rounded-xl border border-line">
                  {gevonden.map((p) => <li key={p.id}><button type="button" onClick={() => { wissel('personen', p.id); setZoek('') }} className="flex min-h-10 w-full items-center justify-between px-3 text-left text-sm hover:bg-surface-2">{naam(p)}<span className="text-xs text-muted">{p.rol === 'leerling' ? basis.klas.get(p.klas_id ?? '')?.naam : 'collega'}</span></button></li>)}
                </ul>
              )}
            </div>
          </fieldset>
        )}

        {a && genodigden.length > 0 && (
          <details className="rounded-xl border border-line p-3">
            <summary className="cursor-pointer text-sm font-semibold"><UsersRound className="mr-1.5 inline size-4 align-[-3px]" aria-hidden />{aantal(genodigden.length, 'genodigde', 'genodigden')} · {perAntwoord('ja').length} komen · {perAntwoord('nee').length} niet · {perAntwoord('open').length} nog geen antwoord</summary>
            <div className="mt-2 grid gap-3 text-sm sm:grid-cols-3">
              {([['ja', 'Komen'], ['nee', 'Komen niet'], ['open', 'Nog geen antwoord']] as const).map(([w, t]) => (
                <div key={w}>
                  <p className="mb-1 text-xs font-semibold text-muted uppercase">{t}</p>
                  <ul className="space-y-0.5">{perAntwoord(w).map((g) => <li key={g.profiel_id} className="truncate">{naam(basis.profiel.get(g.profiel_id))}</li>)}{!perAntwoord(w).length && <li className="text-muted">–</li>}</ul>
                </div>
              ))}
            </div>
          </details>
        )}
        {fout && <p className="text-sm font-medium text-rood" role="alert">{fout}</p>}
      </div>
    </Venster>
  )
}

/** Openstaande uitnodigingen (Vandaag): meteen ja of nee zeggen */
export function Uitnodigingen({ lijst, open, kanAntwoorden, voor }: { lijst: { a: Afspraak; g: { antwoord: Antwoord; profiel_id: string } }[]; open: (o: AfspraakOpen) => void; kanAntwoorden: boolean; voor?: string }) {
  const { basis } = useMij()
  const antwoord = useAntwoord()
  const meld = useMeld()
  const zichtbaar = lijst.filter(({ g }) => g.antwoord === 'open' || !kanAntwoorden)
  if (!zichtbaar.length) return null
  return (
    <section className="mb-4 rounded-2xl border border-bord/40 bg-surface p-4" aria-label="Uitnodigingen">
      <h2 className="mb-2 flex items-center gap-2 font-semibold"><CalendarHeart className="size-5 text-bord" aria-hidden />{voor ? `Uitnodigingen voor ${voor}` : zichtbaar.length === 1 ? 'Nieuwe uitnodiging' : `${zichtbaar.length} nieuwe uitnodigingen`}</h2>
      <ul className="divide-y divide-line">
        {zichtbaar.map(({ a, g }) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
            <button type="button" onClick={() => open({ a })} className="min-w-0 flex-1 text-left">
              <span className="block font-medium">{a.titel}</span>
              <span className="block text-sm text-muted"><span className="inline-block first-letter:uppercase">{fmt(a.datum, 'EEEE d MMMM')}</span> · {tijdTekst(a)}{a.plaats ? ` · ${a.plaats}` : ''} · van {naam(basis.profiel.get(a.eigenaar_id))}</span>
            </button>
            {kanAntwoorden ? (
              <span className="flex gap-2">
                <Knop variant="rand" klein onClick={async () => { try { await antwoord(a.id, g.profiel_id, 'nee'); meld(`${a.titel}: je komt niet`) } catch (e) { meld((e as Error).message, true) } }}><X className="size-4" />Ik kom niet</Knop>
                <Knop klein onClick={async () => { try { await antwoord(a.id, g.profiel_id, 'ja'); meld(`${a.titel} staat nu in je agenda`) } catch (e) { meld((e as Error).message, true) } }}><Check className="size-4" />Ik kom</Knop>
              </span>
            ) : (
              // Ouders zien wat hun kind antwoordde
              <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium',
                g.antwoord === 'ja' ? 'bg-bord-soft text-bord' : g.antwoord === 'nee' ? 'bg-rood-soft text-rood' : 'bg-surface-2 text-muted')}>
                {g.antwoord === 'ja' ? <Check className="size-4" aria-hidden /> : g.antwoord === 'nee' ? <X className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}
                {g.antwoord === 'ja' ? `${voor ?? 'Je kind'} komt` : g.antwoord === 'nee' ? `${voor ?? 'Je kind'} komt niet` : 'Nog niet geantwoord'}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Afspraken vandaag en morgen (Vandaag) */
export function AfsprakenLijst({ items, open }: { items: AfspraakOp[]; open: (o: AfspraakOpen) => void }) {
  if (!items.length) return null
  return (
    <ul className="mb-4 space-y-2" aria-label="Afspraken">
      {items.map((x) => (
        <li key={`${x.a.id}-${x.datum}`}>
          <button type="button" onClick={() => open({ a: x.a, datum: x.datum })} className={cn('flex w-full items-center gap-3 rounded-2xl border border-line px-4 py-3 text-left hover-tegel', kleur)}>
            <CalendarHeart className="size-5 shrink-0 text-bord" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{x.a.titel}</span>
              <span className="block text-sm text-muted"><span className="inline-block first-letter:uppercase">{x.datum === vandaag() ? 'vandaag' : fmt(x.datum, 'EEEE d MMMM')}</span> · {tijdTekst(x.a)}{x.a.plaats ? ` · ${x.a.plaats}` : ''}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
