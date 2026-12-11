import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Clock, Trash2 } from 'lucide-react'
import { addDays } from 'date-fns'
import { geenLesdag, lkNamen, useMij, useZetKlaar } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { AgendaItem, ItemType, Roosterwijziging } from '../lib/types'
import { lessenOpDag } from '../lib/rooster'
import { cn, dagLabel, datum, fmt, iso, ISO_WEEKDAG, klasVolgorde, LESUREN, minutenTekst, naam, TYPE_META, vandaag } from '../lib/utils'
import { STANDAARD_TIJD } from '../lib/planner'
import { Invoer, Keuze, Knop, Segment, Tekstvak, TypeLabel, VakBlok, Veld, Venster, Vinkje, useMeld } from './ui'
import { LesgroepOpties } from './Rooster'

/** Eén regel in een lijst met taken/toetsen: los vinkje + knop die de details opent. */
export function ItemRij({ item, klaar, toonDatum, open }: { item: AgendaItem; klaar?: boolean; toonDatum?: boolean; open: (i: AgendaItem) => void }) {
  const { basis, doel, rol, beheert } = useMij()
  const zet = useZetKlaar(doel?.id)
  const meld = useMeld()
  const vak = basis.vakVan(item.lesgroep_id)
  const klas = basis.klas.get(basis.lesgroep.get(item.lesgroep_id)?.klas_id ?? '')
  const afvinkbaar = item.type !== 'info' && !!doel
  const wissel = () => zet.mutate({ itemId: item.id, klaar: !klaar }, {
    onSuccess: () => meld(klaar ? `“${item.titel}” staat weer open` : `“${item.titel}” is afgevinkt`),
    onError: () => meld('Afvinken lukte niet. Probeer opnieuw.', true),
  })
  return (
    <div className={cn('-mx-2 flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-surface-2', klaar && 'opacity-60')}>
      {afvinkbaar ? (
        <span className="flex size-11 shrink-0 items-center justify-center">
          <Vinkje aan={!!klaar} label={`${TYPE_META[item.type].label} ${item.titel}: ${klaar ? 'afgewerkt' : 'nog niet afgewerkt'}`} uit={rol !== 'leerling'} onClick={wissel} />
        </span>
      ) : doel ? <span className="size-11 shrink-0" /> : null}
      <button type="button" onClick={() => open(item)} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-1.5 text-left">
        <VakBlok vak={vak} />
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate font-medium', klaar && 'line-through')} title={item.titel}>{item.titel}</span>
          <span className="block truncate text-xs text-muted">
            <span className="font-semibold min-[420px]:hidden" style={{ color: TYPE_META[item.type].kleur }}>{TYPE_META[item.type].label} · </span>
            {vak?.naam}{beheert && klas ? ` · ${klas.naam}` : ''}
            {toonDatum ? ` · ${dagLabel(item.datum, true)}` : ''}
            {item.lesuur ? ` · ${item.lesuur}e lesuur` : ''}
            {klaar ? ' · afgewerkt' : ''}
          </span>
        </span>
        <span className="hidden min-[420px]:inline-flex"><TypeLabel type={item.type} /></span>
      </button>
    </div>
  )
}

