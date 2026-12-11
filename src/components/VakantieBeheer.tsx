import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import { aantal, cn, fmt, LESUREN, UREN, startNieuw, vandaag } from '../lib/utils'
import { Invoer, Kaart, Keuze, Knop, Veld, Venster, useMeld } from './ui'

type Vakantie = { id: string; naam: string; van: string; tot: string; vanaf_lesuur?: number | null }

/** Vlaamse schoolkalender (decreet: kerst = week van 25/12, krokus = 7de maandag vóór Pasen, Pasen in maart → paasvakantie na Pasen). */
const VLAANDEREN_2026_2027: Omit<Vakantie, 'id'>[] = [
  { naam: 'Herfstvakantie', van: '2026-10-26', tot: '2026-11-08' },
  { naam: 'Wapenstilstand', van: '2026-11-11', tot: '2026-11-11' },
  { naam: 'Kerstvakantie', van: '2026-12-21', tot: '2027-01-03' },
  { naam: 'Krokusvakantie', van: '2027-02-08', tot: '2027-02-14' },
  { naam: 'Paasvakantie', van: '2027-03-29', tot: '2027-04-11' },
  { naam: 'Hemelvaart', van: '2027-05-06', tot: '2027-05-07' },
  { naam: 'Pinkstermaandag', van: '2027-05-17', tot: '2027-05-17' },
  { naam: 'Zomervakantie', van: '2027-07-01', tot: '2027-08-31' },
]

const periode = (v: Vakantie | Omit<Vakantie, 'id'>) =>
  (v.van === v.tot ? fmt(v.van, 'EEEE d MMMM yyyy') : `${fmt(v.van, 'd MMM')} – ${fmt(v.tot, 'd MMM yyyy')}`)
  + ((v.vanaf_lesuur ?? 1) > 1 ? ` · ${v.van === v.tot ? '' : 'eerste dag '}vanaf het ${v.vanaf_lesuur}e uur` : '')

export function VakantieBeheer() {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [open, setOpen] = useState<Partial<Vakantie> | null>(() => (startNieuw() ? { naam: '', van: vandaag(), tot: vandaag() } : null))
  const [bezig, setBezig] = useState(false)
  const lijst = basis.vakanties
  const ververs = () => qc.invalidateQueries({ queryKey: ['basis'] })

  const ontbrekend = VLAANDEREN_2026_2027.filter((v) => !lijst.some((x) => x.van <= v.van && v.tot <= x.tot))
  async function vulAan() {
    setBezig(true)
    try {
      check(await supabase.from('vakanties').insert(ontbrekend))
      await ververs()
      meld(`${aantal(ontbrekend.length, 'vakantie of vrije dag', 'vakanties en vrije dagen')} toegevoegd`)
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  async function wis(v: Vakantie) {
    try {
      check(await supabase.from('vakanties').delete().eq('id', v.id))
      await ververs()
      meld(`${v.naam} verwijderd`)
    } catch (e) { meld((e as Error).message, true) }
  }

  const v = vandaag()
  return (
    <div className="space-y-4">
      <Kaart titel="Vakanties en vrije dagen" actie={<Knop klein onClick={() => setOpen({ naam: '', van: v, tot: v })}><Plus className="size-4" />Toevoegen</Knop>}>
        <p className="mb-3 text-sm text-muted">Op deze dagen zijn er geen lessen. Ze staan voor iedereen in de agenda.</p>
        {ontbrekend.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-line p-3">
            <p className="min-w-0 flex-1 text-sm">Vlaamse schoolkalender 2026-2027 invullen ({ontbrekend.length} {ontbrekend.length === 1 ? 'periode' : 'periodes'})</p>
            <Knop variant="rand" klein bezig={bezig} onClick={vulAan}><CalendarPlus className="size-4" />Invullen</Knop>
          </div>
        )}
        {lijst.length ? (
          <ul className="-mx-2">
            {lijst.map((x) => {
              const voorbij = x.tot < v
              const nu = x.van <= v && v <= x.tot
              return (
                <li key={x.id} className={cn('flex min-h-14 items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-2/60', voorbij && 'opacity-60')}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{x.naam}{nu && <span className="ml-2 rounded-md bg-bord-soft px-1.5 py-0.5 text-xs font-semibold text-bord">nu</span>}</p>
                    <p className="text-sm text-muted first-letter:uppercase">{periode(x)}</p>
                  </div>
                  <Knop variant="rand" klein onClick={() => setOpen(x)} aria-label={`${x.naam} bewerken`}><Pencil className="size-4" /></Knop>
                  <Knop variant="rand" klein onClick={() => wis(x)} aria-label={`${x.naam} verwijderen`}><Trash2 className="size-4" /></Knop>
                </li>
              )
            })}
          </ul>
        ) : <p className="py-4 text-center text-sm text-muted">Nog geen vakanties ingevoerd.</p>}
      </Kaart>
      {open && <VakantieVenster v={open} sluit={() => setOpen(null)} klaar={ververs} />}
    </div>
  )
}

function VakantieVenster({ v, sluit, klaar }: { v: Partial<Vakantie>; sluit: () => void; klaar: () => Promise<unknown> }) {
  const meld = useMeld()
  const [naam, setNaam] = useState(v.naam ?? '')
  const [van, setVan] = useState(v.van ?? vandaag())
  const [tot, setTot] = useState(v.tot ?? v.van ?? vandaag())
  const [vanaf, setVanaf] = useState(String(v.vanaf_lesuur ?? ''))
  const [bezig, setBezig] = useState(false)
  const fout = tot < van ? 'De einddatum ligt vóór de begindatum.' : undefined
  async function bewaar() {
    if (!naam.trim() || fout) return
    setBezig(true)
    try {
      const rij = { naam: naam.trim(), van, tot, vanaf_lesuur: Number(vanaf) > 1 ? Number(vanaf) : null }
      check(v.id ? await supabase.from('vakanties').update(rij).eq('id', v.id) : await supabase.from('vakanties').insert(rij))
      await klaar()
      meld(v.id ? 'Vakantie aangepast' : 'Vakantie toegevoegd')
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  return (
    <Venster open sluit={sluit} titel={v.id ? 'Vakantie bewerken' : 'Vakantie of vrije dag'}
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop bezig={bezig} disabled={!naam.trim() || !!fout} onClick={bewaar}>Bewaren</Knop></>}>
      <div className="space-y-4">
        <Veld label="Naam" verplicht><Invoer value={naam} onChange={(e) => setNaam(e.target.value)} placeholder="bv. Kerstvakantie, pedagogische studiedag" maxLength={80} autoFocus /></Veld>
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Van"><Invoer type="date" value={van} onChange={(e) => { setVan(e.target.value); if (tot < e.target.value) setTot(e.target.value) }} /></Veld>
          <Veld label="Tot en met" fout={fout}><Invoer type="date" value={tot} min={van} onChange={(e) => setTot(e.target.value)} /></Veld>
        </div>
        <Veld label={van === tot ? 'Geen les vanaf' : 'Eerste dag geen les vanaf'} hint={Number(vanaf) > 1 ? `De lessen vóór het ${vanaf}e uur gaan gewoon door${van === tot ? '' : '; de dagen erna zijn helemaal vrij'}.` : undefined}>
          <Keuze value={vanaf} onChange={(e) => setVanaf(e.target.value)}>
            <option value="">De hele dag</option>
            {UREN().filter((u) => u > 1).map((u) => <option key={u} value={u}>{u}e uur ({LESUREN[u][0]})</option>)}
          </Keuze>
        </Veld>
      </div>
    </Venster>
  )
}
