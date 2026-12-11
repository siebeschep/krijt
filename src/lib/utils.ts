import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns'
import { nlBE } from 'date-fns/locale'
import type { ItemType, Profiel, Rol } from './types'

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** Lesuren van de school. Wordt bij het laden overschreven met wat de directie instelde. */
export const LESUREN: Record<number, [string, string]> = {
  1: ['08:25', '09:15'],
  2: ['09:15', '10:05'],
  3: ['10:20', '11:10'],
  4: ['11:10', '12:00'],
  5: ['12:55', '13:45'],
  6: ['13:45', '14:35'],
  7: ['14:45', '15:35'],
  8: ['15:35', '16:25'],
}
export function zetLesuren(rijen: { nummer: number; begin: string; einde: string }[]) {
  if (!rijen.length) return
  for (const k of Object.keys(LESUREN)) delete LESUREN[Number(k)]
  for (const r of rijen) LESUREN[r.nummer] = [r.begin.slice(0, 5), r.einde.slice(0, 5)]
}
export const UREN = () => Object.keys(LESUREN).map(Number).sort((a, b) => a - b)

/** Pauzes met een naam, per lesuur waarna ze vallen. Ingesteld door de directie. */
export const PAUZES: Record<number, string> = {}
let pauzesGeladen = false
export function zetPauzes(rijen: { na_lesuur: number; naam: string }[] | null) {
  if (!rijen) return
  pauzesGeladen = true
  for (const k of Object.keys(PAUZES)) delete PAUZES[Number(k)]
  for (const r of rijen) PAUZES[r.na_lesuur] = r.naam
}
const minuten = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
/** De pauze ná lesuur u (met naam en tijden), of null. */
export function pauzeNa(u: number): { naam: string; begin: string; einde: string } | null {
  const dit = LESUREN[u]
  const volgend = LESUREN[UREN().find((x) => x > u) ?? -1]
  if (!dit || !volgend) return null
  if (pauzesGeladen) return PAUZES[u] ? { naam: PAUZES[u], begin: dit[1], einde: volgend[0] } : null
  const gat = minuten(volgend[0]) - minuten(dit[1])
  return gat >= 10 ? { naam: gat >= 40 ? 'Middagpauze' : 'Speeltijd', begin: dit[1], einde: volgend[0] } : null
}
/** Pauzes tussen lesuur a en lesuur b (a < b). */
export function pauzesTussen(a: number, b: number) {
  return UREN().filter((u) => u >= a && u < b).map(pauzeNa).filter(Boolean) as { naam: string; begin: string; einde: string }[]
}
/** Valt er een pauze vlak vóór dit lesuur? */
export function pauzeVoor(u: number) {
  const vorig = [...UREN()].reverse().find((x) => x < u)
  return vorig != null && !!pauzeNa(vorig)
}

export const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag']
export const DAGEN_KORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za']

/** 'yyyy-MM-dd' in lokale tijd (nooit toISOString). */
export const iso = (d: Date) => format(d, 'yyyy-MM-dd')
export const vandaag = () => iso(new Date())
/** Lokale datum uit 'yyyy-MM-dd'. */
export const datum = (s: string) => {
  const d = parseISO(s)
  return isValid(d) ? d : new Date()
}
export const plusDagen = (s: string, n: number) => iso(addDays(datum(s), n))
export const fmt = (d: Date | string, f: string) => format(typeof d === 'string' ? datum(d) : d, f, { locale: nlBE })

/** 'Vandaag', 'Morgen', 'Gisteren' of 'donderdag 10 december'. */
export function dagLabel(s: string, kort = false) {
  const n = differenceInCalendarDays(datum(s), new Date())
  if (n === 0) return 'Vandaag'
  if (n === 1) return 'Morgen'
  if (n === -1) return 'Gisteren'
  return kort ? fmt(s, 'EEE d MMM') : fmt(s, 'EEEE d MMMM')
}
export const dagenTot = (s: string) => differenceInCalendarDays(datum(s), new Date())

