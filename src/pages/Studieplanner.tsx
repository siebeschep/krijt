import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarClock, RefreshCw, Sparkles } from 'lucide-react'
import { useItems, useMij, useSessies, useStatus } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import { maakPlan, nodigeTijd } from '../lib/planner'
import type { Studiesessie } from '../lib/types'
import { cn, dagLabel, DAGEN, dagenTot, minutenTekst, plusDagen, vandaag } from '../lib/utils'
import { Kaart, Knop, Laden, Leeg, PaginaKop, PctBalk, VakBlok, Vinkje, useMeld } from '../components/ui'

const VOLGORDE = ['1', '2', '3', '4', '5', '6', '0']

export function Studieplanner() {
  const { doel, rol, basis, lesgroepIds } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const items = useItems(vandaag(), plusDagen(vandaag(), 35), lesgroepIds)
  const status = useStatus(doel?.id)
  const sessies = useSessies(doel?.id)
  const [voorkeur, setVoorkeur] = useState<Record<string, number>>(doel?.studie_voorkeur ?? {})
  const [bezig, setBezig] = useState(false)
  const [tekort, setTekort] = useState<{ titel: string; minuten: number }[]>([])
  const zelf = rol === 'leerling'

  useEffect(() => { if (doel) setVoorkeur(doel.studie_voorkeur ?? {}) }, [doel])

  const itemMap = useMemo(() => new Map((items.data ?? []).map((i) => [i.id, i])), [items.data])
  const toetsen = (items.data ?? []).filter((i) => i.type === 'toets' && i.datum > vandaag())
  const alle = sessies.data ?? []
  const komend = alle.filter((s) => s.datum >= vandaag())
  const dagen = useMemo(() => Array.from({ length: 14 }, (_, k) => plusDagen(vandaag(), k)), [])

  const plan = async () => {
    if (!doel || !items.data) return
    setBezig(true)
    try {
      const uit = maakPlan({ items: items.data, klaar: status.data ?? new Set(), sessies: alle, voorkeur, vandaag: vandaag() })
      check(await supabase.from('studiesessies').delete().eq('leerling_id', doel.id).eq('klaar', false))
      if (uit.sessies.length) check(await supabase.from('studiesessies').insert(uit.sessies.map((s) => ({ ...s, leerling_id: doel.id }))))
      setTekort(uit.tekort.map((t) => ({ titel: t.item.titel, minuten: t.minuten })))
      await qc.invalidateQueries({ queryKey: ['sessies', doel.id] })
      meld(uit.sessies.length ? `${uit.sessies.length} leermomenten gepland` : 'Niets om te plannen: geen toetsen of open taken.')
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }

  const bewaarVoorkeur = async (nieuw: Record<string, number>) => {
    setVoorkeur(nieuw)
    if (!zelf || !doel) return
    const res = await supabase.from('profielen').update({ studie_voorkeur: nieuw }).eq('id', doel.id)
    if (res.error) meld(res.error.message, true)
    else qc.invalidateQueries({ queryKey: ['basis'] })
  }

  const zetKlaar = async (s: Studiesessie) => {
    if (!zelf) return
    qc.setQueryData<Studiesessie[]>(['sessies', doel?.id], (o) => o?.map((x) => (x.id === s.id ? { ...x, klaar: !x.klaar } : x)))
    const res = await supabase.from('studiesessies').update({ klaar: !s.klaar }).eq('id', s.id)
    if (res.error) { meld(res.error.message, true); qc.invalidateQueries({ queryKey: ['sessies', doel?.id] }) }
  }

  if (!doel) return <Leeg titel="Geen leerling gekozen" />
  const vandaagMin = komend.filter((s) => s.datum === vandaag()).reduce((a, s) => a + s.minuten, 0)
  const vandaagKlaar = komend.filter((s) => s.datum === vandaag() && s.klaar).reduce((a, s) => a + s.minuten, 0)
  const weekMin = komend.filter((s) => dagenTot(s.datum) < 7).reduce((a, s) => a + s.minuten, 0)

  return (
    <>
      <PaginaKop titel="Studieplanner" sub={zelf ? 'Krijt spreidt je leerwerk over de dagen vóór elke toets, binnen de tijd die jij hebt.' : `Het studieplan van ${doel.voornaam}. Alleen ${doel.voornaam} kan het aanpassen.`}
        acties={zelf && <Knop onClick={plan} bezig={bezig} disabled={items.isLoading || sessies.isLoading}>{komend.length ? <RefreshCw className="size-4" /> : <Sparkles className="size-4" />}{komend.length ? 'Opnieuw plannen' : 'Maak mijn plan'}</Knop>} />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <div className="col-span-2 rounded-2xl bg-bord p-5 text-bord-ink md:col-span-1">
          <p className="text-sm opacity-80">Vandaag</p>
          <p className="mt-1 text-[40px] leading-none font-semibold num">{minutenTekst(vandaagMin)}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-krijt" style={{ width: `${vandaagMin ? (vandaagKlaar / vandaagMin) * 100 : 0}%` }} /></div>
          <p className="mt-1.5 text-xs opacity-80">{minutenTekst(vandaagKlaar)} gedaan</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-sm text-muted">Komende 7 dagen</p>
          <p className="mt-1 text-[28px] leading-none font-semibold num">{minutenTekst(weekMin)}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-sm text-muted">Toetsen op komst</p>
          <p className="mt-1 text-[28px] leading-none font-semibold num">{toetsen.length}</p>
        </div>
      </div>

      {tekort.length > 0 && (
        <div className="mb-4 flex gap-3 rounded-2xl border border-rood/30 bg-rood-soft p-4 text-sm" role="alert">
          <AlertTriangle className="size-5 shrink-0 text-rood" />
          <div>
            <p className="font-semibold text-rood">Niet genoeg tijd voor alles</p>
            <p className="mt-0.5">{tekort.map((t) => `${t.titel} (${minutenTekst(t.minuten)} te kort)`).join(', ')}. Verhoog je beschikbare tijd hieronder en plan opnieuw.</p>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Kaart titel="Je plan voor 2 weken">
          {sessies.isLoading || items.isLoading ? <Laden regels={5} /> : !komend.length ? (
            <Leeg icoon={<CalendarClock className="size-5" />} titel="Nog geen plan" tekst={zelf ? 'Druk op “Maak mijn plan”. Je kan altijd opnieuw plannen als er toetsen bijkomen.' : 'Er is nog geen studieplan gemaakt.'}
              actie={zelf && <Knop onClick={plan} bezig={bezig}><Sparkles className="size-4" />Maak mijn plan</Knop>} />
          ) : (
            <ol className="space-y-4">
              {dagen.map((d) => {
                const lijst = komend.filter((s) => s.datum === d)
                const cap = voorkeur[String(new Date(d + 'T00:00').getDay())] ?? 60
                const totaal = lijst.reduce((a, s) => a + s.minuten, 0)
                const toetsVandaag = toetsen.filter((t) => t.datum === d)
                if (!lijst.length && !toetsVandaag.length) return null
                return (
                  <li key={d}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2">
                      <h3 className={cn('text-sm font-semibold first-letter:uppercase', d === vandaag() && 'text-bord')}>{dagLabel(d)}</h3>
                      <span className="text-xs text-muted num">{minutenTekst(totaal)} van {minutenTekst(cap)}</span>
                    </div>
                    {toetsVandaag.map((t) => (
                      <p key={t.id} className="mb-1.5 flex items-center gap-2 rounded-lg bg-rood-soft px-2.5 py-1.5 text-xs font-semibold text-rood">
                        <span className="size-1.5 rounded-full bg-rood" />{t.titel}
                      </p>
                    ))}
                    <ul className="space-y-1.5">
                      {lijst.map((s) => {
                        const it = s.item_id ? itemMap.get(s.item_id) : undefined
                        const vak = it ? basis.vakVan(it.lesgroep_id) : undefined
                        const herhaling = it && it.type === 'toets' && dagenTot(it.datum) - dagenTot(d) === 1
                        return (
                          <li key={s.id} className={cn('flex items-center gap-3 rounded-xl border border-line px-3 py-2', s.klaar && 'opacity-55')}>
                            <Vinkje aan={s.klaar} uit={!zelf} label="Gedaan" onClick={() => zetKlaar(s)} />
                            <VakBlok vak={vak} />
                            <div className="min-w-0 flex-1">
                              <p className={cn('truncate text-sm font-medium', s.klaar && 'line-through')}>{it ? (herhaling ? `Herhalen: ${it.titel}` : it.titel) : 'Studeren'}</p>
                              {it && <p className="truncate text-xs text-muted">{it.type === 'toets' ? 'Toets' : 'Taak'} {dagLabel(it.datum, true).toLowerCase()}</p>}
                            </div>
                            <span className="text-sm font-semibold num">{minutenTekst(s.minuten)}</span>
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
                  const gedaan = alle.filter((s) => s.item_id === t.id && s.klaar).reduce((a, s) => a + s.minuten, 0)
                  const gepland = alle.filter((s) => s.item_id === t.id).reduce((a, s) => a + s.minuten, 0)
                  return (
                    <li key={t.id}>
                      <div className="flex items-center gap-2.5">
                        <VakBlok vak={basis.vakVan(t.lesgroep_id)} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{t.titel}</p>
                          <p className="text-xs text-muted">{dagLabel(t.datum, true)} · {minutenTekst(gepland)} gepland van {minutenTekst(nodig)}{gedaan ? ` · ${minutenTekst(gedaan)} gedaan` : ""}</p>
                        </div>
                      </div>
                      <div className="relative mt-1.5">
                        <PctBalk pct={(gepland / nodig) * 100} kleur="color-mix(in srgb, var(--bord) 28%, transparent)" />
                        {gedaan > 0 && <div className="absolute inset-0"><PctBalk pct={(gedaan / nodig) * 100} kleur="var(--bord)" /></div>}
                      </div>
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
                  <span className="w-20 text-sm font-medium capitalize">{DAGEN[Number(k)]}</span>
                  <input type="range" min={0} max={240} step={15} value={voorkeur[k] ?? 60} disabled={!zelf}
                    onChange={(e) => setVoorkeur({ ...voorkeur, [k]: Number(e.target.value) })}
                    onPointerUp={() => bewaarVoorkeur(voorkeur)} onKeyUp={() => bewaarVoorkeur(voorkeur)}
                    className="h-2 flex-1 accent-[var(--bord)]" aria-label={`Studietijd ${DAGEN[Number(k)]}`} />
                  <span className="w-14 text-right text-sm num">{minutenTekst(voorkeur[k] ?? 60)}</span>
                </li>
              ))}
            </ul>
          </Kaart>
        </div>
      </div>
    </>
  )
}
