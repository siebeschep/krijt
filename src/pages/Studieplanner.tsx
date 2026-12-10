import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarClock, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { useItems, useMij, useSessies, useStatus } from '../lib/data'
import { examensAlsItems, useExamens } from '../lib/examens'
import { check, supabase } from '../lib/supabase'
import { maakPlan, nodigeTijd, type PlanUitkomst } from '../lib/planner'
import type { AgendaItem, Studiesessie } from '../lib/types'
import { aantal, cn, dagLabel, DAGEN, dagenTot, minutenTekst, plusDagen, vandaag } from '../lib/utils'
import { Invoer, Kaart, Keuze, Knop, Laden, Leeg, PaginaKop, PctBalk, VakBlok, Veld, Venster, Vinkje, useMeld } from '../components/ui'

const VOLGORDE = ['1', '2', '3', '4', '5', '6', '0']
const som = (l: Studiesessie[]) => l.reduce((a, s) => a + s.minuten, 0)

function Cijfer({ titel, gepland, af, donker }: { titel: string; gepland: number; af: number; donker?: boolean }) {
  const rest = Math.max(0, gepland - af)
  return (
    <div className={cn('rounded-2xl p-5', donker ? 'bg-bord text-bord-ink' : 'border border-line bg-surface')}>
      <h2 className={cn('text-sm', donker ? 'opacity-85' : 'text-muted')}>{titel}</h2>
      <dl className="mt-2 grid grid-cols-3 gap-2">
        {[['Gepland', gepland], ['Afgewerkt', af], ['Resterend', rest]].map(([l, m]) => (
          <div key={l as string}>
            <dt className={cn('text-xs', donker ? 'opacity-85' : 'text-muted')}>{l}</dt>
            <dd className="text-xl leading-tight font-semibold num">{minutenTekst(m as number)}</dd>
          </div>
        ))}
      </dl>
      <div className={cn('mt-3 h-2 overflow-hidden rounded-full', donker ? 'bg-white/25' : 'bg-surface-2')} role="progressbar" aria-label={`${titel}: afgewerkt`} aria-valuemin={0} aria-valuemax={gepland || 1} aria-valuenow={af} aria-valuetext={`${minutenTekst(af)} van ${minutenTekst(gepland)} afgewerkt`}>
        <div className={cn('h-full rounded-full', donker ? 'bg-krijt' : 'bg-bord')} style={{ width: `${gepland ? (af / gepland) * 100 : 0}%` }} />
      </div>
    </div>
  )
}

