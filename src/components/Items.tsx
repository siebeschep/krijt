import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Clock, Trash2 } from 'lucide-react'
import { addDays } from 'date-fns'
import { useMij, useZetKlaar } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { AgendaItem, ItemType } from '../lib/types'
import { cn, dagLabel, datum, iso, LESUREN, minutenTekst, naam, TYPE_META, vandaag } from '../lib/utils'
import { STANDAARD_TIJD } from '../lib/planner'
import { Invoer, Keuze, Knop, Segment, Tekstvak, TypeLabel, VakBlok, Veld, Venster, Vinkje, useMeld } from './ui'

/** Eén regel in een lijst met taken/toetsen. */
export function ItemRij({ item, klaar, toonDatum, open }: { item: AgendaItem; klaar?: boolean; toonDatum?: boolean; open: (i: AgendaItem) => void }) {
  const { basis, doel, rol, beheert } = useMij()
  const zet = useZetKlaar(doel?.id)
  const vak = basis.vakVan(item.lesgroep_id)
  const klas = basis.klas.get(basis.lesgroep.get(item.lesgroep_id)?.klas_id ?? '')
  const afvinkbaar = item.type !== 'info' && !!doel
  return (
    <div className={cn('group flex items-center gap-3 rounded-xl px-2 py-2 -mx-2 hover:bg-surface-2 cursor-pointer', klaar && 'opacity-55')}
      onClick={() => open(item)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && open(item)}>
      {afvinkbaar ? (
        <Vinkje aan={!!klaar} label={`${item.titel} afvinken`} uit={rol !== 'leerling'} onClick={() => zet.mutate({ itemId: item.id, klaar: !klaar })} />
      ) : doel ? (
        <span className="size-6 shrink-0" />
      ) : null}
      <VakBlok vak={vak} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate font-medium', klaar && 'line-through')}>{item.titel}</p>
        <p className="truncate text-xs text-muted">
          {vak?.naam}{beheert && klas ? ` · ${klas.naam}` : ''}
          {toonDatum ? ` · ${dagLabel(item.datum, true)}` : ''}
          {item.lesuur ? ` · ${item.lesuur}e lesuur` : ''}
        </p>
      </div>
      <TypeLabel type={item.type} />
    </div>
  )
}

/** Detailvenster van een item (lezen + afvinken; leerkracht kan bewerken). */
export function ItemDetail({ item, sluit, klaar, bewerk }: { item: AgendaItem | null; sluit: () => void; klaar?: boolean; bewerk?: (i: AgendaItem) => void }) {
  const { basis, doel, rol, beheert, ik } = useMij()
  const zet = useZetKlaar(doel?.id)
  if (!item) return null
  const vak = basis.vakVan(item.lesgroep_id)
  const lg = basis.lesgroep.get(item.lesgroep_id)
  const lk = basis.profiel.get(lg?.leerkracht_id ?? '')
  const magBewerken = beheert && (rol === 'admin' || lg?.leerkracht_id === ik.id)
  return (
    <Venster open sluit={sluit} titel={TYPE_META[item.type].label}
      voet={
        <>
          {magBewerken && bewerk && <Knop variant="rand" onClick={() => bewerk(item)}>Bewerken</Knop>}
          {rol === 'leerling' && item.type !== 'info' && (
            <Knop variant={klaar ? 'rand' : 'primair'} onClick={() => { zet.mutate({ itemId: item.id, klaar: !klaar }); sluit() }}>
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
          <p className="text-sm text-muted">{vak?.naam} · {naam(lk)}</p>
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
export function ItemFormulier({ open, sluit, item, standaardDatum, standaardLesgroep, standaardLesuur }: { open: boolean; sluit: () => void; item?: AgendaItem | null; standaardDatum?: string; standaardLesgroep?: string; standaardLesuur?: number }) {
  const { basis, lesgroepIds, rol, ik } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const mijn = useMemo(
    () => lesgroepIds
      .map((id) => basis.lesgroep.get(id)!)
      .filter((l) => l && (rol === 'admin' || l.leerkracht_id === ik.id))
      .sort((a, b) => (basis.klas.get(a.klas_id)?.naam ?? '').localeCompare(basis.klas.get(b.klas_id)?.naam ?? '') || (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? '')),
    [lesgroepIds, basis, rol, ik.id],
  )
  const [f, setF] = useState({ lesgroep_id: '', type: 'taak' as ItemType, titel: '', datum: vandaag(), lesuur: '' as string, studietijd: '', beschrijving: '' })
  const [bezig, setBezig] = useState(false)

  useEffect(() => {
    if (!open) return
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

  const bewaar = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!f.titel.trim() || !f.lesgroep_id) return meld('Vul een titel in en kies een vak.', true)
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
          {item && <Knop variant="gevaar" onClick={wis} bezig={bezig} className="mr-auto"><Trash2 className="size-4" />Verwijderen</Knop>}
          <Knop variant="rand" onClick={sluit}>Annuleren</Knop>
          <Knop onClick={() => bewaar()} bezig={bezig}>Bewaren</Knop>
        </>
      }>
      <form onSubmit={bewaar} className="space-y-4">
        <Segment<ItemType> className="w-full [&>button]:flex-1" waarde={f.type} kies={(t) => setF({ ...f, type: t })}
          opties={(['taak', 'toets', 'meebrengen', 'info'] as ItemType[]).map((t) => ({ w: t, label: TYPE_META[t].label }))} />
        <Veld label="Vak en klas">
          <Keuze value={f.lesgroep_id} onChange={(e) => kiesLesgroep(e.target.value)}>
            {mijn.map((l) => <option key={l.id} value={l.id}>{basis.vak.get(l.vak_id)?.naam} · {basis.klas.get(l.klas_id)?.naam}</option>)}
          </Keuze>
        </Veld>
        <Veld label="Titel">
          <Invoer value={f.titel} onChange={(e) => setF({ ...f, titel: e.target.value })} placeholder={f.type === 'toets' ? 'Bv. Toets hoofdstuk 3' : f.type === 'meebrengen' ? 'Bv. Rekenmachine' : 'Bv. Oefeningen p. 40'} maxLength={200} />
        </Veld>
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Datum" hint={!item ? 'Automatisch: volgende les' : undefined}>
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
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}
