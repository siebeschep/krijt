import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, GraduationCap, Plus, Settings2 } from 'lucide-react'
import { lkNamen, useEvaluaties, useItems, useMij, useStatus } from '../lib/data'
import type { AgendaItem } from '../lib/types'
import { cn, dagLabel, fmt, jaarLabel, jaarVan, klasVolgorde, komma, pctKleur, pctStatus, plusDagen, vandaag } from '../lib/utils'
import { ItemDetail, ItemFormulier, ItemRij } from '../components/Items'
import { Kaart, Knop, Laden, Leeg, PaginaKop, Segment, VakBlok } from '../components/ui'
import { MapVerkenner } from '../components/Materiaal'
import { VakBewerken } from '../components/VakBewerken'

export function Vakken() {
  const { lesgroepIds, basis, rol, ik } = useMij()
  const items = useItems(vandaag(), plusDagen(vandaag(), 21), lesgroepIds)
  const groepen = useMemo(() => {
    const lijst = lesgroepIds.map((id) => basis.lesgroep.get(id)!).filter(Boolean)
      .filter((l) => rol !== 'admin' || true)
      .sort((a, b) => klasVolgorde(basis.klas.get(a.klas_id)?.naam ?? '', basis.klas.get(b.klas_id)?.naam ?? '') || (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? ''))
    const perKlas = new Map<string, typeof lijst>()
    for (const l of lijst) perKlas.set(l.klas_id, [...(perKlas.get(l.klas_id) ?? []), l])
    return [...perKlas.entries()]
  }, [lesgroepIds, basis, rol])

  return (
    <>
      <PaginaKop titel="Vakken" sub={rol === 'leerkracht' ? 'Jouw lesgroepen. Deel cursusmateriaal, links en notities.' : 'Cursusmateriaal, planning en resultaten per vak.'} />
      {!groepen.length && <Kaart><Leeg titel="Geen vakken" /></Kaart>}
      <div className="space-y-6">
        {groepen.map(([klasId, lijst], i) => (
          <section key={klasId}>
            {(rol === 'leerkracht' || rol === 'admin') && jaarVan(basis.klas.get(klasId)?.naam ?? '') !== jaarVan(basis.klas.get(groepen[i - 1]?.[0] ?? '')?.naam ?? '-') && new Set(groepen.map(([k]) => jaarVan(basis.klas.get(k)?.naam ?? ''))).size > 1 && (
              <h2 className="mb-3 border-b border-line pb-1.5 text-base font-semibold">{jaarLabel(jaarVan(basis.klas.get(klasId)?.naam ?? ''))}</h2>
            )}
            {(rol === 'leerkracht' || rol === 'admin' || groepen.length > 1) && <h3 className="mb-2 text-sm font-semibold text-muted">{basis.klas.get(klasId)?.naam}</h3>}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {lijst.map((l) => {
                const vak = basis.vak.get(l.vak_id)
                const lks = basis.lkVanLesgroep(l.id)
                const lk = lks.some((k) => k.profiel_id === ik.id) ? (lks.length > 1 ? `Jij en ${lks.length - 1} andere` : 'Jij') : lkNamen(lks)
                const volgend = (items.data ?? []).find((i) => i.lesgroep_id === l.id && i.type !== 'info')
                return (
                  <Link key={l.id} to={`/vakken/${l.id}`} className="group relative overflow-hidden rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-[var(--c)]" style={{ ['--c' as string]: vak?.kleur }}>
                    <span className="absolute inset-x-0 top-0 h-1" style={{ background: vak?.kleur }} />
                    <VakBlok vak={vak} groot />
                    <p className="mt-3 truncate font-semibold" title={vak?.naam}>{vak?.naam}</p>
                    <p className="truncate text-xs text-muted" title={lkNamen(lks)}>{lk}</p>
                    <p className={cn('mt-3 truncate text-xs', volgend ? 'font-medium' : 'text-muted')}>{volgend ? `${volgend.type === 'toets' ? 'Toets' : 'Volgende'}: ${dagLabel(volgend.datum, true).toLowerCase()}` : 'Nog niets gepland'}</p>
                  </Link>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}

export function VakDetail() {
  const { id = '' } = useParams()
  const { basis, rol, ik, doel, beheert } = useMij()
  const lg = basis.lesgroep.get(id)
  const vak = basis.vakVan(id)
  const klas = basis.klas.get(lg?.klas_id ?? '')
  const lk = lkNamen(basis.lkVanLesgroep(id))
  const mag = beheert && (rol === 'admin' || (!!lg && basis.geeftLes(lg.id, ik.id)))
  const [tab, setTab] = useState<'materiaal' | 'planning' | 'punten'>('materiaal')
  const items = useItems(plusDagen(vandaag(), -14), plusDagen(vandaag(), 120), lg ? [id] : [])
  const status = useStatus(doel?.id)
  const evals = useEvaluaties(doel && lg ? [id] : [], 'vak')
  const [open, setOpen] = useState<AgendaItem | null>(null)
  const [itemForm, setItemForm] = useState<AgendaItem | null | 'nieuw'>(null)
  const [aanpassen, setAanpassen] = useState(false)
  const beheertVak = rol === 'admin' || basis.lkVanLesgroep(id).some((k) => k.profiel_id === ik.id)

  if (!lg) return <Leeg titel="Vak niet gevonden" actie={<Link to="/vakken"><Knop variant="rand">Terug</Knop></Link>} />

  const komend = (items.data ?? []).filter((i) => i.datum >= vandaag())
  const voorbij = (items.data ?? []).filter((i) => i.datum < vandaag()).reverse()
  const mijnEvals = (evals.data ?? []).filter((e) => e.gepubliceerd)

  return (
    <>
      <Link to="/vakken" className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" />Vakken</Link>
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <VakBlok vak={vak} groot />
        <div className="min-w-[10rem] flex-1">
          <h1 className="text-[26px] leading-tight font-semibold tracking-tight break-words md:text-[30px]">{vak?.naam}</h1>
          <p className="text-muted break-words">{klas?.naam} · {lk}</p>
        </div>
        {mag && (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Link to={`/resultaten?lesgroep=${id}`} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-[15px] font-medium hover:bg-surface-2"><GraduationCap className="size-4" />Resultaten</Link>
            <Knop variant="rand" onClick={() => setItemForm('nieuw')}><Plus className="size-4" />Taak/toets</Knop>
            {beheertVak && <Knop variant="rand" onClick={() => setAanpassen(true)}><Settings2 className="size-4" />Vak aanpassen</Knop>}
          </div>
        )}
      </div>

      <Segment<'materiaal' | 'planning' | 'punten'> label="Onderdeel van het vak" className="mb-4" waarde={tab} kies={setTab}
        opties={[{ w: 'materiaal', label: 'Materiaal' }, { w: 'planning', label: 'Planning' }, ...(doel ? [{ w: 'punten' as const, label: 'Resultaten' }] : [])]} />

      {tab === 'materiaal' && <MapVerkenner lesgroepId={id} mag={mag} vakNaam={vak?.naam ?? ''} klasNaam={klas?.naam ?? ''} />}

      {tab === 'planning' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Kaart titel="Komt eraan">
            {items.isLoading ? <Laden /> : komend.length ? komend.map((i) => <ItemRij key={i.id} item={i} klaar={status.data?.has(i.id)} toonDatum open={setOpen} />) : <p className="text-sm text-muted">Niets gepland.</p>}
          </Kaart>
          <Kaart titel="Voorbij (14 dagen)">
            {voorbij.length ? voorbij.map((i) => <ItemRij key={i.id} item={i} klaar={status.data?.has(i.id)} toonDatum open={setOpen} />) : <p className="text-sm text-muted">Niets.</p>}
          </Kaart>
        </div>
      )}

      {tab === 'punten' && doel && (
        <Kaart titel="Evaluaties">
          {evals.isLoading ? <Laden /> : !mijnEvals.length ? <p className="text-sm text-muted">Nog geen resultaten vrijgegeven.</p> : (
            <ul>
              {mijnEvals.map((e) => {
                const s = e.scores.find((x) => x.leerling_id === doel.id)?.score ?? null
                const p = s != null ? (s / e.max_score) * 100 : null
                return (
                  <li key={e.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                    <div className="min-w-0 flex-1"><p className="truncate font-medium">{e.titel}</p><p className="text-xs text-muted">{fmt(e.datum, 'd MMMM')} · {e.periode}</p></div>
                    <span className="text-right font-semibold num" style={{ color: pctKleur(p) }}>{s == null ? 'Geen score' : `${komma(s)} / ${komma(e.max_score, 0)}`}{p != null && <span className="block text-[11px]">{pctStatus(p)}</span>}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </Kaart>
      )}

      <ItemDetail item={open} klaar={open ? status.data?.has(open.id) : false} sluit={() => setOpen(null)} bewerk={(i) => { setOpen(null); setItemForm(i) }} />
      <ItemFormulier open={!!itemForm} item={itemForm === 'nieuw' ? null : itemForm} standaardLesgroep={id} sluit={() => setItemForm(null)} />
      <VakBewerken lgId={aanpassen ? id : null} sluit={() => setAanpassen(false)} />
    </>
  )
}