export function relTijd(ts: string) {
  const d = new Date(ts)
  const n = differenceInCalendarDays(new Date(), d)
  if (n === 0) return format(d, 'HH:mm')
  if (n === 1) return 'gisteren'
  if (n < 7) return format(d, 'EEEE', { locale: nlBE })
  return format(d, 'd MMM', { locale: nlBE })
}

/** Netjes aan elkaar: geen dubbele of losse spaties, lege stukken vallen weg */
export const volleNaam = (...delen: (string | null | undefined)[]) => delen.map((d) => (d ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ')
/** Stukken tekst met ' · ' ertussen; lege stukken vallen weg (geen losse scheidingstekens) */
export const zin = (...delen: (string | number | null | undefined | false)[]) => delen.map((d) => (d === false || d == null ? '' : String(d).trim())).filter(Boolean).join(' · ')
/** "1 les", "3 lessen" */
export const aantal = (n: number, een: string, meer: string) => `${n} ${n === 1 ? een : meer}`
export const naam = (p?: Pick<Profiel, 'voornaam' | 'achternaam'> | null) => (p ? volleNaam(p.voornaam, p.achternaam) || 'Onbekend' : 'Onbekend')
export const initialen = (p?: Pick<Profiel, 'voornaam' | 'achternaam'> | null) =>
  p ? `${p.voornaam[0] ?? ''}${p.achternaam.split(' ').pop()?.[0] ?? ''}`.toUpperCase() : '?'

export const ROL_LABEL: Record<Rol, string> = { leerling: 'Leerling', leerkracht: 'Leerkracht', ouder: 'Ouder', admin: 'Directie' }
export const ROL_MEERVOUD: Record<Rol, string> = { leerling: 'leerlingen', leerkracht: 'leerkrachten', ouder: 'ouders', admin: 'directie' }
/** 'a', 'a en b', 'a, b en c' */
export const opsomming = (l: string[]) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} en ${l[l.length - 1]}`)
export function pctStatus(p: number | null) {
  if (p == null) return ''
  return p < 50 ? 'Tekort' : p < 60 ? 'Krap' : 'Voldoende'
}

export const TYPE_META: Record<ItemType, { label: string; kleur: string; zacht: string }> = {
  toets: { label: 'Toets', kleur: 'var(--rood)', zacht: 'var(--rood-soft)' },
  taak: { label: 'Taak', kleur: 'var(--bord)', zacht: 'var(--bord-soft)' },
  meebrengen: { label: 'Meebrengen', kleur: 'var(--oranje)', zacht: 'color-mix(in srgb, var(--krijt) 30%, transparent)' },
  info: { label: 'Info', kleur: 'var(--muted)', zacht: 'var(--surface-2)' },
}

export function pctKleur(p: number | null) {
  if (p == null) return 'var(--muted)'
  if (p < 50) return 'var(--rood)'
  if (p < 60) return 'var(--oranje)'
  return 'var(--bord)'
}
export const afronden = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d
export const komma = (n: number | null | undefined, d = 1) =>
  n == null || Number.isNaN(n) ? '–' : afronden(n, d).toLocaleString('nl-BE', { maximumFractionDigits: d })

export function minutenTekst(m: number) {
  if (m < 60) return `${m} min`
  const u = Math.floor(m / 60)
  const r = m % 60
  return r ? `${u} u ${r}` : `${u} u`
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}
/** Kleine, veilige markdown: ## titels, - lijsten, 1. lijsten, **vet**, links. */
export function markdown(src: string) {
  const out: string[] = []
  let lijst: 'ul' | 'ol' | null = null
  const sluit = () => { if (lijst) { out.push(`</${lijst}>`); lijst = null } }
  const inline = (t: string) =>
    esc(t)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener" class="underline text-bord">$1</a>')
  for (const raw of src.split('\n')) {
    const l = raw.trimEnd()
    let m: RegExpMatchArray | null
    if ((m = l.match(/^#{1,3}\s+(.*)/))) { sluit(); out.push(`<h2>${inline(m[1])}</h2>`) }
    else if ((m = l.match(/^\s*[-•]\s+(.*)/))) { if (lijst !== 'ul') { sluit(); out.push('<ul>'); lijst = 'ul' } out.push(`<li>${inline(m[1])}</li>`) }
    else if ((m = l.match(/^\s*\d+\.\s+(.*)/))) { if (lijst !== 'ol') { sluit(); out.push('<ol>'); lijst = 'ol' } out.push(`<li>${inline(m[1])}</li>`) }
    else if (!l.trim()) { sluit() }
    else { sluit(); out.push(`<p>${inline(l)}</p>`) }
  }
  sluit()
  return out.join('')
}

export function groet() {
  const u = new Date().getHours()
  return u < 6 ? 'Goeienacht' : u < 12 ? 'Goeiemorgen' : u < 18 ? 'Goeiemiddag' : 'Goeienavond'
}

/** Huidig lesuur (of null) op basis van de klok. */
export function huidigLesuur(now = new Date()) {
  const hm = format(now, 'HH:mm')
  for (const [u, [b, e]] of Object.entries(LESUREN)) if (hm >= b && hm < e) return Number(u)
  return null
}

/** Waar zitten we nu in de schooldag? Een lesuur met hoe ver het al gevorderd is (0–1), of een pauze na een lesuur. */
export function nuInDag(now = new Date()): { lesuur: number; deel: number; tijd: string } | { pauzeNa: number; tijd: string } | null {
  const hm = format(now, 'HH:mm')
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  const m = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
  const uren = Object.entries(LESUREN).map(([u, [b, e]]) => [Number(u), b, e] as const).sort((a, b) => a[0] - b[0])
  for (const [u, b, e] of uren) if (hm >= b && hm < e) return { lesuur: u, deel: (m - min(b)) / Math.max(1, min(e) - min(b)), tijd: hm }
  for (let i = 0; i < uren.length - 1; i++) if (hm >= uren[i][2] && hm < uren[i + 1][1]) return { pauzeNa: uren[i][0], tijd: hm }
  return null
}

export const ISO_WEEKDAG = (s: string) => {
  const d = datum(s).getDay()
  return d === 0 ? 7 : d
}

/* ───────── Klassen per jaar (5BTCSW1 → 5de jaar) ───────── */
export const klasVolgorde = (a: string, b: string) => a.localeCompare(b, 'nl', { numeric: true, sensitivity: 'base' })
export const jaarVan = (klasNaam: string) => klasNaam.match(/^\d+/)?.[0] ?? ''
export const jaarLabel = (jaar: string) => (jaar ? `${jaar}${jaar === '1' ? 'ste' : 'de'} jaar` : 'Andere')
/** Groepeert dingen per jaar, op volgorde (1ste jaar eerst). */
export function perJaar<T>(lijst: T[], klasNaam: (x: T) => string): [string, T[]][] {
  const m = new Map<string, T[]>()
  for (const x of [...lijst].sort((a, b) => klasVolgorde(klasNaam(a), klasNaam(b)))) {
    const j = jaarVan(klasNaam(x))
    m.set(j, [...(m.get(j) ?? []), x])
  }
  return [...m.entries()].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : Number(a) - Number(b)))
}

/** Snelle actie uit de beheer-app (…?nieuw=1): één keer meteen het formulier openen. */
let nieuwGelezen = 0
export function startNieuw(): boolean {
  try {
    const u = new URL(location.href)
    // React roept dit in de ontwikkelmodus twee keer na elkaar op: dan geldt het nog
    if (!u.searchParams.has('nieuw')) return Date.now() - nieuwGelezen < 400
    u.searchParams.delete('nieuw')
    history.replaceState(history.state, '', u.pathname + u.search + u.hash)
    nieuwGelezen = Date.now()
    return true
  } catch { return false }
}

export const schoonGebruikersnaam = (s: string) => s.toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '')
