import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink, FileText, FolderOpen, Link2, Paperclip, Plus, Trash2, Upload } from 'lucide-react'
import { lkNamen, useEvaluaties, useItems, useMaterialen, useMij, useStatus } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { AgendaItem, Materiaal } from '../lib/types'
import { cn, dagLabel, fmt, komma, markdown, naam, pctKleur, pctStatus, plusDagen, vandaag } from '../lib/utils'
import { ItemDetail, ItemFormulier, ItemRij } from '../components/Items'
import { Invoer, Kaart, Knop, Laden, Leeg, PaginaKop, Segment, Tekstvak, VakBlok, Veld, Venster, useMeld } from '../components/ui'

export function Vakken() {
  const { lesgroepIds, basis, rol, ik } = useMij()
  const items = useItems(vandaag(), plusDagen(vandaag(), 21), lesgroepIds)
  const groepen = useMemo(() => {
    const lijst = lesgroepIds.map((id) => basis.lesgroep.get(id)!).filter(Boolean)
      .filter((l) => rol !== 'admin' || true)
      .sort((a, b) => (basis.klas.get(a.klas_id)?.naam ?? '').localeCompare(basis.klas.get(b.klas_id)?.naam ?? '') || (basis.vak.get(a.vak_id)?.naam ?? '').localeCompare(basis.vak.get(b.vak_id)?.naam ?? ''))
    const perKlas = new Map<string, typeof lijst>()
    for (const l of lijst) perKlas.set(l.klas_id, [...(perKlas.get(l.klas_id) ?? []), l])
    return [...perKlas.entries()]
  }, [lesgroepIds, basis, rol])

  return (
    <>
      <PaginaKop titel="Vakken" sub={rol === 'leerkracht' ? 'Jouw lesgroepen. Deel cursusmateriaal, links en notities.' : 'Cursusmateriaal, planning en punten per vak.'} />
      {!groepen.length && <Kaart><Leeg titel="Geen vakken" /></Kaart>}
      <div className="space-y-6">
        {groepen.map(([klasId, lijst]) => (
          <section key={klasId}>
            {(rol === 'leerkracht' || rol === 'admin' || groepen.length > 1) && <h2 className="mb-2 text-sm font-semibold text-muted">{basis.klas.get(klasId)?.naam}</h2>}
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
                    <p className={cn('mt-3 truncate text-xs', volgend ? 'font-medium' : 'text-muted')}>{volgend ? `${volgend.type === 'toets' ? 'Toets' : 'Volgende'}: ${dagLabel(volgend.datum, true).toLowerCase()}` : 'Niets gepland'}</p>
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

const ICOON = { notitie: FileText, link: Link2, bestand: Paperclip }
const SOORT = {
  notitie: { label: 'Notitie', kleur: 'bg-bord-soft text-bord' },
  link: { label: 'Link', kleur: 'bg-surface-2 text-ink' },
  bestand: { label: 'Bestand', kleur: 'bg-[color-mix(in_srgb,var(--krijt)_30%,transparent)] text-oranje' },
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
  const materialen = useMaterialen(id)
  const items = useItems(plusDagen(vandaag(), -14), plusDagen(vandaag(), 120), lg ? [id] : [])
  const status = useStatus(doel?.id)
  const evals = useEvaluaties(doel && lg ? [id] : [], 'vak')
  const [notitie, setNotitie] = useState<Materiaal | null>(null)
  const [wisMat, setWisMat] = useState<Materiaal | null>(null)
  const [nieuw, setNieuw] = useState(false)
  const [open, setOpen] = useState<AgendaItem | null>(null)
  const [itemForm, setItemForm] = useState<AgendaItem | null | 'nieuw'>(null)
  const meld = useMeld()
  const qc = useQueryClient()

  const mappen = useMemo(() => {
    const m = new Map<string, Materiaal[]>()
    for (const x of materialen.data ?? []) m.set(x.map, [...(m.get(x.map) ?? []), x])
    return [...m.entries()]
  }, [materialen.data])

  if (!lg) return <Leeg titel="Vak niet gevonden" actie={<Link to="/vakken"><Knop variant="rand">Terug</Knop></Link>} />

  const openMateriaal = async (m: Materiaal) => {
    if (m.type === 'notitie') return setNotitie(m)
    if (m.type === 'link' && m.url) return window.open(m.url, '_blank', 'noopener')
    if (m.type === 'bestand' && m.pad) {
      const venster = window.open('', '_blank')
      const { data, error } = await supabase.storage.from('materialen').createSignedUrl(m.pad, 300)
      if (error || !data) { venster?.close(); return meld('Kon het bestand niet openen.', true) }
      if (venster) venster.location.href = data.signedUrl
      else window.location.href = data.signedUrl
    }
  }
  const wis = async (m: Materiaal) => {
    try {
      if (m.pad) await supabase.storage.from('materialen').remove([m.pad])
      check(await supabase.from('materialen').delete().eq('id', m.id))
      await qc.invalidateQueries({ queryKey: ['materialen', id] })
      meld(`“${m.titel}” verwijderd`)
    } catch (e) { meld((e as Error).message, true) }
    setWisMat(null)
  }

  const komend = (items.data ?? []).filter((i) => i.datum >= vandaag())
  const voorbij = (items.data ?? []).filter((i) => i.datum < vandaag()).reverse()
  const mijnEvals = (evals.data ?? []).filter((e) => e.gepubliceerd)

  return (
    <>
      <Link to="/vakken" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" />Vakken</Link>
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <VakBlok vak={vak} groot />
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] leading-tight font-semibold tracking-tight break-words md:text-[30px]">{vak?.naam}</h1>
          <p className="text-muted break-words">{klas?.naam} · {lk}</p>
        </div>
        {mag && (
          <div className="flex gap-2">
            <Knop variant="rand" onClick={() => setItemForm('nieuw')}><Plus className="size-4" />Taak/toets</Knop>
            <Knop onClick={() => setNieuw(true)}><Upload className="size-4" />Materiaal</Knop>
          </div>
        )}
      </div>

      <Segment<'materiaal' | 'planning' | 'punten'> label="Onderdeel van het vak" className="mb-4" waarde={tab} kies={setTab}
        opties={[{ w: 'materiaal', label: 'Materiaal' }, { w: 'planning', label: 'Planning' }, ...(doel ? [{ w: 'punten' as const, label: 'Punten' }] : [])]} />

      {tab === 'materiaal' && (
        materialen.isLoading ? <Laden /> : !mappen.length ? (
          <Kaart><Leeg icoon={<FolderOpen className="size-5" />} titel="Nog geen materiaal" tekst={mag ? 'Voeg notities, links of bestanden toe.' : 'Je leerkracht heeft nog niets gedeeld.'} actie={mag && <Knop onClick={() => setNieuw(true)}><Upload className="size-4" />Materiaal</Knop>} /></Kaart>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {mappen.map(([map, lijst]) => (
              <Kaart key={map} titel={<span className="inline-flex items-center gap-2"><FolderOpen className="size-4 text-muted" />{map}</span>}>
                <ul className="-mx-2">
                  {lijst.map((m) => {
                    const I = ICOON[m.type]
                    let host = ''
                    try { host = new URL(m.url ?? '').hostname.replace(/^www\./, '') } catch { /* geen geldige link */ }
                    const inhoud = (
                      <>
                        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', SOORT[m.type].kleur)}><I className="size-4" aria-hidden /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium" title={m.titel}>{m.titel}</span>
                          <span className="block truncate text-xs text-muted">
                            <span className="font-semibold">{SOORT[m.type].label}</span>
                            {m.type === 'link' ? ` · externe website: ${host}` : ''} · {fmt(new Date(m.created_at), 'd MMM yyyy')}
                          </span>
                        </span>
                        {m.type === 'link' && <ExternalLink className="size-4 shrink-0 text-muted" aria-hidden />}
                      </>
                    )
                    const stijl = 'flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-2'
                    return (
                      <li key={m.id} className="group flex items-center gap-1">
                        {m.type === 'link' && m.url ? (
                          <a href={m.url} target="_blank" rel="noopener noreferrer" className={stijl} aria-label={`${m.titel} – link naar ${host}, opent in een nieuw tabblad`}>{inhoud}</a>
                        ) : (
                          <button type="button" onClick={() => openMateriaal(m)} className={stijl} aria-label={`${m.titel} – ${m.type === 'notitie' ? 'notitie lezen' : 'bestand openen'}`}>{inhoud}</button>
                        )}
                        {mag && <button type="button" onClick={() => setWisMat(m)} className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-rood-soft hover:text-rood" aria-label={`${m.titel} verwijderen`}><Trash2 className="size-4" /></button>}
                      </li>
                    )
                  })}
                </ul>
              </Kaart>
            ))}
          </div>
        )
      )}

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
          {evals.isLoading ? <Laden /> : !mijnEvals.length ? <p className="text-sm text-muted">Nog geen punten vrijgegeven.</p> : (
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

      <Venster open={!!notitie} sluit={() => setNotitie(null)} titel={notitie?.titel ?? ''} breed>
        <div className="prose-krijt leading-relaxed" dangerouslySetInnerHTML={{ __html: markdown(notitie?.inhoud ?? '') }} />
      </Venster>
      <Venster open={!!wisMat} sluit={() => setWisMat(null)} titel="Materiaal verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWisMat(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={() => wisMat && wis(wisMat)}>Verwijderen</Knop></>}>
        <p>“{wisMat?.titel}” verdwijnt voor alle leerlingen van {klas?.naam}.{wisMat?.type === 'bestand' ? ' Het bestand zelf wordt ook gewist.' : ''}</p>
      </Venster>
      <NieuwMateriaal open={nieuw} sluit={() => setNieuw(false)} lesgroepId={id} mappen={mappen.map(([m]) => m)} />
      <ItemDetail item={open} klaar={open ? status.data?.has(open.id) : false} sluit={() => setOpen(null)} bewerk={(i) => { setOpen(null); setItemForm(i) }} />
      <ItemFormulier open={!!itemForm} item={itemForm === 'nieuw' ? null : itemForm} standaardLesgroep={id} sluit={() => setItemForm(null)} />
    </>
  )
}

function NieuwMateriaal({ open, sluit, lesgroepId, mappen }: { open: boolean; sluit: () => void; lesgroepId: string; mappen: string[] }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const [type, setType] = useState<'notitie' | 'link' | 'bestand'>('bestand')
  const [map, setMap] = useState('')
  const [titel, setTitel] = useState('')
  const [url, setUrl] = useState('')
  const [inhoud, setInhoud] = useState('')
  const [bestand, setBestand] = useState<File | null>(null)
  const [bezig, setBezig] = useState(false)

  const bewaar = async () => {
    const t = titel.trim() || bestand?.name || ''
    if (!t) return meld('Geef een titel.', true)
    setBezig(true)
    try {
      let pad: string | null = null
      if (type === 'bestand') {
        if (!bestand) throw new Error('Kies een bestand.')
        if (bestand.size > 50 * 1024 * 1024) throw new Error('Bestand is groter dan 50 MB.')
        pad = `${lesgroepId}/${crypto.randomUUID()}-${bestand.name.replace(/[^\w.\- ]+/g, '_')}`
        const up = await supabase.storage.from('materialen').upload(pad, bestand, { contentType: bestand.type || undefined })
        if (up.error) throw new Error(up.error.message)
      }
      let link = url.trim()
      if (type === 'link') {
        if (!/^https?:\/\//i.test(link)) link = 'https://' + link
        try { new URL(link) } catch { throw new Error('Dat is geen geldige link.') }
      }
      check(await supabase.from('materialen').insert({
        lesgroep_id: lesgroepId, map: map.trim() || 'Algemeen', titel: t, type,
        url: type === 'link' ? link : null, pad, inhoud: type === 'notitie' ? inhoud : null,
      }))
      await qc.invalidateQueries({ queryKey: ['materialen', lesgroepId] })
      meld('Gedeeld met de klas')
      setTitel(''); setUrl(''); setInhoud(''); setBestand(null)
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }

  return (
    <Venster open={open} sluit={sluit} titel="Materiaal delen" breed
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop onClick={bewaar} bezig={bezig}>Delen</Knop></>}>
      <div className="space-y-4">
        <Segment<'notitie' | 'link' | 'bestand'> waarde={type} kies={setType} className="w-full [&>button]:flex-1"
          opties={[{ w: 'bestand', label: 'Bestand' }, { w: 'link', label: 'Link' }, { w: 'notitie', label: 'Notitie' }]} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Veld label="Map"><Invoer value={map} onChange={(e) => setMap(e.target.value)} placeholder="Algemeen" list="mappen" /></Veld>
          <Veld label="Titel"><Invoer value={titel} onChange={(e) => setTitel(e.target.value)} placeholder={type === 'bestand' ? 'Standaard: bestandsnaam' : ''} /></Veld>
        </div>
        <datalist id="mappen">{mappen.map((m) => <option key={m} value={m} />)}</datalist>
        {type === 'bestand' && (
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line px-4 py-8 text-center hover:border-bord"
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); setBestand(e.dataTransfer.files[0] ?? null) }}>
            <Upload className="size-6 text-muted" />
            <span className="font-medium">{bestand ? bestand.name : 'Sleep een bestand hierheen of klik'}</span>
            <span className="text-xs text-muted">PDF, Word, PowerPoint, afbeelding… max. 50 MB</span>
            <input type="file" className="sr-only" onChange={(e) => setBestand(e.target.files?.[0] ?? null)} />
          </label>
        )}
        {type === 'link' && <Veld label="Link"><Invoer value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" inputMode="url" /></Veld>}
        {type === 'notitie' && <Veld label="Inhoud" hint="Gebruik ## voor een titel, - voor een lijst en **vet**."><Tekstvak value={inhoud} onChange={(e) => setInhoud(e.target.value)} className="min-h-52" /></Veld>}
      </div>
    </Venster>
  )
}