/** Detailvenster van een item (lezen + afvinken; leerkracht kan bewerken). */
export function ItemDetail({ item, sluit, klaar, bewerk }: { item: AgendaItem | null; sluit: () => void; klaar?: boolean; bewerk?: (i: AgendaItem) => void }) {
  const { basis, doel, rol, beheert, ik } = useMij()
  const zet = useZetKlaar(doel?.id)
  const meldD = useMeld()
  if (!item) return null
  const vak = basis.vakVan(item.lesgroep_id)
  const lg = basis.lesgroep.get(item.lesgroep_id)
  const lk = lkNamen(basis.lkVanLesgroep(item.lesgroep_id))
  const magBewerken = beheert && (rol === 'admin' || (!!lg && basis.geeftLes(lg.id, ik.id)))
  return (
    <Venster open sluit={sluit} titel={TYPE_META[item.type].label}
      voet={
        <>
          {magBewerken && bewerk && <Knop variant="rand" onClick={() => bewerk(item)}>Bewerken</Knop>}
          {rol === 'leerling' && item.type !== 'info' && (
            <Knop variant={klaar ? 'rand' : 'primair'} onClick={() => { zet.mutate({ itemId: item.id, klaar: !klaar }, { onSuccess: () => meldD(klaar ? 'Staat weer open' : 'Afgevinkt'), onError: () => meldD('Afvinken lukte niet. Probeer opnieuw.', true) }); sluit() }}>
              {klaar ? 'Toch niet klaar' : 'Markeer als klaar'}
            </Knop>
          )}
          {!(rol === 'leerling' && item.type !== 'info') && !magBewerken && <Knop variant="rand" onClick={sluit}>Sluiten</Knop>}
        </>
      }>
      <div className="flex items-start gap-3">
        <VakBlok vak={vak} groot />
        <div className="min-w-0">
          <h3 className="text-lg leading-snug font-semibold">{item.titel}</h3>
          <p className="text-sm text-muted">{vak?.naam} · {lk}</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-surface-2 p-3">
          <dt className="text-xs text-muted">Wanneer</dt>
          <dd className="mt-0.5 font-medium first-letter:uppercase">{dagLabel(item.datum)}</dd>
        </div>
        <div className="rounded-xl bg-surface-2 p-3">
          <dt className="text-xs text-muted">Lesuur</dt>
          <dd className="mt-0.5 font-medium">{item.lesuur ? `${item.lesuur}e · ${LESUREN[item.lesuur]?.[0] ?? ''}` : 'Hele dag'}</dd>
        </div>
        {(item.type === 'toets' || item.type === 'taak') && (
          <div className="col-span-2 flex items-center gap-2 rounded-xl bg-surface-2 p-3">
            <Clock className="size-4 text-muted" />
            <span>Geschatte leertijd: <b className="font-medium">{minutenTekst(item.studietijd ?? STANDAARD_TIJD[item.type])}</b></span>
          </div>
        )}
      </dl>
      {item.beschrijving && <p className="mt-4 whitespace-pre-wrap leading-relaxed">{item.beschrijving}</p>}
      {klaar && <p className="mt-4 text-sm font-medium text-bord">✓ Afgewerkt</p>}
    </Venster>
  )
}

/** Eerstvolgende les van een lesgroep (vanaf morgen). */
export function volgendeLes(lesgroepId: string, rooster: { lesgroep_id: string; weekdag: number; lesuur: number }[]) {
  const slots = rooster.filter((r) => r.lesgroep_id === lesgroepId).sort((a, b) => a.weekdag - b.weekdag || a.lesuur - b.lesuur)
  if (!slots.length) return { datum: iso(addDays(new Date(), 1)), lesuur: null as number | null }
  for (let k = 1; k <= 14; k++) {
    const d = addDays(new Date(), k)
    const wd = d.getDay() === 0 ? 7 : d.getDay()
    const s = slots.find((x) => x.weekdag === wd)
    if (s) return { datum: iso(d), lesuur: s.lesuur as number | null }
  }
  return { datum: iso(addDays(new Date(), 1)), lesuur: null }
}

