import { useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowDown, ArrowUp, ChevronRight, Download, ExternalLink, Eye, EyeOff, File, FileArchive, FileAudio, FileImage, FileVideo, Folder, FolderOpen, FolderPlus,
  Link2, MoreHorizontal, NotebookText, Pencil, Share2, Trash2, Upload,
} from 'lucide-react'
import { useMappen, useMaterialen, useMij, type VakMap } from '../lib/data'
import { check, SUPABASE_KEY, SUPABASE_URL, supabase } from '../lib/supabase'
import type { Map as MapT, Materiaal } from '../lib/types'
import { cn, dagLabel, fmt } from '../lib/utils'
import { notitieHtml, notitieTekst, RijkeTekst } from './Opmaak'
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
const OFFICE = ['ppt', 'pptx', 'pps', 'ppsx', 'doc', 'docx', 'xls', 'xlsx', 'odt', 'odp', 'ods']
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** Opent een bestand (in een nieuw tabblad), een link of een notitie. Wie het vak geeft, kan een notitie ook bewerken of verwijderen. */
export function useOpenMateriaal() {
  const { basis, rol, ik } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [notitie, setNotitie] = useState<Materiaal | null>(null)
  const [bewerk, setBewerk] = useState<{ titel: string; inhoud: string } | null>(null)
  const [wisVraag, setWisVraag] = useState(false)
  const [bezig, setBezig] = useState(false)
  // Office-bestanden (PowerPoint, Word, Excel): keuze tussen bekijken in de browser en downloaden
  const [office, setOffice] = useState<{ m: Materiaal; bekijk?: string; download?: string; fout?: boolean } | null>(null)
  const mag = (m: Materiaal) => rol === 'admin' || basis.geeftLes(m.lesgroep_id, ik.id)
  const bewerkNotitie = (m: Materiaal) => { setNotitie(m); setWisVraag(false); setBewerk({ titel: m.titel, inhoud: notitieHtml(m.inhoud ?? '') }) }
  const open = async (m: Materiaal) => {
    if (m.type === 'notitie') return setNotitie(m)
    if (m.type === 'link' && m.url) return window.open(m.url, '_blank', 'noopener')
    if (m.type === 'bestand' && m.pad && OFFICE.includes(ext(m))) {
      const naam = m.titel.toLowerCase().endsWith(`.${ext(m)}`) ? m.titel : `${m.titel}.${ext(m)}`
      setOffice({ m })
      const [b, d] = await Promise.all([
        supabase.storage.from('materialen').createSignedUrl(m.pad, 3600),
        supabase.storage.from('materialen').createSignedUrl(m.pad, 3600, { download: naam }),
      ])
      if (b.error || d.error || !b.data || !d.data) return setOffice({ m, fout: true })
      return setOffice({ m, bekijk: b.data.signedUrl, download: d.data.signedUrl })
    }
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
  const sluit = () => { setNotitie(null); setBewerk(null); setWisVraag(false) }
  const bewaar = async () => {
    if (!notitie || !bewerk) return
    if (!bewerk.titel.trim()) return meld('Geef de notitie een titel.', true)
    if (!notitieTekst(bewerk.inhoud).trim()) return meld('Schrijf iets in de notitie.', true)
    setBezig(true)
    try {
      check(await supabase.from('materialen').update({ titel: bewerk.titel.trim(), inhoud: bewerk.inhoud }).eq('id', notitie.id))
      await qc.invalidateQueries({ queryKey: ['vakmateriaal'] })
      setNotitie({ ...notitie, titel: bewerk.titel.trim(), inhoud: bewerk.inhoud })
      setBewerk(null)
      meld('Notitie bewaard')
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const wis = async () => {
    if (!notitie) return
    setBezig(true)
    try {
      await wisMateriaal([notitie])
      await qc.invalidateQueries({ queryKey: ['vakmateriaal'] })
      meld(`“${notitie.titel}” verwijderd`)
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const voet = !notitie || !mag(notitie) ? undefined
    : bewerk ? <><Knop variant="rand" onClick={() => setBewerk(null)}>Annuleren</Knop><Knop onClick={bewaar} bezig={bezig}>Opslaan</Knop></>
      : wisVraag ? <><span className="mr-auto self-center text-sm font-medium">Notitie verwijderen?</span><Knop variant="rand" onClick={() => setWisVraag(false)}>Nee</Knop><Knop variant="gevaar" onClick={wis} bezig={bezig}>Verwijderen</Knop></>
        : <><Knop variant="rand" className="mr-auto" onClick={() => setWisVraag(true)}><Trash2 className="size-4" />Verwijderen</Knop><Knop onClick={() => setBewerk({ titel: notitie.titel, inhoud: notitie.inhoud ?? '' })}><Pencil className="size-4" />Bewerken</Knop></>
  const officeVenster = office && (
    <Venster open sluit={() => setOffice(null)} titel={office.m.titel}>
      <p className="mb-4 text-sm text-muted">{soort(office.m).label}{office.m.grootte ? ` · ${grootte(office.m.grootte)}` : ''}</p>
      {office.fout ? <p className="text-sm font-medium text-rood" role="alert">Kon het bestand niet openen. Probeer het later opnieuw.</p> : (
        <div className="grid gap-2 sm:grid-cols-2">
          <a href={office.bekijk ? `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(office.bekijk)}` : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!office.bekijk}
            className={cn('flex min-h-14 items-center justify-center gap-2 rounded-xl bg-bord px-4 text-[15px] font-semibold text-bord-ink', !office.bekijk && 'pointer-events-none opacity-60')}>
            <Eye className="size-4" aria-hidden />{office.bekijk ? 'Bekijken in de browser' : 'Even geduld…'}
          </a>
          <a href={office.download} download target="_blank" rel="noopener noreferrer" aria-disabled={!office.download}
            className={cn('flex min-h-14 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-[15px] font-semibold hover:bg-surface-2', !office.download && 'pointer-events-none opacity-60')}>
            <Download className="size-4" aria-hidden />Downloaden
          </a>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">Bekijken gebeurt met Microsoft Office voor het web en werkt ook op een gsm zonder PowerPoint. Downloaden om het in een app te openen.</p>
    </Venster>
  )
  const venster = (
    <>{officeVenster}
    <Venster open={!!notitie} sluit={sluit} titel={bewerk ? 'Notitie bewerken' : notitie?.titel ?? ''} breed rustig={!bewerk} voet={voet}>
      {bewerk ? (
        <div className="space-y-3">
          <Veld label="Titel"><Invoer value={bewerk.titel} maxLength={200} onChange={(e) => setBewerk({ ...bewerk, titel: e.target.value })} /></Veld>
          <div><p className="mb-1.5 text-sm font-medium">Inhoud</p><RijkeTekst waarde={bewerk.inhoud} zet={(inhoud) => setBewerk((b) => (b ? { ...b, inhoud } : b))} /></div>
        </div>
      ) : <div className="prose-krijt leading-relaxed" dangerouslySetInnerHTML={{ __html: notitieHtml(notitie?.inhoud ?? '') }} />}
    </Venster>
    </>
  )
  return { open, venster, bewerkNotitie }
}

export function MateriaalRij({ m, open, wis, menu, extra, li }: { m: Materiaal; open: (m: Materiaal) => void; wis?: (m: Materiaal) => void; menu?: (m: Materiaal) => void; extra?: string; li?: React.LiHTMLAttributes<HTMLLIElement> }) {
  const s = soort(m)
  let host = ''
  try { host = new URL(m.url ?? '').hostname.replace(/^www\./, '') } catch { /* geen link */ }
  const sub = [s.label, m.type === 'link' ? host : grootte(m.grootte), extra ?? fmt(new Date(m.created_at), 'd MMM yyyy')].filter(Boolean).join(' · ')
  return (
    <li {...li} className={cn('flex items-center gap-1 rounded-xl', li?.className)}>
      <button type="button" onClick={() => open(m)} className={cn('flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-2', m.verborgen && 'opacity-70')}
        aria-label={`${m.titel} – ${m.type === 'notitie' ? 'notitie lezen' : m.type === 'link' ? `link naar ${host}, opent in een nieuw tabblad` : `${s.label} openen`}`}>
        <SoortIcoon m={m} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium" title={m.titel}>{m.titel}</span>
          <span className="block truncate text-xs text-muted">{m.verborgen && <span className="mr-1 inline-flex items-center gap-0.5 font-semibold text-oranje"><EyeOff className="size-3" aria-hidden />Verborgen ·</span>}{sub}</span>
        </span>
        {m.type === 'link' && <ExternalLink className="size-4 shrink-0 text-muted" aria-hidden />}
      </button>
      {menu && <button type="button" onClick={() => menu(m)} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label={`Opties voor ${m.titel}`}><MoreHorizontal className="size-4" /></button>}
      {!menu && wis && <button type="button" onClick={() => wis(m)} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-rood-soft hover:text-rood" aria-label={`${m.titel} verwijderen`}><Trash2 className="size-4" /></button>}
    </li>
  )
}

/* ───────── Uploaden ───────── */
const MAX = 50 * 1024 * 1024
export type Voortgang = { i: number; n: number; naam: string; pct: number }

/** Uploadt één bestand naar de opslag en meldt hoe ver het is (0–100). */
async function zendBestand(pad: string, f: File, opVoortgang: (pct: number) => void): Promise<string | null> {
  const token = (await supabase.auth.getSession()).data.session?.access_token
  return new Promise((klaar) => {
    const x = new XMLHttpRequest()
    x.open('POST', `${SUPABASE_URL}/storage/v1/object/materialen/${pad.split('/').map(encodeURIComponent).join('/')}`)
    x.setRequestHeader('apikey', SUPABASE_KEY)
    if (token) x.setRequestHeader('Authorization', `Bearer ${token}`)
    x.setRequestHeader('x-upsert', 'false')
    x.setRequestHeader('cache-control', 'max-age=3600')
    x.setRequestHeader('content-type', f.type || 'application/octet-stream')
    x.upload.onprogress = (e) => { if (e.lengthComputable) opVoortgang(Math.round((e.loaded / e.total) * 100)) }
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) return klaar(null)
      let m = `fout ${x.status}`
      try { const r = JSON.parse(x.responseText); m = r.message ?? r.error ?? m } catch { /* */ }
      klaar(m)
    }
    x.onerror = () => klaar('geen verbinding')
    x.send(f)
  })
}

export async function uploadBestanden(bestanden: File[], doel: { lesgroepId: string; mapId?: string | null; les?: { datum: string; uur: number } | null }, voortgang?: (v: Voortgang) => void) {
  const fouten: string[] = []
  let ok = 0
  for (const [i, f] of bestanden.entries()) {
    voortgang?.({ i: i + 1, n: bestanden.length, naam: f.name, pct: 0 })
    if (f.size > MAX) { fouten.push(`${f.name} is groter dan 50 MB`); continue }
    const pad = `${doel.lesgroepId}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\- ]+/g, '_')}`
    const fout = await zendBestand(pad, f, (pct) => voortgang?.({ i: i + 1, n: bestanden.length, naam: f.name, pct }))
    if (fout) { fouten.push(`${f.name}: ${fout}`); continue }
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

/** Balk die toont hoe ver het uploaden is. */
export function UploadBalk({ v }: { v: Voortgang }) {
  return (
    <div role="status" aria-live="polite" className="rounded-xl border border-bord/30 bg-bord-soft/60 px-3 py-2.5">
      <div className="mb-1.5 flex items-center gap-2 text-sm">
        <Upload className="size-4 shrink-0 text-bord" aria-hidden />
        <span className="min-w-0 flex-1 truncate"><b className="font-semibold">Uploaden</b>{v.n > 1 ? ` ${v.i} van ${v.n}` : ''}: {v.naam}</span>
        <span className="shrink-0 font-semibold text-bord num">{v.pct}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface" aria-hidden>
        <div className="h-full rounded-full bg-bord transition-[width] duration-200" style={{ width: `${v.n > 1 ? ((v.i - 1 + v.pct / 100) / v.n) * 100 : v.pct}%` }} />
      </div>
    </div>
  )
}

export async function wisMateriaal(lijst: Materiaal[]) {
  const paden = lijst.map((m) => m.pad).filter(Boolean) as string[]
  if (paden.length) await supabase.storage.from('materialen').remove(paden)
  if (lijst.length) check(await supabase.from('materialen').delete().in('id', lijst.map((m) => m.id)))
}

/* ───────── Mappen bekijken en beheren ───────── */
export function MapVerkenner({ lesgroepId, mag: magVak, vakNaam, klasNaam }: { lesgroepId: string; mag: boolean; vakNaam: string; klasNaam: string }) {
  const { basis, rol, ik, beheert } = useMij()
  const [params, setParams] = useSearchParams()
  const huidig = params.get('map') ?? ''
  const mappen = useMappen(lesgroepId)
  const materialen = useMaterialen(lesgroepId)
  const qc = useQueryClient()
  const meld = useMeld()
  const { open, venster, bewerkNotitie } = useOpenMateriaal()
  const [mapVenster, setMapVenster] = useState<{ id?: string; naam: string } | null>(null)
  const [matMenu, setMatMenu] = useState<Materiaal | null>(null)
  const [hernoem, setHernoem] = useState<{ m: Materiaal; titel: string } | null>(null)
  const [voortgang, setVoortgang] = useState<Voortgang | null>(null)
  const [sleepId, setSleepId] = useState<string | null>(null)
  const [boven, setBoven] = useState<string | null>(null)
  const [menu, setMenu] = useState<VakMap | null>(null)
  const [wisMap, setWisMap] = useState<MapT | null>(null)
  const [deel, setDeel] = useState<{ map: VakMap; met: string[] } | null>(null)
  const [wisMat, setWisMat] = useState<Materiaal | null>(null)
  const [nieuw, setNieuw] = useState<'link' | 'notitie' | null>(null)
  const [sleep, setSleep] = useState(false)
  const kiezer = useRef<HTMLInputElement>(null)

  const alleMappen = mappen.data ?? []
  const alles = materialen.data ?? []
  const lessen = huidig === 'lessen'
  const volg = <T extends { volgorde?: number | null }>(a: T, b: T, na: (x: T) => string) => (a.volgorde ?? 1e9) - (b.volgorde ?? 1e9) || na(a).localeCompare(na(b), 'nl', { numeric: true })
  const kinderen = (id: string | null) => alleMappen.filter((m) => m.ouder_id === id).sort((a, b) => volg(a, b, (x) => x.naam))
  const onder = (id: string): string[] => [id, ...kinderen(id).flatMap((k) => onder(k.id))]
  const telIn = (id: string) => { const ids = new Set(onder(id)); return alles.filter((m) => m.map_id && ids.has(m.map_id) && !m.les_datum).length + ids.size - 1 }
  const pad = useMemo(() => {
    const p: VakMap[] = []
    let m = alleMappen.find((x) => x.id === huidig)
    while (m) { p.unshift(m); m = alleMappen.find((x) => x.id === m!.ouder_id) }
    return p
  }, [alleMappen, huidig])
  const mapId = lessen ? null : pad.at(-1)?.id ?? null
  /** Mappen die vanuit een andere klas gedeeld zijn, horen bij het vak van die klas. */
  const doelLg = pad.at(-1)?.lesgroep_id ?? lesgroepId
  const magOp = (lg: string) => beheert && (rol === 'admin' || basis.geeftLes(lg, ik.id))
  const mag = magVak && magOp(doelLg)
  const lgLabel = (lg: string) => `${basis.vakVan(lg)?.naam ?? ''} · ${basis.klas.get(basis.lesgroep.get(lg)?.klas_id ?? '')?.naam ?? ''}`
  // Een map delen kan enkel met klassen waar je hetzelfde vak geeft
  const vakNaamVan = (lg: string) => (basis.vakVan(lg)?.naam ?? '').trim().toLowerCase()
  const deelKandidaten = (m: VakMap) => {
    const mijnLks = basis.lkVanLesgroep(m.lesgroep_id).map((k) => k.id)
    return basis.lesgroepen.filter((l) => l.id !== m.lesgroep_id && vakNaamVan(l.id) === vakNaamVan(m.lesgroep_id)
      && (rol === 'admin' ? basis.lkVanLesgroep(l.id).some((k) => mijnLks.includes(k.id)) : basis.geeftLes(l.id, ik.id)))
      .sort((a, b) => lgLabel(a.id).localeCompare(lgLabel(b.id)))
  }
  const bewaarDelen = async () => {
    if (!deel) return
    const oud = deel.map.deelMet ?? []
    try {
      const weg = oud.filter((x) => !deel.met.includes(x)), bij = deel.met.filter((x) => !oud.includes(x))
      if (weg.length) check(await supabase.from('map_delen').delete().eq('map_id', deel.map.id).in('lesgroep_id', weg))
      if (bij.length) check(await supabase.from('map_delen').insert(bij.map((l) => ({ map_id: deel.map.id, lesgroep_id: l }))))
      await ververs()
      meld(deel.met.length ? `“${deel.map.naam}” is zichtbaar in ${deel.met.length === 1 ? '1 andere klas' : `${deel.met.length} andere klassen`}` : `“${deel.map.naam}” wordt niet meer gedeeld`)
      setDeel(null)
    } catch (e) { meld((e as Error).message, true) }
  }
  const stopHier = async (m: VakMap) => {
    try {
      check(await supabase.from('map_delen').delete().eq('map_id', m.id).eq('lesgroep_id', lesgroepId))
      await ververs(); meld(`“${m.naam}” staat niet meer bij ${klasNaam}`)
    } catch (e) { meld((e as Error).message, true) }
    setMenu(null)
  }
  const submappen = lessen ? [] : kinderen(mapId)
  const bestanden = lessen
    ? alles.filter((m) => m.les_datum).sort((a, b) => (b.les_datum! + (b.les_uur ?? 0)).localeCompare(a.les_datum! + (a.les_uur ?? 0)))
    : alles.filter((m) => (m.map_id ?? null) === mapId && !m.les_datum).sort((a, b) => volg(a, b, (x) => x.titel))
  const bijLessen = alles.filter((m) => m.les_datum).length
  const ga = (id: string) => { const p = new URLSearchParams(params); if (id) p.set('map', id); else p.delete('map'); setParams(p) }
  const ververs = () => qc.invalidateQueries({ queryKey: ['vakmateriaal'] })

  const upload = async (files: FileList | File[] | null) => {
    const lijst = Array.from(files ?? [])
    if (!lijst.length) return
    const r = await uploadBestanden(lijst, { lesgroepId: doelLg, mapId }, setVoortgang)
    setVoortgang(null)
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
      else check(await supabase.from('mappen').insert({ lesgroep_id: doelLg, ouder_id: mapId, naam }))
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
  const drop = (e: DragEvent) => { e.preventDefault(); setSleep(false); if (mag && !lessen && e.dataTransfer.files.length) upload(e.dataTransfer.files) }

  /** Bewaar een nieuwe volgorde (enkel wat veranderd is). */
  const herorden = async (tabel: 'mappen' | 'materialen', lijst: { id: string; volgorde?: number | null }[]) => {
    try {
      for (const [i, x] of lijst.entries()) if (x.volgorde !== (i + 1) * 10) check(await supabase.from(tabel).update({ volgorde: (i + 1) * 10 }).eq('id', x.id))
      await ververs()
    } catch (e) { meld((e as Error).message, true) }
  }
  const verplaats = <T extends { id: string; volgorde?: number | null }>(tabel: 'mappen' | 'materialen', lijst: T[], id: string, naar: number) => {
    const van = lijst.findIndex((x) => x.id === id)
    if (van < 0 || naar < 0 || naar >= lijst.length || naar === van) return
    const nieuw = [...lijst]
    const [x] = nieuw.splice(van, 1)
    nieuw.splice(naar, 0, x)
    return herorden(tabel, nieuw)
  }
  const zetVerborgen = async (tabel: 'mappen' | 'materialen', id: string, naam: string, verborgen: boolean) => {
    try {
      check(await supabase.from(tabel).update({ verborgen }).eq('id', id))
      await ververs()
      meld(verborgen ? `“${naam}” is verborgen voor leerlingen` : `“${naam}” is weer zichtbaar voor leerlingen`)
    } catch (e) { meld((e as Error).message, true) }
  }
  const bewaarTitel = async () => {
    if (!hernoem) return
    const titel = hernoem.titel.trim()
    if (!titel) return meld('Geef een naam.', true)
    try { check(await supabase.from('materialen').update({ titel }).eq('id', hernoem.m.id)); await ververs(); meld('Naam gewijzigd'); setHernoem(null) } catch (e) { meld((e as Error).message, true) }
  }
  // Slepen om de volgorde te veranderen (op een computer)
  const sleepProps = <T extends { id: string; volgorde?: number | null }>(tabel: 'mappen' | 'materialen', lijst: T[], id: string, kan: boolean) => !kan ? {} : {
    draggable: true,
    onDragStart: (e: React.DragEvent) => { e.dataTransfer.setData('text/krijt-' + tabel, id); e.dataTransfer.effectAllowed = 'move'; setSleepId(id) },
    onDragEnd: () => { setSleepId(null); setBoven(null) },
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('text/krijt-' + tabel)) { e.preventDefault(); e.stopPropagation(); setBoven(id) } },
    onDrop: (e: React.DragEvent) => {
      const van = e.dataTransfer.getData('text/krijt-' + tabel)
      if (!van) return
      e.preventDefault(); e.stopPropagation(); setBoven(null); setSleepId(null)
      verplaats(tabel, lijst, van, lijst.findIndex((x) => x.id === id))
    },
  }

  if (mappen.isLoading || materialen.isLoading) return <Laden />
  const leeg = !submappen.length && !bestanden.length && !(huidig === '' && bijLessen)

  return (
    <section aria-label="Cursusmateriaal" onDragOver={(e) => { if (mag && !lessen && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setSleep(true) } }} onDragLeave={() => setSleep(false)} onDrop={drop}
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

      {voortgang && <div className="mb-3"><UploadBalk v={voortgang} /></div>}
      {leeg ? (
        <Leeg icoon={<FolderOpen className="size-5" />} titel={huidig ? 'Deze map is leeg' : 'Nog geen materiaal'}
          tekst={mag ? 'Maak een map of upload bestanden: PDF, Word, PowerPoint, Excel, afbeeldingen… (max. 50 MB per bestand). Op een computer kun je ook bestanden hierheen slepen.' : 'Je leerkracht heeft hier nog niets gedeeld.'} />
      ) : (
        <>
          {(submappen.length > 0 || (huidig === '' && bijLessen > 0)) && (
            <ul className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {submappen.map((m) => {
                const menuOk = magVak && (magOp(m.lesgroep_id) || (m.gedeeld && magOp(lesgroepId)))
                const eigenMap = magVak && magOp(m.lesgroep_id) && !m.gedeeld
                return (
                <li key={m.id} className={cn('relative rounded-xl', sleepId === m.id && 'opacity-50', boven === m.id && sleepId !== m.id && 'ring-2 ring-bord')} {...sleepProps('mappen', submappen, m.id, eigenMap)}>
                  <button type="button" onClick={() => ga(m.id)} className={cn('flex min-h-16 w-full items-center gap-2.5 rounded-xl border border-line bg-bg px-3 py-2.5 text-left hover:border-bord', menuOk && 'pr-10', m.verborgen && 'border-dashed opacity-75')}>
                    <Folder className={cn('size-6 shrink-0', m.gedeeld ? 'fill-[color-mix(in_srgb,var(--bord)_25%,transparent)] text-bord' : 'fill-[color-mix(in_srgb,var(--krijt)_55%,transparent)] text-oranje')} aria-hidden />
                    <span className="min-w-0">
                      <span className="line-clamp-2 font-medium leading-snug break-words hyphens-auto" title={m.naam}>{m.naam}</span>
                      <span className="block text-xs text-muted">{telIn(m.id) === 1 ? '1 item' : `${telIn(m.id)} items`}</span>
                      {m.verborgen && <span className="flex items-center gap-1 text-[11px] leading-tight font-semibold text-oranje"><EyeOff className="size-3" aria-hidden />Verborgen voor leerlingen</span>}
                      {m.gedeeld && <span className="block text-[11px] leading-tight font-medium text-bord">Gedeeld uit {basis.klas.get(basis.lesgroep.get(m.lesgroep_id)?.klas_id ?? '')?.naam}</span>}
                      {!!m.deelMet?.length && <span className="block text-[11px] leading-tight font-medium text-bord">Ook in {m.deelMet.map((l) => basis.klas.get(basis.lesgroep.get(l)?.klas_id ?? '')?.naam).join(', ')}</span>}
                    </span>
                  </button>
                  {menuOk && <button type="button" onClick={() => setMenu(m)} className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label={`Opties voor map ${m.naam}`}><MoreHorizontal className="size-4" /></button>}
                </li>
                )
              })}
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
              {bestanden.map((m) => <MateriaalRij key={m.id} m={m} open={open} menu={mag ? setMatMenu : undefined}
                li={{ ...sleepProps('materialen', bestanden, m.id, mag && !lessen), className: cn(sleepId === m.id && 'opacity-50', boven === m.id && sleepId !== m.id && 'ring-2 ring-bord') } as React.LiHTMLAttributes<HTMLLIElement>}
                extra={m.les_datum ? `${dagLabel(m.les_datum, true)}${m.les_uur ? `, ${m.les_uur}e uur` : ''}` : undefined} />)}
            </ul>
          )}
        </>
      )}

      {venster}
      <Venster open={!!menu} sluit={() => setMenu(null)} titel={menu?.naam ?? ''}>
        {menu && (
          <div className="grid gap-2">
            {menu.gedeeld && <p className="text-sm text-muted">Deze map komt uit {lgLabel(menu.lesgroep_id)}. Wijzigingen zie je in alle klassen waar ze gedeeld is.</p>}
            {magOp(menu.lesgroep_id) && <Knop variant="rand" className="justify-start" onClick={() => { setMapVenster({ id: menu.id, naam: menu.naam }); setMenu(null) }}><Pencil className="size-4" />Naam wijzigen</Knop>}
            {magOp(menu.lesgroep_id) && !menu.gedeeld && menu.lesgroep_id === lesgroepId && (
              <Knop variant="rand" className="justify-start" onClick={() => { setDeel({ map: menu, met: menu.deelMet ?? [] }); setMenu(null) }}><Share2 className="size-4" />Delen met andere klassen</Knop>
            )}
            {magOp(menu.lesgroep_id) && <Knop variant="rand" className="justify-start" onClick={() => { zetVerborgen('mappen', menu.id, menu.naam, !menu.verborgen); setMenu(null) }}>{menu.verborgen ? <><Eye className="size-4" />Tonen aan leerlingen</> : <><EyeOff className="size-4" />Verbergen voor leerlingen</>}</Knop>}
            {magOp(menu.lesgroep_id) && !menu.gedeeld && submappen.length > 1 && (() => {
              const i = submappen.findIndex((x) => x.id === menu.id)
              return (
                <div className="grid grid-cols-2 gap-2">
                  <Knop variant="rand" disabled={i <= 0} onClick={() => { verplaats('mappen', submappen, menu.id, i - 1); setMenu(null) }}><ArrowUp className="size-4" />Naar voren</Knop>
                  <Knop variant="rand" disabled={i >= submappen.length - 1} onClick={() => { verplaats('mappen', submappen, menu.id, i + 1); setMenu(null) }}><ArrowDown className="size-4" />Naar achteren</Knop>
                </div>
              )
            })()}
            {menu.gedeeld && magOp(lesgroepId) && <Knop variant="rand" className="justify-start" onClick={() => stopHier(menu)}><EyeOff className="size-4" />Niet meer tonen in {klasNaam}</Knop>}
            {magOp(menu.lesgroep_id) && <Knop variant="gevaar" className="justify-start" onClick={() => { setWisMap(menu); setMenu(null) }}><Trash2 className="size-4" />Map verwijderen</Knop>}
          </div>
        )}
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
        <p>“{wisMap?.naam}” en alles erin ({wisMap ? telIn(wisMap.id) : 0} items) verdwijnt voor iedereen{(wisMap as VakMap | null)?.deelMet?.length || (wisMap as VakMap | null)?.gedeeld ? ', in alle klassen waar de map gedeeld is' : ` van ${klasNaam}`}. Dit kan niet ongedaan worden.</p>
      </Venster>
      <Venster open={!!deel} sluit={() => setDeel(null)} titel={deel ? `“${deel.map.naam}” delen` : ''}
        voet={<><Knop variant="rand" onClick={() => setDeel(null)}>Annuleren</Knop><Knop onClick={bewaarDelen}>Opslaan</Knop></>}>
        {deel && (() => {
          const kand = deelKandidaten(deel.map)
          return (
            <fieldset>
              <legend className="mb-2 text-sm text-muted">Kies in welke andere klassen met {basis.vakVan(deel.map.lesgroep_id)?.naam ?? 'hetzelfde vak'} deze map (met alles erin) ook verschijnt. Wat je erin zet of verandert, zie je overal.</legend>
              {!kand.length && <p className="rounded-xl bg-surface-2/70 px-3 py-3 text-sm text-muted">Je geeft {basis.vakVan(deel.map.lesgroep_id)?.naam ?? 'dit vak'} in geen andere klassen.</p>}
              <ul className="space-y-1">
                {kand.map((l) => (
                  <li key={l.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-surface-2">
                      <input type="checkbox" className="size-5 accent-[var(--bord)]" checked={deel.met.includes(l.id)}
                        onChange={(e) => setDeel({ ...deel, met: e.target.checked ? [...deel.met, l.id] : deel.met.filter((x) => x !== l.id) })} />
                      <span>{lgLabel(l.id)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )
        })()}
      </Venster>
      <Venster open={!!wisMat} sluit={() => setWisMat(null)} titel="Verwijderen?"
        voet={<><Knop variant="rand" onClick={() => setWisMat(null)}>Annuleren</Knop><Knop variant="gevaar" onClick={() => wisMat && verwijderMat(wisMat)}>Verwijderen</Knop></>}>
        <p>“{wisMat?.titel}” verdwijnt voor iedereen van {klasNaam}{wisMat?.type === 'bestand' ? ', ook het bestand zelf' : ''}.</p>
      </Venster>
      <Venster open={!!matMenu} sluit={() => setMatMenu(null)} titel={matMenu?.titel ?? ''}>
        {matMenu && (() => {
          const m = matMenu
          const i = bestanden.findIndex((x) => x.id === m.id)
          const sluitEn = (f: () => void) => () => { setMatMenu(null); f() }
          return (
            <div className="grid gap-2">
              {m.type === 'notitie' && <Knop variant="rand" className="justify-start" onClick={sluitEn(() => bewerkNotitie(m))}><Pencil className="size-4" />Notitie bewerken</Knop>}
              <Knop variant="rand" className="justify-start" onClick={sluitEn(() => setHernoem({ m, titel: m.titel }))}><Pencil className="size-4" />Naam wijzigen</Knop>
              <Knop variant="rand" className="justify-start" onClick={sluitEn(() => zetVerborgen('materialen', m.id, m.titel, !m.verborgen))}>{m.verborgen ? <><Eye className="size-4" />Tonen aan leerlingen</> : <><EyeOff className="size-4" />Verbergen voor leerlingen</>}</Knop>
              {!lessen && bestanden.length > 1 && (
                <div className="grid grid-cols-2 gap-2">
                  <Knop variant="rand" disabled={i <= 0} onClick={sluitEn(() => verplaats('materialen', bestanden, m.id, i - 1))}><ArrowUp className="size-4" />Omhoog</Knop>
                  <Knop variant="rand" disabled={i >= bestanden.length - 1} onClick={sluitEn(() => verplaats('materialen', bestanden, m.id, i + 1))}><ArrowDown className="size-4" />Omlaag</Knop>
                </div>
              )}
              <Knop variant="gevaar" className="justify-start" onClick={sluitEn(() => setWisMat(m))}><Trash2 className="size-4" />Verwijderen</Knop>
              {!lessen && bestanden.length > 1 && <p className="text-xs text-muted">Op een computer kan je ook slepen om de volgorde te veranderen.</p>}
            </div>
          )
        })()}
      </Venster>
      <Venster open={!!hernoem} sluit={() => setHernoem(null)} titel="Naam wijzigen"
        voet={<><Knop variant="rand" onClick={() => setHernoem(null)}>Annuleren</Knop><Knop onClick={bewaarTitel}>Opslaan</Knop></>}>
        {hernoem && (
          <form onSubmit={(e) => { e.preventDefault(); bewaarTitel() }}>
            <Veld label="Naam"><Invoer value={hernoem.titel} onChange={(e) => setHernoem({ ...hernoem, titel: e.target.value })} maxLength={200} /></Veld>
            <button type="submit" hidden />
          </form>
        )}
      </Venster>
      <NieuwMateriaal open={!!nieuw} start={nieuw ?? 'link'} sluit={() => setNieuw(null)} lesgroepId={doelLg} mapId={mapId}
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
  const [voortgang, setVoortgang] = useState<Voortgang | null>(null)
  const [vorig, setVorig] = useState(open)
  if (open !== vorig) { setVorig(open); if (open) { setType(start); setTitel(''); setUrl(''); setInhoud(''); setBestanden([]) } }

  const bewaar = async () => {
    setBezig(true)
    try {
      if (type === 'bestand') {
        if (!bestanden.length) throw new Error('Kies een of meer bestanden.')
        const r = await uploadBestanden(bestanden, { lesgroepId, mapId, les }, setVoortgang)
        setVoortgang(null)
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
        if (type === 'notitie' && !notitieTekst(inhoud).trim()) throw new Error('Schrijf iets in de notitie.')
        check(await supabase.from('materialen').insert({
          lesgroep_id: lesgroepId, map_id: mapId ?? null, titel: t, type,
          url: type === 'link' ? link : null, inhoud: type === 'notitie' ? inhoud : null,
          les_datum: les?.datum ?? null, les_uur: les?.uur ?? null,
        }))
      }
      await qc.invalidateQueries({ queryKey: ['vakmateriaal'] })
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
        {type === 'notitie' && <div><p className="mb-1.5 text-sm font-medium">Inhoud</p><RijkeTekst key={String(vorig)} waarde="" zet={setInhoud} /></div>}
        {voortgang && <UploadBalk v={voortgang} />}
      </div>
    </Venster>
  )
}
