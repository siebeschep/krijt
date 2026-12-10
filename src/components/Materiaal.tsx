import { useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  ChevronRight, ExternalLink, File, FileArchive, FileAudio, FileImage, FileVideo, Folder, FolderOpen, FolderPlus,
  Link2, MoreHorizontal, NotebookText, Pencil, Trash2, Upload,
} from 'lucide-react'
import { useMappen, useMaterialen } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import type { Map as MapT, Materiaal } from '../lib/types'
import { cn, dagLabel, fmt, markdown } from '../lib/utils'
import { Invoer, Knop, Laden, Leeg, Segment, Tekstvak, Veld, Venster, useMeld } from './ui'

/* ───────── Soort bestand ───────── */
const ext = (m: Materiaal) => (m.pad ?? m.titel).split('.').pop()?.toLowerCase() ?? ''
const BEELD = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'svg']
export function soort(m: Materiaal): { label: string; kleur: string; icoon?: typeof File } {
  if (m.type === 'notitie') return { label: 'Notitie', kleur: '#0f5c4d', icoon: NotebookText }
  if (m.type === 'link') return { label: 'Link', kleur: '#475569', icoon: Link2 }
  const e = ext(m)
  if (e === 'pdf') return { label: 'PDF', kleur: '#c2271d' }
  if (['doc', 'docx', 'odt', 'rtf'].includes(e)) return { label: 'Word', kleur: '#2b579a' }
  if (['ppt', 'pptx', 'odp', 'key'].includes(e)) return { label: 'PowerPoint', kleur: '#c4471f' }
  if (['xls', 'xlsx', 'ods', 'csv', 'numbers'].includes(e)) return { label: 'Excel', kleur: '#1f7244' }
  if (BEELD.includes(e)) return { label: 'Afbeelding', kleur: '#7c3aed', icoon: FileImage }
  if (['mp4', 'mov', 'webm', 'm4v'].includes(e)) return { label: 'Video', kleur: '#be185d', icoon: FileVideo }
  if (['mp3', 'm4a', 'wav', 'ogg'].includes(e)) return { label: 'Audio', kleur: '#0e7490', icoon: FileAudio }
  if (['zip', 'rar', '7z'].includes(e)) return { label: 'Zip', kleur: '#78716c', icoon: FileArchive }
  return { label: e ? e.toUpperCase() : 'Bestand', kleur: '#64748b', icoon: File }
}
const KORT: Record<string, string> = { PDF: 'PDF', Word: 'W', PowerPoint: 'P', Excel: 'X' }

export function SoortIcoon({ m }: { m: Materiaal }) {
  const s = soort(m)
  const I = s.icoon
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: s.kleur }} aria-hidden>
      {I ? <I className="size-[18px]" /> : <span className="text-[13px] font-bold tracking-tight">{KORT[s.label]}</span>}
    </span>
  )
}

