import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react'
import { check } from '../lib/fouten'
import type { Rol } from '../lib/types'
import { cn, ROL_MEERVOUD } from '../lib/utils'
import { Invoer, Kaart, Knop, Laden, Leeg, Segment, Tekstvak, Veld, Venster, useMeld } from '../components/ui'
import { sb, type Mededeling } from './client'
import { useScholen } from './Gebruik'

const SOORT: Record<Mededeling['soort'], string> = { info: 'Info', let_op: 'Let op', storing: 'Storing' }
const ROLLEN: Rol[] = ['leerling', 'ouder', 'leerkracht', 'admin']
const lokaal = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
const tijd = (iso: string) => new Date(iso).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const toestand = (m: Mededeling) => {
  const nu = new Date().toISOString()
  return m.van > nu ? 'gepland' : m.tot && m.tot <= nu ? 'voorbij' : 'actief'
}

export function Mededelingen() {
  const lijst = useQuery({ queryKey: ['platform', 'mededelingen'], queryFn: async () => check(await sb.from('mededelingen').select('*').order('van', { ascending: false })) as Mededeling[] })
  const scholen = useScholen()
  const [vorm, setVorm] = useState<Partial<Mededeling> | null>(null)
  const naamVan = (id: string) => scholen.data?.find((s) => s.id === id)?.naam ?? 'onbekende school'
  return (
    <>
      <div className="mb-4 flex justify-end"><Knop onClick={() => setVorm({ soort: 'info', van: new Date().toISOString() })}><Plus className="size-4" />Nieuwe mededeling</Knop></div>
      {lijst.isLoading ? <Laden regels={3} /> : !lijst.data?.length ? (
        <Kaart><Leeg icoon={<Megaphone className="size-5" />} titel="Nog geen mededelingen" tekst="Bv. onderhoud vanavond, of een nieuwe functie in Krijt. Ze verschijnen bovenaan Krijt." /></Kaart>
      ) : (
        <ul className="space-y-3">
          {lijst.data.map((m) => {
            const t = toestand(m)
            return (
              <li key={m.id} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn('rounded-md px-1.5 text-[11px] font-semibold', m.soort === 'storing' ? 'bg-rood-soft text-rood' : m.soort === 'let_op' ? 'bg-surface-2 text-oranje' : 'bg-bord-soft text-bord')}>{SOORT[m.soort]}</span>
                      <span className={cn('rounded-md px-1.5 text-[11px] font-semibold', t === 'actief' ? 'bg-[var(--goed)]/15 text-[var(--goed)]' : 'bg-surface-2 text-muted')}>{t === 'actief' ? 'Nu zichtbaar' : t === 'gepland' ? 'Gepland' : 'Voorbij'}</span>
                    </div>
                    <p className="mt-1.5 font-semibold">{m.titel}</p>
                    {m.tekst && <p className="mt-0.5 text-sm whitespace-pre-line text-muted">{m.tekst}</p>}
                    <p className="mt-2 text-xs text-muted">
                      Vanaf {tijd(m.van)}{m.tot ? ` tot ${tijd(m.tot)}` : ', tot je ze weghaalt'}
                      {' · '}{m.doelgroep?.length ? m.doelgroep.map((r) => ROL_MEERVOUD[r as Rol]).join(', ') : 'iedereen'}
                      {' · '}{m.scholen?.length ? m.scholen.map(naamVan).join(', ') : 'alle scholen'}
                    </p>
                  </div>
                  <Knop variant="rand" klein onClick={() => setVorm(m)} aria-label={`${m.titel} bewerken`}><Pencil className="size-4" /></Knop>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {vorm && <MededelingVenster m={vorm} sluit={() => setVorm(null)} />}
    </>
  )
}

function MededelingVenster({ m, sluit }: { m: Partial<Mededeling>; sluit: () => void }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const scholen = useScholen()
  const [f, setF] = useState({
    titel: m.titel ?? '', tekst: m.tekst ?? '', soort: (m.soort ?? 'info') as Mededeling['soort'],
    doelgroep: (m.doelgroep ?? []) as string[], scholen: (m.scholen ?? []) as string[],
    van: lokaal(m.van ?? new Date().toISOString()), tot: m.tot ? lokaal(m.tot) : '',
  })
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const wissel = (lijst: string[], x: string) => (lijst.includes(x) ? lijst.filter((y) => y !== x) : [...lijst, x])
  const ververs = () => qc.invalidateQueries({ queryKey: ['platform', 'mededelingen'] })
  const bewaar = async () => {
    if (!f.titel.trim()) return setFout('Vul een titel in.')
    if (f.tot && f.tot <= f.van) return setFout('Het einde moet na het begin liggen.')
    setFout(''); setBezig(true)
    const rij = { titel: f.titel.trim(), tekst: f.tekst.trim() || null, soort: f.soort, doelgroep: f.doelgroep.length ? f.doelgroep : null, scholen: f.scholen.length ? f.scholen : null,
      van: new Date(f.van).toISOString(), tot: f.tot ? new Date(f.tot).toISOString() : null }
    try {
      check(m.id ? await sb.from('mededelingen').update(rij).eq('id', m.id) : await sb.from('mededelingen').insert(rij))
      await ververs(); meld('Mededeling opgeslagen'); sluit()
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  const wis = async () => {
    setBezig(true)
    try { check(await sb.from('mededelingen').delete().eq('id', m.id!)); await ververs(); meld('Mededeling verwijderd'); sluit() } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  const chip = (aan: boolean) => cn('min-h-10 rounded-lg border px-3 text-sm font-medium', aan ? 'border-bord bg-bord-soft text-bord' : 'border-line bg-surface hover:border-bord')
  return (
    <Venster open sluit={sluit} titel={m.id ? 'Mededeling bewerken' : 'Nieuwe mededeling'} breed
      voet={<>
        {m.id && <Knop variant="kaal" className="mr-auto px-3 text-rood" onClick={wis} bezig={bezig}><Trash2 className="size-4" />Verwijderen</Knop>}
        <Knop variant="rand" onClick={sluit}>Annuleren</Knop>
        <Knop onClick={bewaar} bezig={bezig}>Opslaan</Knop>
      </>}>
      <form onSubmit={(e) => { e.preventDefault(); bewaar() }} className="space-y-4">
        <Veld label="Soort"><Segment<Mededeling['soort']> raster label="Soort" waarde={f.soort} kies={(soort) => setF({ ...f, soort })} opties={[{ w: 'info', label: 'Info' }, { w: 'let_op', label: 'Let op' }, { w: 'storing', label: 'Storing' }]} /></Veld>
        <Veld label="Titel" verplicht><Invoer value={f.titel} onChange={(e) => setF({ ...f, titel: e.target.value })} maxLength={120} placeholder="bv. Onderhoud vanavond van 22 tot 23 uur" /></Veld>
        <Veld label="Tekst"><Tekstvak value={f.tekst} onChange={(e) => setF({ ...f, tekst: e.target.value })} maxLength={1000} className="!min-h-20" /></Veld>
        <div className="grid gap-3 sm:grid-cols-2">
          <Veld label="Zichtbaar vanaf"><Invoer type="datetime-local" value={f.van} onChange={(e) => setF({ ...f, van: e.target.value })} /></Veld>
          <Veld label="Tot" hint="Leeg = tot je ze weghaalt"><Invoer type="datetime-local" value={f.tot} onChange={(e) => setF({ ...f, tot: e.target.value })} /></Veld>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Voor wie? <span className="font-normal text-muted">(niets gekozen = iedereen)</span></legend>
          <div className="flex flex-wrap gap-1.5">{ROLLEN.map((r) => <button key={r} type="button" aria-pressed={f.doelgroep.includes(r)} className={chip(f.doelgroep.includes(r))} onClick={() => setF({ ...f, doelgroep: wissel(f.doelgroep, r) })}>{ROL_MEERVOUD[r][0].toUpperCase() + ROL_MEERVOUD[r].slice(1)}</button>)}</div>
        </fieldset>
        {(scholen.data?.length ?? 0) > 1 && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Welke scholen? <span className="font-normal text-muted">(niets gekozen = alle)</span></legend>
            <div className="flex flex-wrap gap-1.5">{scholen.data!.map((s) => <button key={s.id} type="button" aria-pressed={f.scholen.includes(s.id)} className={chip(f.scholen.includes(s.id))} onClick={() => setF({ ...f, scholen: wissel(f.scholen, s.id) })}>{s.naam}</button>)}</div>
          </fieldset>
        )}
        {fout && <p className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood" role="alert">{fout}</p>}
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}
