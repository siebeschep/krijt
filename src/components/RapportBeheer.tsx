import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { Rapportperiode } from '../lib/types'
import { aantal, cn, fmt, jaarLabel, perJaar, vandaag } from '../lib/utils'
import { useRapportOpen, useRapportperiodes } from '../lib/resultaten'
import { Invoer, Kaart, Knop, Laden, Veld, Venster, useMeld } from './ui'

const schooljaarVan = (d: string) => { const j = Number(d.slice(0, 4)); return Number(d.slice(5, 7)) >= 8 ? `${j}-${j + 1}` : `${j - 1}-${j}` }

export function RapportBeheer() {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const periodes = useRapportperiodes()
  const open = useRapportOpen()
  const [vorm, setVorm] = useState<Partial<Rapportperiode> | null>(null)
  const [wis, setWis] = useState<Rapportperiode | null>(null)

  const isOpen = (p: string, k: string) => (open.data ?? []).some((o) => o.periode_id === p && o.klas_id === k)
  const zet = async (p: Rapportperiode, klasIds: string[], aan: boolean) => {
    try {
      if (aan) check(await supabase.from('rapport_open').upsert(klasIds.filter((k) => !isOpen(p.id, k)).map((k) => ({ periode_id: p.id, klas_id: k }))))
      else check(await supabase.from('rapport_open').delete().eq('periode_id', p.id).in('klas_id', klasIds))
      await qc.invalidateQueries({ queryKey: ['rapport_open'] })
    } catch (e) { meld((e as Error).message, true) }
  }
  const verwijder = async () => {
    if (!wis) return
    try { check(await supabase.from('rapportperiodes').delete().eq('id', wis.id)); await qc.invalidateQueries({ queryKey: ['rapportperiodes'] }); meld(`${wis.naam} verwijderd`) } catch (e) { meld((e as Error).message, true) }
    setWis(null)
  }

  if (periodes.isLoading) return <Laden regels={5} />
  const lijst = periodes.data ?? []
  const v = vandaag()
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="min-w-0 text-sm text-muted sm:flex-1">Een rapport toont de punten, het commentaar en de afwezigheden van één periode. Leerlingen en ouders zien het pas als je het openzet voor hun klas.</p>
        <div className="flex flex-wrap gap-2">
        <Link to="/rapport" className="rounded-xl"><Knop variant="rand" tabIndex={-1}><FileText className="size-4" />Rapporten bekijken</Knop></Link>
        <Knop onClick={() => setVorm({ naam: '', van: v, tot: v, met_pw: false, dw_gewicht: 40, jaartotaal: false, schooljaar: schooljaarVan(v), volgorde: lijst.length + 1 })}><Plus className="size-4" />Rapport</Knop>
        </div>
      </div>
      {lijst.map((p) => {
        const klassenOpen = basis.klassen.filter((k) => isOpen(p.id, k.id))
        const alleOpen = klassenOpen.length === basis.klassen.length && basis.klassen.length > 0
        return (
          <Kaart key={p.id} titel={<span>{p.naam} <span className="ml-1 text-sm font-normal text-muted">{p.schooljaar}</span></span>}
            actie={<div className="flex gap-1.5">
              <Knop variant="rand" klein onClick={() => setVorm(p)} aria-label={`${p.naam} bewerken`}><Pencil className="size-4" /></Knop>
              <Knop variant="rand" klein onClick={() => setWis(p)} aria-label={`${p.naam} verwijderen`}><Trash2 className="size-4" /></Knop>
            </div>}>
            <p className="mb-3 text-sm text-muted">
              {fmt(p.van, 'd MMM yyyy')} – {fmt(p.tot, 'd MMM yyyy')} · {p.met_pw ? `dagelijks werk ${p.dw_gewicht}% + proefwerken ${100 - p.dw_gewicht}%` : 'enkel dagelijks werk'}{p.jaartotaal ? ' · met jaartotaal' : ''}
            </p>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">Open voor</span>
              <span className="text-sm text-muted">{klassenOpen.length ? `${klassenOpen.length} van ${aantal(basis.klassen.length, 'klas', 'klassen')}` : 'nog geen enkele klas'}</span>
              <span className="flex-1" />
              <Knop variant="rand" klein onClick={() => zet(p, basis.klassen.map((k) => k.id), !alleOpen)}>{alleOpen ? 'Voor alle klassen sluiten' : 'Voor alle klassen openzetten'}</Knop>
            </div>
            <div className="space-y-1.5">
              {perJaar(basis.klassen, (k) => k.naam).map(([jaar, klassen]) => (
                <div key={jaar} className="flex flex-wrap items-center gap-1.5">
                  {basis.klassen.length > 4 && <span className="w-16 text-xs font-semibold text-muted">{jaarLabel(jaar)}</span>}
                  {klassen.map((k) => {
                    const aan = isOpen(p.id, k.id)
                    return (
                      <button key={k.id} type="button" aria-pressed={aan} onClick={() => zet(p, [k.id], !aan)}
                        className={cn('min-h-9 rounded-lg border px-3 text-sm font-medium', aan ? 'border-bord bg-bord-soft text-bord' : 'border-line bg-surface text-muted hover:text-ink')}>
                        {k.naam}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </Kaart>
        )
      })}
      {!lijst.length && <Kaart><p className="py-4 text-center text-sm text-muted">Nog geen rapporten.</p></Kaart>}
      {vorm && <PeriodeVenster p={vorm} sluit={() => setVorm(null)} />}
      <Venster open={!!wis} sluit={() => setWis(null)} titel="Rapport verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWis(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={verwijder}>Verwijderen</Knop></>}>
        <p>“{wis?.naam}” en het rapportcommentaar dat erbij hoort, worden verwijderd. Punten en afwezigheden blijven bewaard.</p>
      </Venster>
    </div>
  )
}

function PeriodeVenster({ p, sluit }: { p: Partial<Rapportperiode>; sluit: () => void }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const [f, setF] = useState({ naam: p.naam ?? '', van: p.van ?? vandaag(), tot: p.tot ?? vandaag(), met_pw: !!p.met_pw, dw: String(p.dw_gewicht ?? 40), jaartotaal: !!p.jaartotaal, schooljaar: p.schooljaar ?? schooljaarVan(vandaag()), volgorde: p.volgorde ?? 1 })
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const bewaar = async () => {
    const dw = Number(f.dw)
    if (!f.naam.trim()) return setFout('Geef het rapport een naam.')
    if (f.tot < f.van) return setFout('De einddatum ligt vóór de begindatum.')
    if (f.met_pw && !(dw >= 0 && dw <= 100)) return setFout('Het gewicht van dagelijks werk ligt tussen 0 en 100.')
    setFout('')
    setBezig(true)
    try {
      const rij = { naam: f.naam.trim(), van: f.van, tot: f.tot, met_pw: f.met_pw, dw_gewicht: f.met_pw ? dw : 40, jaartotaal: f.jaartotaal, schooljaar: f.schooljaar.trim() || schooljaarVan(f.van), volgorde: f.volgorde }
      check(p.id ? await supabase.from('rapportperiodes').update(rij).eq('id', p.id) : await supabase.from('rapportperiodes').insert(rij))
      await qc.invalidateQueries({ queryKey: ['rapportperiodes'] })
      meld(p.id ? 'Rapport aangepast' : 'Rapport toegevoegd')
      sluit()
    } catch (e) { setFout((e as Error).message) } finally { setBezig(false) }
  }
  const vink = (label: string, aan: boolean, zet: (b: boolean) => void, hint?: string) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-2.5">
      <input type="checkbox" className="mt-0.5 size-4 accent-[var(--bord)]" checked={aan} onChange={(e) => zet(e.target.checked)} />
      <span><span className="block text-sm font-medium">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
    </label>
  )
  return (
    <Venster open sluit={sluit} titel={p.id ? 'Rapport bewerken' : 'Nieuw rapport'}
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop bezig={bezig} onClick={bewaar}>Bewaren</Knop></>}>
      <form onSubmit={(e) => { e.preventDefault(); bewaar() }} className="space-y-4">
        <Veld label="Naam" verplicht fout={fout}><Invoer value={f.naam} onChange={(e) => setF({ ...f, naam: e.target.value })} placeholder="bv. Semester 1 tussentijds" maxLength={80} /></Veld>
        <div className="grid grid-cols-2 gap-3">
          <Veld label="Van"><Invoer type="date" value={f.van} onChange={(e) => setF({ ...f, van: e.target.value })} /></Veld>
          <Veld label="Tot en met"><Invoer type="date" value={f.tot} min={f.van} onChange={(e) => setF({ ...f, tot: e.target.value })} /></Veld>
        </div>
        <Veld label="Schooljaar"><Invoer value={f.schooljaar} onChange={(e) => setF({ ...f, schooljaar: e.target.value })} placeholder="2026-2027" /></Veld>
        {vink('Met proefwerken', f.met_pw, (b) => setF({ ...f, met_pw: b }), 'Het totaal combineert dagelijks werk en proefwerken.')}
        {f.met_pw && <Veld label="Dagelijks werk telt mee voor (%)" hint={`Proefwerken tellen dan voor ${100 - (Number(f.dw) || 0)}%.`}><Invoer inputMode="numeric" value={f.dw} onChange={(e) => setF({ ...f, dw: e.target.value.replace(/\D/g, '').slice(0, 3) })} className="!w-28" /></Veld>}
        {vink('Met jaartotaal', f.jaartotaal, (b) => setF({ ...f, jaartotaal: b }), 'Gemiddelde van de semesters met proefwerken uit dit schooljaar.')}
        <button type="submit" hidden />
      </form>
    </Venster>
  )
}