/** Nieuw item maken of bewerken (leerkracht/directie). */
export function ItemFormulier({ open, sluit, item, standaardDatum, standaardLesgroep, standaardLesuur, naarAfspraak }: { open: boolean; sluit: () => void; item?: AgendaItem | null; standaardDatum?: string; standaardLesgroep?: string; standaardLesuur?: number; /** toont de keuze 'Afspraak' (opent het afsprakenvenster) */ naarAfspraak?: (datum: string) => void }) {
  const { basis, lesgroepIds, rol, ik } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const mijn = useMemo(
    () => lesgroepIds
      .map((id) => basis.lesgroep.get(id)!)
      .filter((l) => l && (rol === 'admin' || basis.geeftLes(l.id, ik.id)))
      .sort((a, b) => klasVolgorde(basis.klas.get(a.klas_id)?.naam ?? '', basis.klas.get(b.klas_id)?.naam ?? '') || (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? '')),
    [lesgroepIds, basis, rol, ik.id],
  )
  const [f, setF] = useState({ lesgroep_id: '', type: 'taak' as ItemType, titel: '', datum: vandaag(), lesuur: '' as string, studietijd: '', beschrijving: '' })
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState('')
  // Geen taken, toetsen of extra lessen op dagen zonder les (weekend, vakantie, klassenraden, examens)
  const datumFout = item && item.datum === f.datum && String(item.lesuur ?? '') === f.lesuur ? undefined : geenLesdag(basis, f.datum, true, f.lesuur ? Number(f.lesuur) : null)
  const [bevestig, setBevestig] = useState(false)
  // Extra les (enkel bij iets nieuws): komt als roosterwijziging in het rooster van de klas
  const [extra, setExtra] = useState(false)
  const [ex, setEx] = useState({ lokaal: '', opmerking: '', bericht: true })

  useEffect(() => {
    if (!open) return
    setFout('')
    setBevestig(false)
    setExtra(false)
    setEx({ lokaal: '', opmerking: '', bericht: true })
    if (item) {
      setF({ lesgroep_id: item.lesgroep_id, type: item.type, titel: item.titel, datum: item.datum, lesuur: item.lesuur ? String(item.lesuur) : '', studietijd: item.studietijd ? String(item.studietijd) : '', beschrijving: item.beschrijving ?? '' })
    } else {
      const lg = standaardLesgroep && mijn.some((m) => m.id === standaardLesgroep) ? standaardLesgroep : mijn[0]?.id ?? ''
      const v = lg ? volgendeLes(lg, basis.rooster) : { datum: vandaag(), lesuur: null }
      setF({ lesgroep_id: lg, type: 'taak', titel: '', datum: standaardDatum ?? v.datum, lesuur: standaardLesuur ? String(standaardLesuur) : !standaardDatum && v.lesuur ? String(v.lesuur) : '', studietijd: '', beschrijving: '' })
    }
  }, [open, item, standaardDatum, standaardLesgroep, standaardLesuur, mijn, basis.rooster])

  const kiesLesgroep = (id: string) => {
    const v = volgendeLes(id, basis.rooster)
    setF((x) => ({ ...x, lesgroep_id: id, ...(item ? {} : { datum: v.datum, lesuur: v.lesuur ? String(v.lesuur) : '' }) }))
  }

  const bewaarExtra = async () => {
    const lg = basis.lesgroep.get(f.lesgroep_id)
    if (!lg) return setFout('Kies een vak.')
    if (!f.lesuur) return setFout('Kies een lesuur.')
    const uur = Number(f.lesuur)
    if (datumFout) return setFout('')
    setFout('')
    setBezig(true)
    try {
      // Heeft de klas op dat uur al les?
      const klasLg = basis.lesgroepen.filter((l) => l.klas_id === lg.klas_id).map((l) => l.id)
      const wijz = check(await supabase.from('roosterwijzigingen').select('*').eq('datum', f.datum)) as Roosterwijziging[]
      const bezet = lessenOpDag(f.datum, klasLg, basis, wijz).find((l) => l.lesuur === uur && l.status !== 'vervalt')
      if (bezet) { setBezig(false); return setFout(`${basis.klas.get(lg.klas_id)?.naam} heeft dan al ${basis.vakVan(bezet.lesgroep_id)?.naam ?? 'les'}. Kies een ander uur.`) }
      check(await supabase.from('roosterwijzigingen').insert({ datum: f.datum, lesgroep_id: lg.id, lesuur: uur, soort: 'extra', lokaal: ex.lokaal.trim() || null, opmerking: ex.opmerking.trim() || null }))
      await qc.invalidateQueries({ queryKey: ['wijzigingen'] })
      const vak = basis.vak.get(lg.vak_id)?.naam ?? 'Les'
      const klasNaam = basis.klas.get(lg.klas_id)?.naam ?? ''
      if (ex.bericht) {
        const leerlingen = basis.profielen.filter((p) => p.rol === 'leerling' && p.klas_id === lg.klas_id).map((p) => p.id)
        const ouders = leerlingen.length ? ((await supabase.from('ouder_kind').select('ouder_id').in('kind_id', leerlingen)).data ?? []).map((r) => r.ouder_id as string) : []
        const lk = basis.lkVanLesgroep(lg.id).map((k) => k.profiel_id).filter((x): x is string => !!x && x !== ik.id)
        const aan = [...new Set([...leerlingen, ...ouders, ...lk])]
        const [b, e] = LESUREN[uur] ?? ['', '']
        if (aan.length) await supabase.rpc('stuur_bericht', {
          p_ontvangers: aan, p_onderwerp: `Extra les ${vak} ${fmt(f.datum, 'd/M')}`,
          p_inhoud: `Extra les ${vak} (${klasNaam}) op ${fmt(f.datum, 'EEEE d MMMM')}, ${uur}e lesuur (${b}–${e})${ex.lokaal.trim() ? ` in lokaal ${ex.lokaal.trim()}` : ''}.${ex.opmerking.trim() ? `\n\n${ex.opmerking.trim()}` : ''}\n\n${rol === 'admin' ? 'De directie' : naam(ik)}`,
        })
      }
      meld(`Extra les ${vak} ingepland op ${dagLabel(f.datum).toLowerCase()}${ex.bericht ? '. Bericht verstuurd.' : ''}`)
      sluit()
    } catch (err) { meld((err as Error).message, true) } finally { setBezig(false) }
  }

  const bewaar = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (extra) return bewaarExtra()
    if (!f.lesgroep_id) return setFout('Kies een vak.')
    if (!f.titel.trim()) return setFout('Vul een titel in.')
    // Geen taken of toetsen op dagen zonder les (weekend, vakantie, klassenraden, examens)
    if (datumFout) return setFout('')
    setFout('')
    setBezig(true)
    try {
      const rij = {
        lesgroep_id: f.lesgroep_id, type: f.type, titel: f.titel.trim(), datum: f.datum,
        lesuur: f.lesuur ? Number(f.lesuur) : null,
        studietijd: (f.type === 'toets' || f.type === 'taak') && f.studietijd ? Number(f.studietijd) : null,
        beschrijving: f.beschrijving.trim() || null,
      }
      if (item) check(await supabase.from('agenda_items').update(rij).eq('id', item.id))
      else check(await supabase.from('agenda_items').insert(rij))
      await qc.invalidateQueries({ queryKey: ['items'] })
      meld(item ? 'Aangepast' : `${TYPE_META[f.type].label} toegevoegd voor ${dagLabel(f.datum).toLowerCase()}`)
      sluit()
    } catch (err) {
      meld((err as Error).message, true)
    } finally { setBezig(false) }
  }

  const wis = async () => {
    if (!item) return
    if (!bevestig) { setBevestig(true); return }
    setBezig(true)
    try {
      check(await supabase.from('agenda_items').delete().eq('id', item.id))
      await qc.invalidateQueries({ queryKey: ['items'] })
      meld('Verwijderd')
      sluit()
    } catch (err) { meld((err as Error).message, true) } finally { setBezig(false) }
  }

  return (
    <Venster open={open} sluit={sluit} titel={item ? 'Item bewerken' : 'Nieuw in de agenda'}
      voet={
        <>
          {item && <Knop variant="gevaar" onClick={wis} bezig={bezig} className="mr-auto"><Trash2 className="size-4" />{bevestig ? 'Zeker verwijderen?' : 'Verwijderen'}</Knop>}
          <Knop variant="rand" onClick={sluit}>Annuleren</Knop>
          <Knop onClick={() => bewaar()} bezig={bezig}>Bewaren</Knop>
        </>
      }>
      <form onSubmit={bewaar} className="space-y-4">
        <Segment<ItemType | 'extra' | 'afspraak'> raster className="sm:flex-wrap [&>button]:flex-auto [&>button]:px-2.5" waarde={extra ? 'extra' : f.type}
          kies={(t) => { if (t === 'afspraak') { naarAfspraak?.(f.datum); return } if (t === 'extra') { setExtra(true); if (!f.lesuur) setF({ ...f, lesuur: '1' }) } else { setExtra(false); setF({ ...f, type: t }) } }}
          opties={[...(['taak', 'toets', 'meebrengen', 'info'] as ItemType[]).map((t) => ({ w: t, label: TYPE_META[t].label })), ...(item ? [] : [{ w: 'extra' as const, label: 'Extra les' }]), ...(item || !naarAfspraak ? [] : [{ w: 'afspraak' as const, label: 'Afspraak' }])]} />
        <Veld label="Vak en klas">
          <Keuze value={f.lesgroep_id} onChange={(e) => kiesLesgroep(e.target.value)}>
            <LesgroepOpties lesgroepen={mijn} />
          </Keuze>
        </Veld>
        {extra ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Veld label="Datum" fout={datumFout}><Invoer type="date" value={f.datum} onChange={(e) => setF({ ...f, datum: e.target.value })} /></Veld>
              <Veld label="Lesuur">
                <Keuze value={f.lesuur || '1'} onChange={(e) => setF({ ...f, lesuur: e.target.value })}>
                  {Object.keys(LESUREN).map((u) => <option key={u} value={u}>{u}e lesuur ({LESUREN[Number(u)][0]})</option>)}
                </Keuze>
              </Veld>
            </div>
            <Veld label="Lokaal (optioneel)"><Invoer value={ex.lokaal} onChange={(e) => setEx({ ...ex, lokaal: e.target.value })} maxLength={40} placeholder="Bv. A12" /></Veld>
            <Veld label="Uitleg (optioneel)"><Tekstvak value={ex.opmerking} onChange={(e) => setEx({ ...ex, opmerking: e.target.value })} maxLength={500} className="min-h-20" placeholder="Bv. Vragenuur voor het examen" /></Veld>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-2.5">
              <input type="checkbox" checked={ex.bericht} onChange={(e) => setEx({ ...ex, bericht: e.target.checked })} className="mt-0.5 size-5 shrink-0 accent-[var(--bord)]" />
              <span className="text-sm"><span className="block font-medium">Bericht sturen</span><span className="text-muted">Naar de leerlingen en ouders van de klas.</span></span>
            </label>
            {fout && <p className="text-sm font-medium text-rood" role="alert">{fout}</p>}
            <p className="text-xs text-muted">De extra les komt in het lessenrooster van de klas, zoals een roosterwijziging.</p>
          </>
        ) : (<>
        <Veld label="Titel" verplicht fout={fout}>
          <Invoer value={f.titel} onChange={(e) => setF({ ...f, titel: e.target.value })} placeholder={f.type === 'toets' ? 'Bv. Toets hoofdstuk 3' : f.type === 'meebrengen' ? 'Bv. Rekenmachine' : 'Bv. Oefeningen p. 40'} maxLength={200} />
        </Veld>
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Datum" hint={!item && !datumFout ? 'Automatisch: volgende les' : undefined} fout={datumFout}>
            <Invoer type="date" value={f.datum} onChange={(e) => setF({ ...f, datum: e.target.value })} />
          </Veld>
          <Veld label="Lesuur">
            <Keuze value={f.lesuur} onChange={(e) => setF({ ...f, lesuur: e.target.value })}>
              <option value="">Hele dag</option>
              {Object.keys(LESUREN).map((u) => <option key={u} value={u}>{u}e lesuur</option>)}
            </Keuze>
          </Veld>
        </div>
        {(f.type === 'toets' || f.type === 'taak') && (
          <Veld label="Geschatte leertijd (minuten)" hint="De studieplanner van je leerlingen gebruikt dit om leermomenten in te plannen.">
            <Invoer type="number" min={0} max={2000} step={15} inputMode="numeric" value={f.studietijd}
              onChange={(e) => setF({ ...f, studietijd: e.target.value })} placeholder={String(STANDAARD_TIJD[f.type])} />
          </Veld>
        )}
        <Veld label="Uitleg (optioneel)">
          <Tekstvak value={f.beschrijving} onChange={(e) => setF({ ...f, beschrijving: e.target.value })} placeholder="Wat moeten leerlingen weten?" />
        </Veld>
        <p className="text-xs text-muted">Wordt getoond op {dagLabel(f.datum).toLowerCase()}{f.datum ? ` (${datum(f.datum).toLocaleDateString('nl-BE')})` : ''}.</p>
        </>)}
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}
