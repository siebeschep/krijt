import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarClock, RefreshCw, Sparkles } from 'lucide-react'
import { useItems, useMij, useSessies, useStatus } from '../lib/data'
import { examensAlsItems, useExamens } from '../lib/examens'
import { check, supabase } from '../lib/supabase'
import { maakPlan, nodigeTijd, type PlanUitkomst } from '../lib/planner'
import type { Studiesessie } from '../lib/types'
import { cn, dagLabel, DAGEN, dagenTot, minutenTekst, plusDagen, vandaag } from '../lib/utils'
import { Kaart, Knop, Laden, Leeg, PaginaKop, PctBalk, VakBlok, Venster, Vinkje, useMeld } from '../components/ui'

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
  const heeftOpen = alle.some((s) => !s.klaar)
  const dagen = useMemo(() => Array.from({ length: 14 }, (_, k) => plusDagen(vandaag(), k)), [])

  const vandaagL = komend.filter((s) => s.datum === vandaag())
  const weekL = komend.filter((s) => dagenTot(s.datum) < 7)

  const pasToe = async (uit: PlanUitkomst) => {
    if (!doel) return
    setBezig(true)
    try {
      check(await supabase.from('studiesessies').delete().eq('leerling_id', doel.id).eq('klaar', false))
      if (uit.sessies.length) check(await supabase.from('studiesessies').insert(uit.sessies.map((s) => (s.item_id.startsWith('ex-')
        ? { ...s, item_id: null, examen_id: s.item_id.slice(3), leerling_id: doel.id }
        : { ...s, leerling_id: doel.id }))))
      setTekort(uit.tekort.map((t) => ({ titel: t.item.titel, minuten: t.minuten })))
      await qc.invalidateQueries({ queryKey: ['sessies', doel.id] })
      meld(uit.sessies.length ? `Studieplan opgeslagen: ${uit.sessies.length} leermomenten, samen ${minutenTekst(uit.sessies.reduce((a, s) => a + s.minuten, 0))}` : 'Niets te plannen: geen toetsen of open taken.')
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
    ? [...new Set([...voorstel.sessies.map((s) => s.item_id), ...open.map((s) => s.item_id ?? '')])].filter(Boolean).map((id) => ({
        id, item: itemMap.get(id),
        nieuw: voorstel.sessies.filter((s) => s.item_id === id).reduce((a, s) => a + s.minuten, 0),
        oud: som(open.filter((s) => s.item_id === id)),
      }))
    : []

  return (
    <>
      <PaginaKop titel={zelf ? 'Studieplanner' : `Studieplanner van ${doel.voornaam}`}
        sub={zelf ? 'Krijt verdeelt je leerwerk over de dagen vóór elke toets, binnen de tijd die jij hebt.' : `Alleen ${doel.voornaam} kan dit plan aanpassen.`}
        acties={zelf && <Knop onClick={plan} bezig={bezig} disabled={items.isLoading || sessies.isLoading}>{heeftOpen ? <RefreshCw className="size-4" /> : <Sparkles className="size-4" />}{heeftOpen ? 'Opnieuw plannen' : 'Maak mijn plan'}</Knop>} />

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
        <Kaart titel="Je plan voor 2 weken">
          {sessies.isLoading || items.isLoading ? <Laden regels={5} /> : !komend.length ? (
            <Leeg icoon={<CalendarClock className="size-5" />} titel="Nog geen plan" tekst={zelf ? 'Druk op “Maak mijn plan”. Je kan altijd opnieuw plannen als er toetsen bijkomen.' : 'Er is nog geen studieplan gemaakt.'}
              actie={zelf && <Knop onClick={plan} bezig={bezig}><Sparkles className="size-4" />Maak mijn plan</Knop>} />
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
                        const vak = it ? basis.vakVan(it.lesgroep_id) : undefined
                        const herhaling = it && it.type === 'toets' && dagenTot(it.datum) - dagenTot(d) === 1
                        const titel = it ? (herhaling ? `Herhalen: ${it.titel}` : it.titel) : 'Studeren'
                        const af = isAf(s)
                        return (
                          <li key={s.id} className={cn('flex items-center gap-3 rounded-xl border border-line px-3 py-2', af && 'bg-surface-2/60')}>
                            <Vinkje aan={af} uit={!zelf || taakAf(s)} label={`${titel}, ${minutenTekst(s.minuten)}: ${af ? 'afgewerkt' : 'nog niet afgewerkt'}`} onClick={() => zetKlaar(s, titel)} />
                            <VakBlok vak={vak} />
                            <div className="min-w-0 flex-1">
                              <p className={cn('truncate text-sm font-medium', af && 'line-through opacity-70')} title={titel}>{titel}</p>
                              {it && <p className="truncate text-xs text-muted">{it.type === 'toets' ? 'Toets' : 'Taak'} {dagLabel(it.datum, true).toLowerCase()}{taakAf(s) ? ' · taak al afgevinkt' : af ? ' · afgewerkt' : ''}</p>}
                            </div>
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
            <p>Je <b className="font-semibold">{open.length} open leermomenten</b> ({minutenTekst(som(open))}) worden vervangen door <b className="font-semibold">{voorstel.sessies.length} nieuwe</b> ({minutenTekst(voorstel.sessies.reduce((a, s) => a + s.minuten, 0))}). Wat je al afvinkte blijft staan en wordt niet opnieuw ingepland.</p>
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
    </>
  )
}