export function Studieplanner() {
  const { doel, rol, basis, lesgroepIds } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const gewoon = useItems(vandaag(), plusDagen(vandaag(), 35), lesgroepIds)
  // Examens tellen mee als toetsen om voor te studeren
  const examenperiodes = basis.examenperiodes.filter((p) => p.tot >= vandaag() && p.van <= plusDagen(vandaag(), 35))
  const ex = useExamens(examenperiodes.map((p) => p.id))
  const items = useMemo(() => ({
    isLoading: gewoon.isLoading || (examenperiodes.length > 0 && ex.isLoading),
    data: gewoon.data && [...gewoon.data, ...examensAlsItems((ex.data ?? []).filter((e) => lesgroepIds.includes(e.lesgroep_id) && e.datum >= vandaag()), examenperiodes, basis)].sort((a, b) => a.datum.localeCompare(b.datum)),
  }), [gewoon.data, gewoon.isLoading, ex.data, ex.isLoading, lesgroepIds, basis]) // eslint-disable-line react-hooks/exhaustive-deps
  const status = useStatus(doel?.id)
  const sessies = useSessies(doel?.id)
  const [voorkeur, setVoorkeur] = useState<Record<string, number>>(doel?.studie_voorkeur ?? {})
  const [bezig, setBezig] = useState(false)
  const [tekort, setTekort] = useState<{ titel: string; minuten: number }[]>([])
  const [voorstel, setVoorstel] = useState<PlanUitkomst | null>(null)
  const [bewerk, setBewerk] = useState<Studiesessie | 'nieuw' | null>(null)
  const zelf = rol === 'leerling'

  useEffect(() => { if (doel) setVoorkeur(doel.studie_voorkeur ?? {}) }, [doel])

  const itemMap = useMemo(() => new Map((items.data ?? []).map((i) => [i.id, i])), [items.data])
  const klaarItems = status.data ?? new Set<string>()
  /** Een leermoment is af als het afgevinkt is, of als de taak zelf al afgevinkt is in Taken. */
  const taakAf = (s: Studiesessie) => !!s.item_id && itemMap.get(s.item_id)?.type === 'taak' && klaarItems.has(s.item_id)
  const isAf = (s: Studiesessie) => s.klaar || taakAf(s)
  const toetsen = (items.data ?? []).filter((i) => i.type === 'toets' && i.datum > vandaag())
  const alle = sessies.data ?? []
  const komend = alle.filter((s) => s.datum >= vandaag())
  const open = komend.filter((s) => !isAf(s))
  // Wat Krijt zelf plande en nog open staat (wordt vervangen bij opnieuw plannen); zelf ingeplande leermomenten blijven staan
  const openAuto = open.filter((s) => !s.handmatig)
  const heeftOpen = alle.some((s) => !s.klaar && !s.handmatig)
  const dagen = useMemo(() => [...new Set([...Array.from({ length: 14 }, (_, k) => plusDagen(vandaag(), k)), ...komend.map((s) => s.datum)])].sort(), [komend])

  const vandaagL = komend.filter((s) => s.datum === vandaag())
  const weekL = komend.filter((s) => dagenTot(s.datum) < 7)

  const pasToe = async (uit: PlanUitkomst) => {
    if (!doel) return
    setBezig(true)
    try {
      check(await supabase.from('studiesessies').delete().eq('leerling_id', doel.id).eq('klaar', false).eq('handmatig', false))
      if (uit.sessies.length) check(await supabase.from('studiesessies').insert(uit.sessies.map((s) => (s.item_id.startsWith('ex-')
        ? { ...s, item_id: null, examen_id: s.item_id.slice(3), leerling_id: doel.id }
        : { ...s, leerling_id: doel.id }))))
      setTekort(uit.tekort.map((t) => ({ titel: t.item.titel, minuten: t.minuten })))
      await qc.invalidateQueries({ queryKey: ['sessies', doel.id] })
      meld(uit.sessies.length ? `Studieplan opgeslagen: ${aantal(uit.sessies.length, 'leermoment', 'leermomenten')}, samen ${minutenTekst(uit.sessies.reduce((a, s) => a + s.minuten, 0))}` : 'Niets te plannen: geen toetsen of open taken.')
      setVoorstel(null)
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const plan = () => {
    if (!items.data) return
    const uit = maakPlan({ items: items.data, klaar: klaarItems, sessies: alle, voorkeur, vandaag: vandaag() })
    // Bestaat er al een plan met open leermomenten? Eerst tonen wat er verandert.
    if (heeftOpen) setVoorstel(uit)
    else pasToe(uit)
  }

  const bewaarVoorkeur = async (nieuw: Record<string, number>) => {
    setVoorkeur(nieuw)
    if (!zelf || !doel) return
    const res = await supabase.from('profielen').update({ studie_voorkeur: nieuw }).eq('id', doel.id)
    if (res.error) meld(res.error.message, true)
    else qc.invalidateQueries({ queryKey: ['basis'] })
  }

  const zetKlaar = async (s: Studiesessie, titel: string) => {
    if (!zelf) return
    qc.setQueryData<Studiesessie[]>(['sessies', doel?.id], (o) => o?.map((x) => (x.id === s.id ? { ...x, klaar: !x.klaar } : x)))
    const res = await supabase.from('studiesessies').update({ klaar: !s.klaar }).eq('id', s.id)
    if (res.error) { meld('Opslaan lukte niet. Probeer opnieuw.', true); qc.invalidateQueries({ queryKey: ['sessies', doel?.id] }) }
    else meld(s.klaar ? `${titel}: weer open` : `${titel}: afgewerkt`)
  }

  if (!doel) return <Leeg titel="Geen leerling gekozen" />

  const voorstelPerItem = voorstel
    ? [...new Set([...voorstel.sessies.map((s) => s.item_id), ...openAuto.map((s) => s.item_id ?? '')])].filter(Boolean).map((id) => ({
        id, item: itemMap.get(id),
        nieuw: voorstel.sessies.filter((s) => s.item_id === id).reduce((a, s) => a + s.minuten, 0),
        oud: som(openAuto.filter((s) => s.item_id === id)),
      }))
    : []

  return (
    <>
      <PaginaKop titel={zelf ? 'Studieplanner' : `Studieplanner van ${doel.voornaam}`}
        sub={zelf ? 'Plan zelf leermomenten in, of laat Krijt de rest verdelen over de dagen vóór elke toets, binnen de tijd die jij hebt.' : `Alleen ${doel.voornaam} kan dit plan aanpassen.`}
        acties={zelf && <><Knop variant="rand" onClick={() => setBewerk('nieuw')}><Plus className="size-4" />Zelf inplannen</Knop><Knop onClick={plan} bezig={bezig} disabled={items.isLoading || sessies.isLoading}>{heeftOpen ? <RefreshCw className="size-4" /> : <Sparkles className="size-4" />}{heeftOpen ? 'Opnieuw plannen' : 'Maak mijn plan'}</Knop></>} />

      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <Cijfer titel="Vandaag" gepland={som(vandaagL)} af={som(vandaagL.filter(isAf))} donker />
        <Cijfer titel="Komende 7 dagen" gepland={som(weekL)} af={som(weekL.filter(isAf))} />
        <div className="rounded-2xl border border-line bg-surface p-5 md:min-w-40">
          <h2 className="text-sm text-muted">Toetsen op komst</h2>
          <p className="mt-2 text-[28px] leading-none font-semibold num">{toetsen.length}</p>
          <p className="mt-1 text-xs text-muted">in de komende 5 weken</p>
        </div>
      </div>

      {tekort.length > 0 && (
        <div className="mb-4 flex gap-3 rounded-2xl border border-rood/30 bg-rood-soft p-4 text-sm" role="alert">
          <AlertTriangle className="size-5 shrink-0 text-rood" aria-hidden />
          <div>
            <p className="font-semibold text-rood">Niet genoeg tijd voor alles</p>
            <ul className="mt-1 list-disc pl-4">{tekort.map((t) => <li key={t.titel}>{t.titel}: {minutenTekst(t.minuten)} te kort</li>)}</ul>
            <p className="mt-1">Verhoog je beschikbare tijd hieronder en plan opnieuw.</p>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Kaart titel="Je studieplan">
          {sessies.isLoading || items.isLoading ? <Laden regels={5} /> : !komend.length ? (
            <Leeg icoon={<CalendarClock className="size-5" />} titel="Nog geen plan" tekst={zelf ? 'Plan zelf een leermoment in, of druk op “Maak mijn plan”. Je kan altijd opnieuw plannen als er toetsen bijkomen.' : 'Er is nog geen studieplan gemaakt.'}
              actie={zelf && <div className="flex flex-wrap justify-center gap-2"><Knop variant="rand" onClick={() => setBewerk('nieuw')}><Plus className="size-4" />Zelf inplannen</Knop><Knop onClick={plan} bezig={bezig}><Sparkles className="size-4" />Maak mijn plan</Knop></div>} />
          ) : (
            <ol className="space-y-5">
              {dagen.map((d) => {
                const lijst = komend.filter((s) => s.datum === d)
                const cap = voorkeur[String(new Date(d + 'T00:00').getDay())] ?? 60
                const toetsVandaag = toetsen.filter((t) => t.datum === d)
                if (!lijst.length && !toetsVandaag.length) return null
                return (
                  <li key={d}>
                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
                      <h3 className={cn('text-sm font-semibold first-letter:uppercase', d === vandaag() && 'text-bord')}>{dagLabel(d)}</h3>
                      <span className="text-xs text-muted num">{minutenTekst(som(lijst))} gepland · {minutenTekst(som(lijst.filter(isAf)))} afgewerkt · {minutenTekst(cap)} beschikbaar</span>
                    </div>
                    {toetsVandaag.map((t) => (
                      <p key={t.id} className="mb-1.5 rounded-lg bg-rood-soft px-2.5 py-1.5 text-xs font-semibold text-rood">Toets: {t.titel}</p>
                    ))}
                    <ul className="space-y-1.5">
                      {lijst.map((s) => {
                        const it = s.item_id ? itemMap.get(s.item_id) : undefined
                        const vak = it ? basis.vakVan(it.lesgroep_id) : s.lesgroep_id ? basis.vakVan(s.lesgroep_id) : undefined
                        const herhaling = it && it.type === 'toets' && dagenTot(it.datum) - dagenTot(d) === 1
                        const titel = it ? (herhaling ? `Herhalen: ${it.titel}` : it.titel) : s.titel || (vak ? `Studeren ${vak.naam}` : 'Studeren')
                        const af = isAf(s)
                        return (
                          <li key={s.id} className={cn('flex items-center gap-3 rounded-xl border border-line px-3 py-2', af && 'bg-surface-2/60')}>
                            <Vinkje aan={af} uit={!zelf || taakAf(s)} label={`${titel}, ${minutenTekst(s.minuten)}: ${af ? 'afgewerkt' : 'nog niet afgewerkt'}`} onClick={() => zetKlaar(s, titel)} />
                            <VakBlok vak={vak} />
                            <button type="button" disabled={!zelf} onClick={() => setBewerk(s)} aria-label={`${titel}, ${minutenTekst(s.minuten)}: aanpassen`}
                              className="min-w-0 flex-1 rounded-lg text-left enabled:hover:opacity-80 disabled:cursor-default">
                              <p className={cn('truncate text-sm font-medium', af && 'line-through opacity-70')} title={titel}>{titel}</p>
                              {(it || s.handmatig) && <p className="truncate text-xs text-muted">{[it && `${it.type === 'toets' ? 'Toets' : 'Taak'} ${dagLabel(it.datum, true).toLowerCase()}`, s.handmatig && 'zelf gepland', taakAf(s) ? 'taak al afgevinkt' : af && 'afgewerkt'].filter(Boolean).join(' · ')}</p>}
                            </button>
                            <span className="text-sm font-semibold whitespace-nowrap num">{minutenTekst(s.minuten)}</span>
                          </li>
                        )
                      })}
                    </ul>
                  </li>
                )
              })}
            </ol>
          )}
        </Kaart>

        <div className="space-y-4">
          <Kaart titel="Voorbereiding per toets">
            {!toetsen.length ? <p className="text-sm text-muted">Geen toetsen in de komende 5 weken.</p> : (
              <ul className="space-y-3">
                {toetsen.slice(0, 8).map((t) => {
                  const nodig = nodigeTijd(t)
                  const gedaan = som(alle.filter((s) => s.item_id === t.id && s.klaar))
                  const gepland = som(alle.filter((s) => s.item_id === t.id))
                  return (
                    <li key={t.id}>
                      <div className="flex items-center gap-2.5">
                        <VakBlok vak={basis.vakVan(t.lesgroep_id)} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium" title={t.titel}>{t.titel}</p>
                          <p className="text-xs text-muted">{dagLabel(t.datum, true)} · nodig {minutenTekst(nodig)} · gepland {minutenTekst(gepland)} · afgewerkt {minutenTekst(gedaan)}</p>
                        </div>
                      </div>
                      <div className="relative mt-1.5" aria-hidden>
                        <PctBalk pct={(gepland / nodig) * 100} kleur="color-mix(in srgb, var(--bord) 28%, transparent)" />
                        {gedaan > 0 && <div className="absolute inset-0"><PctBalk pct={(gedaan / nodig) * 100} kleur="var(--bord)" /></div>}
                      </div>
                      {gepland < nodig && <p className="mt-1 text-xs font-medium text-oranje">{minutenTekst(nodig - gepland)} nog niet ingepland</p>}
                    </li>
                  )
                })}
              </ul>
            )}
          </Kaart>

          <Kaart titel="Hoeveel tijd heb je?">
            <p className="mb-3 text-sm text-muted">Minuten studeertijd per dag. {zelf ? 'Plan daarna opnieuw.' : ''}</p>
            <ul className="space-y-2.5">
              {VOLGORDE.map((k) => (
                <li key={k} className="flex items-center gap-3">
                  <label htmlFor={`tijd-${k}`} className="w-20 text-sm font-medium capitalize">{DAGEN[Number(k)]}</label>
                  <input id={`tijd-${k}`} type="range" min={0} max={240} step={15} value={voorkeur[k] ?? 60} disabled={!zelf}
                    aria-valuetext={minutenTekst(voorkeur[k] ?? 60)}
                    onChange={(e) => setVoorkeur({ ...voorkeur, [k]: Number(e.target.value) })}
                    onPointerUp={() => bewaarVoorkeur(voorkeur)} onKeyUp={() => bewaarVoorkeur(voorkeur)}
                    className="h-2 flex-1 accent-[var(--bord)]" />
                  <span className="w-14 text-right text-sm num" aria-hidden>{minutenTekst(voorkeur[k] ?? 60)}</span>
                </li>
              ))}
            </ul>
          </Kaart>
        </div>
      </div>

      <Venster open={!!voorstel} sluit={() => setVoorstel(null)} titel="Nieuw studieplan" breed
        voet={<><Knop variant="rand" onClick={() => setVoorstel(null)}>Annuleren</Knop><Knop onClick={() => voorstel && pasToe(voorstel)} bezig={bezig}>Plan opslaan</Knop></>}>
        {voorstel && (
          <div className="space-y-4">
            <p>Je <b className="font-semibold">{aantal(openAuto.length, 'open leermoment', 'open leermomenten')}</b> ({minutenTekst(som(openAuto))}) {openAuto.length === 1 ? 'wordt' : 'worden'} vervangen door <b className="font-semibold">{voorstel.sessies.length} nieuwe</b> ({minutenTekst(voorstel.sessies.reduce((a, s) => a + s.minuten, 0))}). Wat je zelf inplande of al afvinkte blijft staan en telt mee.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted"><tr><th scope="col" className="py-1 font-medium">Toets of taak</th><th scope="col" className="py-1 text-right font-medium">Nu gepland</th><th scope="col" className="py-1 text-right font-medium">Nieuw</th></tr></thead>
                <tbody>
                  {voorstelPerItem.map(({ id, item, oud, nieuw }) => (
                    <tr key={id} className="border-t border-line">
                      <td className="py-1.5 pr-2">{item?.titel ?? 'Studeren'}{item && <span className="text-xs text-muted"> · {dagLabel(item.datum, true).toLowerCase()}</span>}</td>
                      <td className="py-1.5 text-right whitespace-nowrap text-muted num">{minutenTekst(oud)}</td>
                      <td className={cn('py-1.5 text-right font-semibold whitespace-nowrap num', nieuw !== oud && 'text-bord')}>{minutenTekst(nieuw)}{nieuw === 0 && oud > 0 ? ' (niet meer nodig)' : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {voorstel.tekort.length > 0 && (
              <p className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood">Te weinig tijd voor: {voorstel.tekort.map((t) => `${t.item.titel} (${minutenTekst(t.minuten)})`).join(', ')}.</p>
            )}
          </div>
        )}
      </Venster>
      {bewerk && doel && <LeermomentVenster sessie={bewerk} sluit={() => setBewerk(null)} leerlingId={doel.id}
        items={(items.data ?? []).filter((i) => i.datum >= vandaag() && (i.type === 'toets' || (i.type === 'taak' && !klaarItems.has(i.id))))} lesgroepIds={lesgroepIds} />}
    </>
  )
}

const DUUR = [15, 30, 45, 60, 75, 90, 120, 150, 180]

/** Zelf een leermoment inplannen of een bestaand aanpassen (dat blijft dan staan bij opnieuw plannen). */
function LeermomentVenster({ sessie, sluit, leerlingId, items, lesgroepIds }: { sessie: Studiesessie | 'nieuw'; sluit: () => void; leerlingId: string; items: AgendaItem[]; lesgroepIds: string[] }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const s = sessie === 'nieuw' ? null : sessie
  const [voor, setVoor] = useState(s ? (s.item_id && items.some((i) => i.id === s.item_id) ? s.item_id : '') : (items.find((i) => i.type === 'toets')?.id ?? items[0]?.id ?? ''))
  const [titel, setTitel] = useState(s?.titel ?? '')
  const [lesgroep, setLesgroep] = useState(s?.lesgroep_id ?? '')
  const [dag, setDag] = useState(s?.datum ?? vandaag())
  const [minuten, setMinuten] = useState(s?.minuten ?? 30)
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState('')
  const gekozen = items.find((i) => i.id === voor)
  const toetsen = items.filter((i) => i.type === 'toets')
  const taken = items.filter((i) => i.type === 'taak')
  const optie = (i: AgendaItem) => <option key={i.id} value={i.id}>{basis.vakVan(i.lesgroep_id)?.naam ? `${basis.vakVan(i.lesgroep_id)!.naam}: ` : ''}{i.titel} ({dagLabel(i.datum, true).toLowerCase()})</option>

  const klaar = async (fn: () => PromiseLike<Parameters<typeof check>[0]>, tekst: string) => {
    setBezig(true)
    try {
      check(await fn())
      await qc.invalidateQueries({ queryKey: ['sessies', leerlingId] })
      meld(tekst)
      sluit()
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  const bewaar = () => {
    if (!voor && !titel.trim()) return setFout('Geef je leermoment een naam, of kies een toets of taak.')
    if (dag < vandaag()) return setFout('Kies vandaag of een dag later.')
    if (gekozen && dag > gekozen.datum) return setFout(`Dat is na de ${gekozen.type === 'toets' ? 'toets' : 'deadline'} (${dagLabel(gekozen.datum, true).toLowerCase()}).`)
    const rij = {
      item_id: voor && !voor.startsWith('ex-') ? voor : null,
      examen_id: voor.startsWith('ex-') ? voor.slice(3) : null,
      titel: voor ? null : titel.trim(),
      lesgroep_id: voor ? null : lesgroep || null,
      datum: dag, minuten, handmatig: true,
    }
    const naam = gekozen?.titel ?? titel.trim()
    return klaar(() => s
      ? supabase.from('studiesessies').update(rij).eq('id', s.id)
      : supabase.from('studiesessies').insert({ ...rij, leerling_id: leerlingId }),
    `${naam}: ${minutenTekst(minuten)} ingepland op ${dagLabel(dag, true).toLowerCase()}`)
  }

  return (
    <Venster open sluit={sluit} titel={s ? 'Leermoment aanpassen' : 'Zelf inplannen'} rustig
      voet={<>
        {s && <Knop variant="gevaar" className="mr-auto" bezig={bezig} onClick={() => klaar(() => supabase.from('studiesessies').delete().eq('id', s.id), 'Leermoment verwijderd')}><Trash2 className="size-4" />Verwijderen</Knop>}
        <Knop variant="rand" onClick={sluit}>Annuleren</Knop>
        <Knop onClick={bewaar} bezig={bezig}>{s ? 'Bewaren' : 'Inplannen'}</Knop>
      </>}>
      <div className="space-y-4">
        {s && !s.handmatig && <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">Na aanpassen blijft dit leermoment staan als je opnieuw plant.</p>}
        <Veld label="Waarvoor?">
          <Keuze value={voor} onChange={(e) => { setVoor(e.target.value); setFout('') }}>
            {toetsen.length > 0 && <optgroup label="Toetsen en examens">{toetsen.map(optie)}</optgroup>}
            {taken.length > 0 && <optgroup label="Taken">{taken.map(optie)}</optgroup>}
            <option value="">Iets anders</option>
          </Keuze>
        </Veld>
        {!voor && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Veld label="Wat ga je doen?" verplicht>
              <Invoer value={titel} maxLength={120} placeholder="bv. Woordjes Frans herhalen" onChange={(e) => { setTitel(e.target.value); setFout('') }} />
            </Veld>
            <Veld label="Vak">
              <Keuze value={lesgroep} onChange={(e) => setLesgroep(e.target.value)}>
                <option value="">Geen vak</option>
                {lesgroepIds.map((id) => ({ id, vak: basis.vakVan(id) })).filter((x) => x.vak).sort((a, b) => a.vak!.naam.localeCompare(b.vak!.naam)).map((x) => <option key={x.id} value={x.id}>{x.vak!.naam}</option>)}
              </Keuze>
            </Veld>
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Veld label="Dag">
            <Invoer type="date" value={dag} min={vandaag()} max={gekozen?.datum} onChange={(e) => { setDag(e.target.value); setFout('') }} />
          </Veld>
          <Veld label="Hoe lang?">
            <Keuze value={minuten} onChange={(e) => setMinuten(Number(e.target.value))}>
              {[...new Set([...DUUR, minuten])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{minutenTekst(m)}</option>)}
            </Keuze>
          </Veld>
        </div>
        {fout && <p className="text-sm font-medium text-rood" role="alert">{fout}</p>}
      </div>
    </Venster>
  )
}
