import { Fragment, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarClock, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { lkNaam, lkNamen, useMij, useWijzigingen } from '../lib/data'
import { lessenOpDag, namenVan, type Les } from '../lib/rooster'
import { check, supabase } from '../lib/supabase'
import { aantal, cn, dagLabel, DAGEN, DAGEN_KORT, fmt, ISO_WEEKDAG, jaarLabel, perJaar, LESUREN, naam, pauzeNa, plusDagen, UREN, vandaag } from '../lib/utils'
import type { Roosterwijziging } from '../lib/types'
import { LeerkrachtKiezer, LesStatus, PauzeBalk, wijzigingTekst } from '../components/Rooster'
import { LesuurVenster } from '../components/LesuurVenster'
import { Invoer, Kaart, Keuze, Knop, Laden, Leeg, Segment, VakBlok, Veld, Venster, useMeld } from '../components/ui'

type Deel = 'week' | 'dag' | 'uren'

const kortNamen = (l: { voornaam: string; achternaam: string }[]) => (l.length ? (l[0].achternaam || l[0].voornaam) + (l.length > 1 ? ` +${l.length - 1}` : '') : '–')

export function RoosterBeheer() {
  const { basis } = useMij()
  const [deel, setDeel] = useState<Deel>(() => { try { const t = new URLSearchParams(location.search).get('tab'); return t === 'dag' || t === 'uren' ? t : 'week' } catch { return 'week' } })
  const [klasId, setKlasId] = useState(basis.klassen[0]?.id ?? '')
  return (
    <>
      <div className="mb-4 space-y-2 md:flex md:flex-wrap md:items-center md:gap-2 md:space-y-0">
        <Segment<Deel> scroll label="Onderdeel van het lessenrooster" waarde={deel} kies={setDeel} opties={[{ w: 'week', label: 'Weekrooster' }, { w: 'dag', label: 'Wijzigingen per dag' }, { w: 'uren', label: 'Lesuren en pauzes' }]} />
        {deel !== 'uren' && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" role="group" aria-label="Klas">
            {perJaar(basis.klassen, (k) => k.naam).map(([jaar, klassen]) => (
              <div key={jaar} className="flex flex-wrap items-center gap-1.5">
                {basis.klassen.length > 4 && <span className="text-xs font-semibold text-muted">{jaarLabel(jaar)}</span>}
                {klassen.map((k) => (
                  <button key={k.id} type="button" aria-pressed={klasId === k.id} onClick={() => setKlasId(k.id)}
                    className={cn('min-h-11 rounded-lg border px-3 text-sm font-medium', klasId === k.id ? 'border-bord bg-bord-soft text-bord' : 'border-line bg-surface text-muted hover:text-ink')}>
                    {k.naam}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      {deel === 'week' && <Weekrooster klasId={klasId} />}
      {deel === 'dag' && <Dagwijzigingen klasId={klasId} />}
      {deel === 'uren' && <Lesuren />}
    </>
  )
}

/* ───────── Vast weekrooster ───────── */
function Weekrooster({ klasId }: { klasId: string }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [cel, setCel] = useState<{ wd: number; u: number } | null>(null)
  const [lg, setLg] = useState('')
  const [lokaal, setLokaal] = useState('')
  const [bezig, setBezig] = useState(false)
  const [eigenLk, setEigenLk] = useState(false)
  const [gekozen, setGekozen] = useState<string[]>([])
  const [mDag, setMDag] = useState(() => { const d = new Date().getDay(); return d >= 1 && d <= 5 ? d : 1 })

  const groepen = basis.lesgroepen.filter((l) => l.klas_id === klasId)
    .sort((a, b) => (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? ''))
  const ids = new Set(groepen.map((g) => g.id))
  const slots = basis.rooster.filter((s) => ids.has(s.lesgroep_id))
  const op = (wd: number, u: number) => slots.filter((s) => s.weekdag === wd && s.lesuur === u)
  const uren = UREN()

  const open = (wd: number, u: number) => {
    const s = op(wd, u)[0]
    setCel({ wd, u })
    setLg(s?.lesgroep_id ?? '')
    setLokaal(s?.lokaal ?? '')
    const eigen = s ? basis.slotLk.get(s.id) ?? [] : []
    setEigenLk(eigen.length > 0)
    setGekozen(eigen.length ? eigen : s ? basis.lkVanLesgroep(s.lesgroep_id).map((k) => k.id) : [])
  }
  const kiesLg = (id: string) => {
    setLg(id)
    if (!eigenLk) setGekozen(basis.lkVanLesgroep(id).map((k) => k.id))
    // Stel het lokaal voor dat dit vak meestal gebruikt
    const vaak = basis.rooster.filter((s) => s.lesgroep_id === id && s.lokaal).map((s) => s.lokaal!)
    if (vaak.length && !lokaal) setLokaal(vaak.sort((a, b) => vaak.filter((x) => x === b).length - vaak.filter((x) => x === a).length)[0])
  }

  const waarschuwingen = useMemo(() => {
    if (!cel || !lg) return []
    const w: string[] = []
    const lks = eigenLk ? gekozen : basis.lkVanLesgroep(lg).map((k) => k.id)
    for (const s of basis.rooster) {
      if (s.weekdag !== cel.wd || s.lesuur !== cel.u || ids.has(s.lesgroep_id)) continue
      const andere = basis.lesgroep.get(s.lesgroep_id)
      const k = basis.klas.get(andere?.klas_id ?? '')?.naam
      for (const b of basis.lkVanSlot(s).filter((x) => lks.includes(x.id))) w.push(`${lkNaam(b)} geeft dan al ${basis.vakVan(s.lesgroep_id)?.naam} in ${k}.`)
      if (lokaal.trim() && s.lokaal?.toLowerCase() === lokaal.trim().toLowerCase()) w.push(`Lokaal ${s.lokaal} is dan al bezet door ${k}.`)
    }
    return w
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cel, lg, lokaal, basis, eigenLk, gekozen])

  const bewaar = async () => {
    if (!cel) return
    setBezig(true)
    try {
      const bestaand = op(cel.wd, cel.u)
      if (!lg) {
        if (bestaand.length) check(await supabase.from('rooster').delete().in('id', bestaand.map((s) => s.id)))
      } else {
        let id = bestaand[0]?.id
        if (id) {
          check(await supabase.from('rooster').update({ lesgroep_id: lg, lokaal: lokaal.trim() || null }).eq('id', id))
          if (bestaand.length > 1) check(await supabase.from('rooster').delete().in('id', bestaand.slice(1).map((s) => s.id)))
        } else {
          id = (check(await supabase.from('rooster').insert({ lesgroep_id: lg, weekdag: cel.wd, lesuur: cel.u, lokaal: lokaal.trim() || null }).select('id').single()) as { id: string }).id
        }
        check(await supabase.from('rooster_leerkrachten').delete().eq('rooster_id', id))
        if (eigenLk && gekozen.length) check(await supabase.from('rooster_leerkrachten').insert(gekozen.map((k) => ({ rooster_id: id, leerkracht_id: k }))))
      }
      await qc.invalidateQueries({ queryKey: ['basis'] })
      meld(lg ? `Les opgeslagen${eigenLk ? ` met ${gekozen.length === 1 ? '1 leerkracht' : `${gekozen.length} leerkrachten`} voor dit uur` : ''}` : 'Les verwijderd uit het rooster')
      setCel(null)
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }

  const perVak = groepen.map((g) => ({ g, n: slots.filter((s) => s.lesgroep_id === g.id).length }))

  if (!groepen.length) return <Kaart><Leeg titel="Deze klas heeft nog geen vakken" tekst="Koppel eerst vakken aan de klas bij Klassen en vakken." /></Kaart>
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_240px]">
      {/* Gsm: één dag tegelijk */}
      <div className="md:hidden">
        <div role="group" aria-label="Dag" className="mb-2 grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((wd) => (
            <button key={wd} type="button" aria-pressed={mDag === wd} onClick={() => setMDag(wd)} aria-label={DAGEN[wd]}
              className={cn('min-h-11 rounded-xl border text-sm font-semibold capitalize', mDag === wd ? 'border-bord bg-bord text-bord-ink' : 'border-line bg-surface text-muted')}>
              {DAGEN[wd].slice(0, 2)}
            </button>
          ))}
        </div>
        <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
          {uren.map((u) => {
            const s = op(mDag, u)[0]
            const vak = s ? basis.vakVan(s.lesgroep_id) : undefined
            const pz = u !== uren[uren.length - 1] ? pauzeNa(u) : null
            return (
              <Fragment key={u}>
              <li className="border-b border-line last:border-0">
                <button type="button" onClick={() => open(mDag, u)} aria-label={`${DAGEN[mDag]} ${u}e lesuur bewerken`} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2/60">
                  <span className="w-11 shrink-0 text-right num"><span className="block text-[13px] font-semibold">{LESUREN[u][0]}</span><span className="block text-[11px] text-muted">{u}e</span></span>
                  {s ? (
                    <span className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: vak?.kleur }} aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{vak?.naam}</span>
                        <span className="block truncate text-xs text-muted">{s.lokaal ?? 'geen lokaal'} · {basis.slotLk.get(s.id)?.length ? '* ' : ''}{lkNamen(basis.lkVanSlot(s))}</span>
                      </span>
                    </span>
                  ) : <span className="flex-1 text-sm text-muted">Geen les</span>}
                  {s ? <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden /> : <Plus className="size-4 shrink-0 text-muted" aria-hidden />}
                </button>
              </li>
              {pz && <li className="border-b border-line"><PauzeBalk {...pz} /></li>}
              </Fragment>
            )
          })}
        </ul>
      </div>
      <div className="hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-[56px_repeat(5,minmax(0,1fr))] border-b border-line">
            <div className="sticky left-0 z-10 bg-surface" />
            {[1, 2, 3, 4, 5].map((wd) => <div key={wd} className="border-l border-line px-2.5 py-2 text-sm font-semibold capitalize">{DAGEN[wd]}</div>)}
          </div>
          {uren.map((u) => (
            <Fragment key={u}>
            <div className="grid grid-cols-[56px_repeat(5,minmax(0,1fr))] border-b border-line last:border-0">
              <div className="sticky left-0 z-10 bg-surface px-2 py-2 text-right num"><p className="text-[13px] font-semibold">{LESUREN[u][0]}</p><p className="text-[11px] text-muted">{u}e</p></div>
              {[1, 2, 3, 4, 5].map((wd) => {
                const s = op(wd, u)[0]
                const vak = s ? basis.vakVan(s.lesgroep_id) : undefined
                return (
                  <button key={wd} onClick={() => open(wd, u)} aria-label={`${DAGEN[wd]} ${u}e lesuur bewerken`}
                    className="group min-h-[58px] border-l border-line p-1.5 text-left hover:bg-surface-2/70">
                    {s ? (
                      <div className="h-full rounded-lg px-2 py-1" style={{ background: `color-mix(in srgb, ${vak?.kleur} 12%, transparent)` }}>
                        <p className="truncate text-[13px] font-semibold" style={{ color: vak?.kleur }}>{vak?.naam}</p>
                        <p className="truncate text-[11px] text-muted" title={lkNamen(basis.lkVanSlot(s))}>{s.lokaal ?? 'geen lokaal'} · {basis.slotLk.get(s.id)?.length ? '* ' : ''}{kortNamen(basis.lkVanSlot(s))}</p>
                      </div>
                    ) : <span className="flex h-full items-center justify-center text-muted opacity-0 group-hover:opacity-100"><Plus className="size-4" /></span>}
                  </button>
                )
              })}
            </div>
            {u !== uren[uren.length - 1] && pauzeNa(u) && <PauzeBalk {...pauzeNa(u)!} className="sticky left-0 border-b border-line" />}
            </Fragment>
          ))}
        </div>
      </div>
      <Kaart titel="Uren per week">
        <ul className="space-y-1.5">
          {perVak.map(({ g, n }) => (
            <li key={g.id} className="flex items-center gap-2.5 text-sm">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: basis.vak.get(g.vak_id)?.kleur }} />
              <span className="flex-1 truncate">{basis.vak.get(g.vak_id)?.naam}</span>
              <span className={cn('font-semibold num', !n && 'text-rood')}>{n}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 border-t border-line pt-2 text-sm font-medium num">Totaal: {aantal(slots.length, 'lesuur', 'lesuren')}</p>
        <p className="mt-1 text-xs text-muted">* = andere leerkrachten dan bij het vak</p>
      </Kaart>

      {cel && (
        <LesuurVenster key={`${cel.wd}-${cel.u}`} sluit={() => setCel(null)} klasId={klasId} weekdag={cel.wd} lesuur={cel.u} start="week"
          elkeWeek={{ bewaar, bezig, inhoud: (
            <div className="space-y-4">
              <Veld label="Vak">
                <Keuze value={lg} onChange={(e) => kiesLg(e.target.value)}>
                  <option value="">Geen les</option>
                  {groepen.map((g) => <option key={g.id} value={g.id}>{basis.vak.get(g.vak_id)?.naam} · {lkNamen(basis.lkVanLesgroep(g.id))}</option>)}
                </Keuze>
              </Veld>
              {lg && <Veld label="Lokaal"><Invoer value={lokaal} onChange={(e) => setLokaal(e.target.value)} placeholder="Bv. A12" /></Veld>}
              {lg && (
                <fieldset>
                  <legend className="mb-1.5 text-sm font-medium">Leerkrachten voor dit uur</legend>
                  <label className="flex min-h-11 items-center gap-2.5 text-sm">
                    <input type="radio" name="lk-modus" checked={!eigenLk} onChange={() => { setEigenLk(false); setGekozen(basis.lkVanLesgroep(lg).map((k) => k.id)) }} className="size-5 accent-[var(--bord)]" />
                    <span>Zoals bij het vak: <b className="font-semibold">{lkNamen(basis.lkVanLesgroep(lg))}</b></span>
                  </label>
                  <label className="flex min-h-11 items-center gap-2.5 text-sm">
                    <input type="radio" name="lk-modus" checked={eigenLk} onChange={() => setEigenLk(true)} className="size-5 accent-[var(--bord)]" />
                    <span>Andere of extra leerkrachten voor enkel dit uur</span>
                  </label>
                  {eigenLk && <div className="mt-2"><LeerkrachtKiezer gekozen={gekozen} zet={setGekozen} label="Leerkracht voor dit uur toevoegen" /></div>}
                </fieldset>
              )}
              {waarschuwingen.map((w) => <p key={w} className="flex gap-2 rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{w}</p>)}
            </div>
          ) }} />
      )}
    </div>
  )
}

/* ───────── Wijzigingen voor één dag ───────── */
function Dagwijzigingen({ klasId }: { klasId: string }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const start = (() => { const v = vandaag(); const wd = ISO_WEEKDAG(v); return wd === 6 ? plusDagen(v, 2) : wd === 7 ? plusDagen(v, 1) : v })()
  const [dag, setDag] = useState(start)
  const wijz = useWijzigingen(vandaag(), plusDagen(vandaag(), 90))
  const [open, setOpen] = useState<{ les?: Les | null; lesuur?: number } | null>(null)
  const ids = basis.lesgroepen.filter((l) => l.klas_id === klasId).map((l) => l.id)
  const lessen = lessenOpDag(dag, ids, basis, wijz.data ?? [])
  const weekend = ISO_WEEKDAG(dag) > 5
  const vrijeUren = UREN().filter((u) => !lessen.some((l) => l.lesuur === u))
  const pNaam = (id: string) => lkNaam(basis.leerkracht.get(id))

  const [wisW, setWisW] = useState<{ ids: string[]; tekst: string } | null>(null)
  const wis = async (ids: string[]) => {
    try { check(await supabase.from('roosterwijzigingen').delete().in('id', ids)); await qc.invalidateQueries({ queryKey: ['wijzigingen'] }); meld(ids.length > 1 ? `${ids.length} wijzigingen verwijderd. De lessen staan weer zoals in het vaste rooster.` : 'Wijziging verwijderd. De les staat weer zoals in het vaste rooster.') } catch (e) { meld((e as Error).message, true) }
    setWisW(null)
  }
  // Wijzigingen die samen zijn ingepland (een periode) tonen we als één regel; de 'extra'-helft van een verplaatsing verdwijnt mee met de andere helft
  const reeksen = (() => {
    const m = new Map<string, Roosterwijziging[]>()
    for (const w of wijz.data ?? []) {
      if (w.koppel && w.soort === 'extra') continue
      const k = w.reeks ?? w.id
      m.set(k, [...(m.get(k) ?? []), w])
    }
    return [...m.values()]
  })()

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Kaart titel={<span className="first-letter:uppercase inline-block">{dagLabel(dag)} · {basis.klas.get(klasId)?.naam}</span>}
        actie={<Invoer type="date" value={dag} onChange={(e) => e.target.value && setDag(e.target.value)} className="!h-9 !w-auto text-sm" aria-label="Dag kiezen" />}>
        {weekend ? <Leeg icoon={<CalendarClock className="size-5" />} titel="Weekend" tekst="Kies een schooldag." /> : (
          <>
            <ul className="space-y-1.5">
              {lessen.map((l) => {
                const vak = basis.vakVan(l.lesgroep_id)
                const extra = wijzigingTekst(l, pNaam)
                return (
                  <li key={l.sleutel}>
                    <button onClick={() => setOpen({ les: l })} className={cn('flex w-full items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left hover:border-bord', l.status === 'vervalt' && 'bg-rood-soft/40')}>
                      <span className="w-10 shrink-0 text-right text-sm font-semibold num">{LESUREN[l.lesuur]?.[0]}</span>
                      <VakBlok vak={vak} />
                      <span className="min-w-0 flex-1">
                        <span className={cn('block truncate font-medium', l.status === 'vervalt' && 'line-through opacity-60')}>{vak?.naam}</span>
                        <span className="block truncate text-xs text-muted">{l.lesuur}e uur · {l.lokaal ?? '–'} · {namenVan(l)}{extra ? ` · ${extra}` : ''}</span>
                      </span>
                      <LesStatus les={l} />
                    </button>
                  </li>
                )
              })}
            </ul>
            {!lessen.length && <p className="py-4 text-center text-sm text-muted">Geen lessen op deze dag.</p>}
            {vrijeUren.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-sm text-muted">Extra les op het</span>
                {vrijeUren.map((u) => <Knop key={u} variant="rand" klein onClick={() => setOpen({ lesuur: u })}>{u}e uur</Knop>)}
              </div>
            )}
          </>
        )}
      </Kaart>

      <Kaart titel="Komende wijzigingen">
        {wijz.isLoading ? <Laden regels={3} /> : !reeksen.length ? <p className="text-sm text-muted">Geen wijzigingen gepland.</p> : (
          <ul>
            {reeksen.map((rijen) => {
              const w = rijen[0]
              const lg = basis.lesgroep.get(w.lesgroep_id)
              const wanneer = rijen.length === 1 ? `${dagLabel(w.datum, true)} · ${w.lesuur}e uur` : `${fmt(w.datum, 'd MMM')} – ${fmt(rijen[rijen.length - 1].datum, 'd MMM')} · ${rijen.length}× ${DAGEN_KORT[ISO_WEEKDAG(w.datum) % 7]} ${w.lesuur}e uur`
              const wat = w.soort === 'vervalt' ? (w.koppel ? 'verplaatst' : 'valt weg') : w.soort === 'extra' ? (w.koppel ? 'verplaatste les' : 'extra les') : [w.lokaal && `lokaal ${w.lokaal}`, w.vervanger_id && `vervanger ${pNaam(w.vervanger_id)}`].filter(Boolean).join(', ') || 'gewijzigd'
              return (
                <li key={w.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                  <VakBlok vak={basis.vakVan(w.lesgroep_id)} />
                  <button className="min-w-0 flex-1 text-left" onClick={() => { setDag(w.datum) }}>
                    <p className="truncate text-sm font-medium">{basis.vakVan(w.lesgroep_id)?.naam} · {basis.klas.get(lg?.klas_id ?? '')?.naam}</p>
                    <p className="truncate text-xs text-muted first-letter:uppercase">{wanneer} · {wat}</p>
                  </button>
                  <button type="button" onClick={() => setWisW({ ids: rijen.map((r) => r.id), tekst: `${basis.vakVan(w.lesgroep_id)?.naam} · ${basis.klas.get(lg?.klas_id ?? '')?.naam} · ${wanneer} · ${wat}` })} className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-rood-soft hover:text-rood" aria-label={`Wijziging ${basis.vakVan(w.lesgroep_id)?.naam} ${dagLabel(w.datum, true)} verwijderen`}><Trash2 className="size-4" /></button>
                </li>
              )
            })}
          </ul>
        )}
      </Kaart>

      {open && <LesuurVenster sluit={() => setOpen(null)} klasId={klasId} weekdag={ISO_WEEKDAG(dag)} lesuur={open.les?.lesuur ?? open.lesuur ?? 1} lesgroepId={open.les?.lesgroep_id} datum={dag} />}
      <Venster open={!!wisW} sluit={() => setWisW(null)} titel="Wijziging verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWisW(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={() => wisW && wis(wisW.ids)}>Verwijderen</Knop></>}>
        <p>{wisW?.tekst}</p>
        <p className="mt-2 text-sm text-muted">De les staat daarna weer zoals in het vaste rooster; een verplaatste les verdwijnt ook van haar nieuwe plek. Er wordt geen bericht verstuurd; laat het de klas zelf weten als dat nodig is.</p>
      </Venster>
    </div>
  )
}

/* ───────── Lesuren ───────── */
function Lesuren() {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const start = () => (basis.lesuren.length ? basis.lesuren : UREN().map((u) => ({ nummer: u, begin: LESUREN[u][0], einde: LESUREN[u][1] })))
  const startPauzes = () => Object.fromEntries(UREN().map((u) => [u, pauzeNa(u)?.naam]).filter(([, n]) => n)) as Record<number, string>
  const [rijen, setRijen] = useState(start)
  const [pauzes, setPauzes] = useState<Record<number, string>>(startPauzes)
  const [bezig, setBezig] = useState(false)
  useEffect(() => { setRijen(start()); setPauzes(startPauzes()) }, [basis.lesuren, basis.pauzes]) // eslint-disable-line react-hooks/exhaustive-deps

  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  const tijd = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`
  const gat = (i: number) => (i < rijen.length - 1 ? min(rijen[i + 1].begin) - min(rijen[i].einde) : 0)
  const fouten = rijen.flatMap((r, i) => {
    const f: string[] = []
    if (!r.begin || !r.einde || min(r.einde) <= min(r.begin)) f.push(`${r.nummer}e lesuur: het einde moet na het begin liggen.`)
    if (i > 0 && min(r.begin) < min(rijen[i - 1].einde)) f.push(`${r.nummer}e lesuur begint voor het ${rijen[i - 1].nummer}e gedaan is.`)
    if (min(r.einde) >= 24 * 60) f.push('De lesdag loopt voorbij middernacht.')
    return f
  })
  /** Alle lesuren vanaf index `vanaf` (en het einde van `vanEinde`) schuiven `delta` minuten op. */
  const schuif = (lijst: typeof rijen, vanaf: number, delta: number) =>
    lijst.map((r, j) => (j >= vanaf ? { ...r, begin: tijd(min(r.begin) + delta), einde: tijd(min(r.einde) + delta) } : r))
  const zetTijd = (i: number, k: 'begin' | 'einde', v: string) => {
    if (!/^\d\d:\d\d$/.test(v)) return setRijen(rijen.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
    const r = rijen[i]
    const delta = min(v) - min(r[k])
    if (k === 'begin') {
      // Het lesuur verschuift in zijn geheel; alles erna schuift mee.
      setRijen(schuif(rijen, i, delta))
    } else {
      // Langer of korter lesuur: de lesuren erna schuiven mee.
      setRijen(schuif(rijen.map((x, j) => (j === i ? { ...x, einde: v } : x)), i + 1, delta))
    }
  }
  const zetDuur = (i: number, duur: number) => {
    if (!Number.isFinite(duur) || duur < 0 || duur > 180) return
    setRijen(schuif(rijen, i + 1, duur - gat(i)))
  }
  const pauzeErbij = (i: number) => {
    const nr = rijen[i].nummer
    setPauzes({ ...pauzes, [nr]: gat(i) >= 40 ? 'Middagpauze' : 'Speeltijd' })
    if (gat(i) < 5) setRijen(schuif(rijen, i + 1, 15 - gat(i)))
  }
  const pauzeWeg = (i: number) => {
    const p = { ...pauzes }
    delete p[rijen[i].nummer]
    setPauzes(p)
    setRijen(schuif(rijen, i + 1, -gat(i)))
  }
  const voegToe = () => {
    const laatste = rijen[rijen.length - 1]
    const b = laatste ? min(laatste.einde) : 8 * 60 + 25
    setRijen([...rijen, { nummer: (laatste?.nummer ?? 0) + 1, begin: tijd(b), einde: tijd(b + 50) }])
  }
  const laatsteInGebruik = rijen.length && basis.rooster.some((s) => s.lesuur === rijen[rijen.length - 1].nummer)
  const verwijderLaatste = () => {
    const p = { ...pauzes }
    if (rijen.length > 1) delete p[rijen[rijen.length - 2].nummer]
    setPauzes(p)
    setRijen(rijen.slice(0, -1))
  }

  const bewaar = async () => {
    if (fouten.length) return meld(fouten[0], true)
    const lege = Object.entries(pauzes).find(([, n]) => !n.trim())
    if (lege) return meld('Geef elke pauze een naam.', true)
    setBezig(true)
    try {
      check(await supabase.from('lesuren').upsert(rijen.map((r) => ({ nummer: r.nummer, begin: r.begin, einde: r.einde }))))
      const max = rijen[rijen.length - 1]?.nummer ?? 0
      check(await supabase.from('lesuren').delete().gt('nummer', max))
      check(await supabase.from('pauzes').delete().gte('na_lesuur', 0))
      const lijst = Object.entries(pauzes).map(([nr, naam]) => ({ na_lesuur: Number(nr), naam: naam.trim() })).filter((p) => p.na_lesuur < max)
      if (lijst.length) check(await supabase.from('pauzes').insert(lijst))
      await qc.invalidateQueries({ queryKey: ['basis'] })
      meld('Lesuren en pauzes opgeslagen')
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }

  return (
    <Kaart titel="Lesuren en pauzes" className="max-w-xl">
      <p className="mb-4 text-sm text-muted">Gelden voor alle klassen en elke dag. Pas je een lesuur of pauze aan, dan schuiven de lesuren erna vanzelf mee.</p>
      <ol className="space-y-2">
        {rijen.map((r, i) => {
          const p = pauzes[r.nummer]
          const laatste = i === rijen.length - 1
          return (
            <li key={r.nummer}>
              <div className="grid grid-cols-[48px_minmax(0,1fr)_minmax(0,1fr)_44px] items-center gap-2">
                <span className="font-semibold num">{r.nummer}e</span>
                <Invoer type="time" value={r.begin} onChange={(e) => zetTijd(i, 'begin', e.target.value)} aria-label={`Begin ${r.nummer}e lesuur`} />
                <Invoer type="time" value={r.einde} onChange={(e) => zetTijd(i, 'einde', e.target.value)} aria-label={`Einde ${r.nummer}e lesuur`} />
                {laatste && rijen.length > 1 && !laatsteInGebruik ? (
                  <button type="button" onClick={verwijderLaatste} className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-rood-soft hover:text-rood" aria-label="Laatste lesuur verwijderen"><Trash2 className="size-4" /></button>
                ) : <span />}
              </div>
              {!laatste && (p != null ? (
                <div className="mt-2 rounded-xl border border-dashed border-line bg-surface-2/60 p-2.5">
                  <div className="grid grid-cols-[minmax(0,1fr)_96px_44px] items-end gap-2">
                    <Veld label="Pauze"><Invoer value={p} maxLength={40} onChange={(e) => setPauzes({ ...pauzes, [r.nummer]: e.target.value })} placeholder="Bv. Speeltijd" /></Veld>
                    <Veld label="Minuten"><Invoer type="number" inputMode="numeric" min={0} max={180} value={gat(i)} onChange={(e) => zetDuur(i, Number(e.target.value))} /></Veld>
                    <button type="button" onClick={() => pauzeWeg(i)} className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-rood-soft hover:text-rood" aria-label={`Pauze na het ${r.nummer}e lesuur verwijderen`}><Trash2 className="size-4" /></button>
                  </div>
                  <p className="mt-1.5 text-xs text-muted num">{r.einde}–{rijen[i + 1].begin}</p>
                </div>
              ) : (
                <div className="mt-1 flex items-center gap-2 pl-[56px] text-xs text-muted">
                  {gat(i) > 0 && <span className="num">{gat(i)} min tussen</span>}
                  <button type="button" onClick={() => pauzeErbij(i)} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-semibold text-bord hover:bg-bord-soft"><Plus className="size-3.5" />Pauze</button>
                </div>
              ))}
            </li>
          )
        })}
      </ol>
      {laatsteInGebruik ? <p className="mt-2 text-xs text-muted">Het laatste lesuur staat in het rooster en kan je daarom niet verwijderen.</p> : null}
      {fouten.length > 0 && <p className="mt-3 rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood">{fouten[0]}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {rijen.length < 12 && <Knop variant="rand" onClick={voegToe}><Plus className="size-4" />Lesuur</Knop>}
        <Knop onClick={bewaar} bezig={bezig} disabled={fouten.length > 0}>Opslaan</Knop>
      </div>
    </Kaart>
  )
}