const grootte = (b: number | null) => (b == null ? '' : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} kB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`)
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** Opent een bestand (in een nieuw tabblad), een link of een notitie. */
export function useOpenMateriaal() {
  const meld = useMeld()
  const [notitie, setNotitie] = useState<Materiaal | null>(null)
  const open = async (m: Materiaal) => {
    if (m.type === 'notitie') return setNotitie(m)
    if (m.type === 'link' && m.url) return window.open(m.url, '_blank', 'noopener')
    if (m.type === 'bestand' && m.pad) {
      const bekijkbaar = ['pdf', ...BEELD, 'mp4', 'mov', 'webm', 'mp3', 'm4a', 'txt'].includes(ext(m))
      const naam = m.titel.toLowerCase().endsWith(`.${ext(m)}`) ? m.titel : `${m.titel}.${ext(m)}`
      const venster = window.open('', '_blank')
      const { data, error } = await supabase.storage.from('materialen').createSignedUrl(m.pad, 600, bekijkbaar || isIOS() ? undefined : { download: naam })
      if (error || !data) { venster?.close(); return meld('Kon het bestand niet openen.', true) }
      if (venster) venster.location.href = data.signedUrl
      else window.location.href = data.signedUrl
    }
  }
  const venster = (
    <Venster open={!!notitie} sluit={() => setNotitie(null)} titel={notitie?.titel ?? ''} breed>
      <div className="prose-krijt leading-relaxed" dangerouslySetInnerHTML={{ __html: markdown(notitie?.inhoud ?? '') }} />
    </Venster>
  )
  return { open, venster }
}

export function MateriaalRij({ m, open, wis, extra }: { m: Materiaal; open: (m: Materiaal) => void; wis?: (m: Materiaal) => void; extra?: string }) {
  const s = soort(m)
  let host = ''
  try { host = new URL(m.url ?? '').hostname.replace(/^www\./, '') } catch { /* geen link */ }
  const sub = [s.label, m.type === 'link' ? host : grootte(m.grootte), extra ?? fmt(new Date(m.created_at), 'd MMM yyyy')].filter(Boolean).join(' · ')
  return (
    <li className="flex items-center gap-1">
      <button type="button" onClick={() => open(m)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-2"
        aria-label={`${m.titel} – ${m.type === 'notitie' ? 'notitie lezen' : m.type === 'link' ? `link naar ${host}, opent in een nieuw tabblad` : `${s.label} openen`}`}>
        <SoortIcoon m={m} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium" title={m.titel}>{m.titel}</span>
          <span className="block truncate text-xs text-muted">{sub}</span>
        </span>
        {m.type === 'link' && <ExternalLink className="size-4 shrink-0 text-muted" aria-hidden />}
      </button>
      {wis && <button type="button" onClick={() => wis(m)} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-rood-soft hover:text-rood" aria-label={`${m.titel} verwijderen`}><Trash2 className="size-4" /></button>}
    </li>
  )
}

/* ───────── Uploaden ───────── */
const MAX = 50 * 1024 * 1024
export async function uploadBestanden(bestanden: File[], doel: { lesgroepId: string; mapId?: string | null; les?: { datum: string; uur: number } | null }, voortgang?: (i: number, n: number) => void) {
  const fouten: string[] = []
  let ok = 0
  for (const [i, f] of bestanden.entries()) {
    voortgang?.(i + 1, bestanden.length)
    if (f.size > MAX) { fouten.push(`${f.name} is groter dan 50 MB`); continue }
    const pad = `${doel.lesgroepId}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\- ]+/g, '_')}`
    const up = await supabase.storage.from('materialen').upload(pad, f, { contentType: f.type || undefined })
    if (up.error) { fouten.push(`${f.name}: ${up.error.message}`); continue }
    const titel = f.name.replace(/\.[^.]+$/, '') || f.name
    const { error } = await supabase.from('materialen').insert({
      lesgroep_id: doel.lesgroepId, map_id: doel.mapId ?? null, titel, type: 'bestand', pad, grootte: f.size, mime: f.type || null,
      les_datum: doel.les?.datum ?? null, les_uur: doel.les?.uur ?? null,
    })
    if (error) { await supabase.storage.from('materialen').remove([pad]); fouten.push(`${f.name}: ${error.message}`); continue }
    ok++
  }
  return { ok, fouten }
}

export async function wisMateriaal(lijst: Materiaal[]) {
  const paden = lijst.map((m) => m.pad).filter(Boolean) as string[]
  if (paden.length) await supabase.storage.from('materialen').remove(paden)
  if (lijst.length) check(await supabase.from('materialen').delete().in('id', lijst.map((m) => m.id)))
}

/* ───────── Mappen bekijken en beheren ───────── */
export function MapVerkenner({ lesgroepId, mag, vakNaam, klasNaam }: { lesgroepId: string; mag: boolean; vakNaam: string; klasNaam: string }) {
  const [params, setParams] = useSearchParams()
  const huidig = params.get('map') ?? ''
  const mappen = useMappen(lesgroepId)
  const materialen = useMaterialen(lesgroepId)
  const qc = useQueryClient()
  const meld = useMeld()
  const { open, venster } = useOpenMateriaal()
  const [mapVenster, setMapVenster] = useState<{ id?: string; naam: string } | null>(null)
  const [menu, setMenu] = useState<MapT | null>(null)
  const [wisMap, setWisMap] = useState<MapT | null>(null)
  const [wisMat, setWisMat] = useState<Materiaal | null>(null)
  const [nieuw, setNieuw] = useState<'link' | 'notitie' | null>(null)
  const [sleep, setSleep] = useState(false)
  const kiezer = useRef<HTMLInputElement>(null)

  const alleMappen = mappen.data ?? []
  const alles = materialen.data ?? []
  const lessen = huidig === 'lessen'
  const kinderen = (id: string | null) => alleMappen.filter((m) => m.ouder_id === id)
  const onder = (id: string): string[] => [id, ...kinderen(id).flatMap((k) => onder(k.id))]
  const telIn = (id: string) => { const ids = new Set(onder(id)); return alles.filter((m) => m.map_id && ids.has(m.map_id) && !m.les_datum).length + ids.size - 1 }
  const pad = useMemo(() => {
    const p: MapT[] = []
    let m = alleMappen.find((x) => x.id === huidig)
    while (m) { p.unshift(m); m = alleMappen.find((x) => x.id === m!.ouder_id) }
    return p
  }, [alleMappen, huidig])
  const mapId = lessen ? null : pad.at(-1)?.id ?? null
  const submappen = lessen ? [] : kinderen(mapId)
  const bestanden = lessen
    ? alles.filter((m) => m.les_datum).sort((a, b) => (b.les_datum! + (b.les_uur ?? 0)).localeCompare(a.les_datum! + (a.les_uur ?? 0)))
    : alles.filter((m) => (m.map_id ?? null) === mapId && !m.les_datum)
  const bijLessen = alles.filter((m) => m.les_datum).length
  const ga = (id: string) => { const p = new URLSearchParams(params); if (id) p.set('map', id); else p.delete('map'); setParams(p) }
  const ververs = () => Promise.all([qc.invalidateQueries({ queryKey: ['mappen', lesgroepId] }), qc.invalidateQueries({ queryKey: ['materialen', lesgroepId] })])

  const upload = async (files: FileList | File[] | null) => {
    const lijst = Array.from(files ?? [])
    if (!lijst.length) return
    const r = await uploadBestanden(lijst, { lesgroepId, mapId }, (i, n) => n > 1 && meld(`Uploaden ${i} van ${n}…`))
    await ververs()
    if (r.ok) meld(r.ok === 1 ? '1 bestand gedeeld' : `${r.ok} bestanden gedeeld`)
    if (r.fouten.length) meld(r.fouten.join(' · '), true)
  }
  const bewaarMap = async () => {
    if (!mapVenster) return
    const naam = mapVenster.naam.trim()
    if (!naam) return meld('Geef de map een naam.', true)
    try {
      if (mapVenster.id) check(await supabase.from('mappen').update({ naam }).eq('id', mapVenster.id))
      else check(await supabase.from('mappen').insert({ lesgroep_id: lesgroepId, ouder_id: mapId, naam }))
      await ververs()
      meld(mapVenster.id ? 'Map hernoemd' : `Map “${naam}” gemaakt`)
      setMapVenster(null)
    } catch (e) { meld((e as Error).message, true) }
  }
  const verwijderMap = async (m: MapT) => {
    try {
      const ids = new Set(onder(m.id))
      await wisMateriaal(alles.filter((x) => x.map_id && ids.has(x.map_id)))
      check(await supabase.from('mappen').delete().eq('id', m.id))
      await ververs()
      meld(`Map “${m.naam}” verwijderd`)
    } catch (e) { meld((e as Error).message, true) }
    setWisMap(null)
  }
  const verwijderMat = async (m: Materiaal) => {
    try { await wisMateriaal([m]); await ververs(); meld(`“${m.titel}” verwijderd`) } catch (e) { meld((e as Error).message, true) }
    setWisMat(null)
  }
  const drop = (e: DragEvent) => { e.preventDefault(); setSleep(false); if (mag && !lessen) upload(e.dataTransfer.files) }

  if (mappen.isLoading || materialen.isLoading) return <Laden />
  const leeg = !submappen.length && !bestanden.length && !(huidig === '' && bijLessen)

  return (
    <section aria-label="Cursusmateriaal" onDragOver={(e) => { if (mag && !lessen) { e.preventDefault(); setSleep(true) } }} onDragLeave={() => setSleep(false)} onDrop={drop}
      className={cn('rounded-2xl border bg-surface p-3 md:p-4', sleep ? 'border-bord ring-2 ring-bord/30' : 'border-line')}>
      {/* Kruimelpad + acties */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <nav aria-label="Map" className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5 text-sm">
          <button type="button" onClick={() => ga('')} className={cn('min-h-9 rounded-lg px-2 font-medium', !huidig ? 'text-ink' : 'text-muted hover:text-ink')}>Materiaal</button>
          {lessen && <><ChevronRight className="size-4 text-muted" aria-hidden /><span className="px-2 font-medium">Bij lessen</span></>}
          {pad.map((m, i) => (
            <span key={m.id} className="flex items-center gap-0.5">
              <ChevronRight className="size-4 text-muted" aria-hidden />
              <button type="button" onClick={() => ga(m.id)} aria-current={i === pad.length - 1 ? 'page' : undefined}
                className={cn('min-h-9 max-w-[12rem] truncate rounded-lg px-2 font-medium', i === pad.length - 1 ? 'text-ink' : 'text-muted hover:text-ink')}>{m.naam}</button>
            </span>
          ))}
        </nav>
        {mag && !lessen && (
          <div className="flex flex-wrap gap-2">
            <Knop variant="rand" klein onClick={() => setMapVenster({ naam: '' })}><FolderPlus className="size-4" />Map</Knop>
            <Knop variant="rand" klein onClick={() => setNieuw('link')}><Link2 className="size-4" />Link of notitie</Knop>
            <Knop klein onClick={() => kiezer.current?.click()}><Upload className="size-4" />Uploaden</Knop>
            <input ref={kiezer} type="file" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { upload(e.target.files); e.target.value = '' }} />
          </div>
        )}
      </div>

      {leeg ? (
        <Leeg icoon={<FolderOpen className="size-5" />} titel={huidig ? 'Deze map is leeg' : 'Nog geen materiaal'}
          tekst={mag ? 'Maak een map of upload bestanden: PDF, Word, PowerPoint, Excel, afbeeldingen… (max. 50 MB per bestand). Op een computer kun je ook bestanden hierheen slepen.' : 'Je leerkracht heeft hier nog niets gedeeld.'} />
      ) : (
        <>
          {(submappen.length > 0 || (huidig === '' && bijLessen > 0)) && (
            <ul className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {submappen.map((m) => (
                <li key={m.id} className="relative">
                  <button type="button" onClick={() => ga(m.id)} className={cn('flex min-h-16 w-full items-center gap-2.5 rounded-xl border border-line bg-bg px-3 py-2.5 text-left hover:border-bord', mag && 'pr-10')}>
                    <Folder className="size-6 shrink-0 fill-[color-mix(in_srgb,var(--krijt)_55%,transparent)] text-oranje" aria-hidden />
                    <span className="min-w-0">
                      <span className="line-clamp-2 font-medium leading-snug break-words" title={m.naam}>{m.naam}</span>
                      <span className="block text-xs text-muted">{telIn(m.id) === 1 ? '1 item' : `${telIn(m.id)} items`}</span>
                    </span>
                  </button>
                  {mag && <button type="button" onClick={() => setMenu(m)} className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label={`Opties voor map ${m.naam}`}><MoreHorizontal className="size-4" /></button>}
                </li>
              ))}
              {huidig === '' && bijLessen > 0 && (
                <li>
                  <button type="button" onClick={() => ga('lessen')} className="flex min-h-16 w-full items-center gap-2.5 rounded-xl border border-dashed border-line px-3 py-2.5 text-left hover:border-bord">
                    <Folder className="size-6 shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0"><span className="block truncate font-medium">Bij lessen</span><span className="block text-xs text-muted">{bijLessen === 1 ? '1 item' : `${bijLessen} items`}</span></span>
                  </button>
                </li>
              )}
            </ul>
          )}
          {bestanden.length > 0 && (
            <ul className="-mx-1">
              {bestanden.map((m) => <MateriaalRij key={m.id} m={m} open={open} wis={mag ? setWisMat : undefined}
                extra={m.les_datum ? `${dagLabel(m.les_datum, true)}${m.les_uur ? `, ${m.les_uur}e uur` : ''}` : undefined} />)}
            </ul>
          )}
        </>
      )}

      {venster}
      <Venster open={!!menu} sluit={() => setMenu(null)} titel={menu?.naam ?? ''}>
        <div className="grid gap-2">
          <Knop variant="rand" className="justify-start" onClick={() => { setMapVenster({ id: menu!.id, naam: menu!.naam }); setMenu(null) }}><Pencil className="size-4" />Naam wijzigen</Knop>
          <Knop variant="gevaar" className="justify-start" onClick={() => { setWisMap(menu); setMenu(null) }}><Trash2 className="size-4" />Map verwijderen</Knop>
        </div>
      </Venster>
      <Venster open={!!mapVenster} sluit={() => setMapVenster(null)} titel={mapVenster?.id ? 'Naam van de map' : pad.length ? `Nieuwe map in “${pad.at(-1)!.naam}”` : 'Nieuwe map'}
        voet={<><Knop variant="rand" onClick={() => setMapVenster(null)}>Annuleren</Knop><Knop onClick={bewaarMap}>{mapVenster?.id ? 'Opslaan' : 'Maken'}</Knop></>}>
        {mapVenster && (
          <form onSubmit={(e) => { e.preventDefault(); bewaarMap() }}>
            <Veld label="Naam"><Invoer value={mapVenster.naam} onChange={(e) => setMapVenster({ ...mapVenster, naam: e.target.value })} placeholder="Bv. Hoofdstuk 3" autoFocus maxLength={100} /></Veld>
            <button type="submit" hidden />
          </form>
        )}
      </Venster>
      <Venster open={!!wisMap} sluit={() => setWisMap(null)} titel="Map verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWisMap(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={() => wisMap && verwijderMap(wisMap)}>Verwijderen</Knop></>}>
        <p>“{wisMap?.naam}” en alles erin ({wisMap ? telIn(wisMap.id) : 0} items) verdwijnt voor iedereen van {klasNaam}. Dit kan niet ongedaan worden.</p>
      </Venster>
      <Venster open={!!wisMat} sluit={() => setWisMat(null)} titel="Verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWisMat(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={() => wisMat && verwijderMat(wisMat)}>Verwijderen</Knop></>}>
        <p>“{wisMat?.titel}” verdwijnt voor iedereen van {klasNaam}{wisMat?.type === 'bestand' ? ', ook het bestand zelf' : ''}.</p>
      </Venster>
      <NieuwMateriaal open={!!nieuw} start={nieuw ?? 'link'} sluit={() => setNieuw(null)} lesgroepId={lesgroepId} mapId={mapId}
        waar={pad.length ? `${vakNaam} › ${pad.map((m) => m.naam).join(' › ')}` : vakNaam} />
    </section>
  )
}

/* ───────── Bestand, link of notitie toevoegen (ook bij een les) ───────── */
export function NieuwMateriaal({ open, sluit, lesgroepId, mapId, les, start = 'bestand', waar }: {
  open: boolean; sluit: () => void; lesgroepId: string; mapId?: string | null; les?: { datum: string; uur: number } | null; start?: 'bestand' | 'link' | 'notitie'; waar?: ReactNode
}) {
  const qc = useQueryClient()
  const meld = useMeld()
  const [type, setType] = useState<'bestand' | 'link' | 'notitie'>(start)
  const [titel, setTitel] = useState('')
  const [url, setUrl] = useState('')
  const [inhoud, setInhoud] = useState('')
  const [bestanden, setBestanden] = useState<File[]>([])
  const [bezig, setBezig] = useState(false)
  const [vorig, setVorig] = useState(open)
  if (open !== vorig) { setVorig(open); if (open) { setType(start); setTitel(''); setUrl(''); setInhoud(''); setBestanden([]) } }

  const bewaar = async () => {
    setBezig(true)
    try {
      if (type === 'bestand') {
        if (!bestanden.length) throw new Error('Kies een of meer bestanden.')
        const r = await uploadBestanden(bestanden, { lesgroepId, mapId, les }, (i, n) => n > 1 && meld(`Uploaden ${i} van ${n}…`))
        if (r.fouten.length) meld(r.fouten.join(' · '), true)
        if (!r.ok) return
      } else {
        const t = titel.trim()
        if (!t) throw new Error('Geef een titel.')
        let link = url.trim()
        if (type === 'link') {
          if (!/^https?:\/\//i.test(link)) link = 'https://' + link
          try { new URL(link) } catch { throw new Error('Dat is geen geldige link.') }
        }
        if (type === 'notitie' && !inhoud.trim()) throw new Error('Schrijf iets in de notitie.')
        check(await supabase.from('materialen').insert({
          lesgroep_id: lesgroepId, map_id: mapId ?? null, titel: t, type,
          url: type === 'link' ? link : null, inhoud: type === 'notitie' ? inhoud : null,
          les_datum: les?.datum ?? null, les_uur: les?.uur ?? null,
        }))
      }
      await qc.invalidateQueries({ queryKey: ['materialen', lesgroepId] })
      meld(les ? 'Toegevoegd bij deze les' : 'Gedeeld met de klas')
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }

  return (
    <Venster open={open} sluit={sluit} titel={les ? 'Iets toevoegen bij deze les' : 'Materiaal delen'} breed
      voet={<><Knop variant="rand" onClick={sluit}>Annuleren</Knop><Knop onClick={bewaar} bezig={bezig}>{type === 'bestand' && bestanden.length > 1 ? `${bestanden.length} bestanden delen` : 'Delen'}</Knop></>}>
      <div className="space-y-4">
        {waar && <p className="text-sm text-muted">In: <b className="font-semibold text-ink">{waar}</b></p>}
        <Segment<'bestand' | 'link' | 'notitie'> waarde={type} kies={setType} className="w-full [&>button]:flex-1"
          opties={[{ w: 'bestand', label: 'Bestanden' }, { w: 'link', label: 'Link' }, { w: 'notitie', label: les ? 'Info / notitie' : 'Notitie' }]} />
        {type === 'bestand' && (
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line px-4 py-8 text-center hover:border-bord"
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); setBestanden(Array.from(e.dataTransfer.files)) }}>
            <Upload className="size-6 text-muted" />
            <span className="font-medium">{bestanden.length ? (bestanden.length === 1 ? bestanden[0].name : `${bestanden.length} bestanden gekozen`) : 'Kies bestanden'}</span>
            <span className="text-xs text-muted">PDF, Word, PowerPoint, Excel, afbeelding… max. 50 MB per bestand. Je mag er meerdere tegelijk kiezen.</span>
            <input type="file" multiple className="sr-only" onChange={(e) => setBestanden(Array.from(e.target.files ?? []))} />
          </label>
        )}
        {type !== 'bestand' && <Veld label="Titel"><Invoer value={titel} onChange={(e) => setTitel(e.target.value)} placeholder={type === 'link' ? 'Bv. Oefeningen online' : les ? 'Bv. Breng je rekenmachine mee' : ''} /></Veld>}
        {type === 'link' && <Veld label="Link"><Invoer value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" inputMode="url" autoCapitalize="none" /></Veld>}
        {type === 'notitie' && <Veld label="Inhoud" hint="Gebruik ## voor een titel, - voor een lijst en **vet**."><Tekstvak value={inhoud} onChange={(e) => setInhoud(e.target.value)} className="min-h-40" /></Veld>}
      </div>
    </Venster>
  )
}
