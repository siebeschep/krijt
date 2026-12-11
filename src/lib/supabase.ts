import { createClient } from '@supabase/supabase-js'

// De publishable key is bedoeld voor de browser; alle beveiliging zit in de Row Level Security van de database.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://qadqeavugrcexsgnmnsl.supabase.co'
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_L3LxOPkirlQi4NVeYhvJ4g_UIG0nn8d'

/** Demo-omgeving (fictieve school, demo-knoppen). Zet VITE_DEMO=0 voor een echte school. */
export const DEMO = (import.meta.env.VITE_DEMO ?? '1') !== '0'

/* ───────── Eén aanmelding per tabblad ─────────
 * Elk tabblad heeft zijn eigen "plek" voor de aanmelding. Zo kan je in twee tabbladen met verschillende
 * accounts werken, en afmelden in het ene tabblad meldt het andere niet af.
 * Een nieuw tabblad (of de app na opnieuw opstarten) neemt de laatst gebruikte aanmelding over van een
 * tabblad dat niet meer open is. */
const SLEUTEL = 'krijt-sessie-'
const isSlot = (k: string) => /^krijt-sessie-[a-z0-9]+$/.test(k)
const nieuwSlot = () => Math.random().toString(36).slice(2, 10)
const leeft = (slot: string) => Date.now() - Number(localStorage.getItem('krijt-tik-' + slot) ?? 0) < 12_000
const heeftSessie = (slot: string) => !!localStorage.getItem(SLEUTEL + slot)
/** Als app op het beginscherm (iPhone/Android): er is maar één venster, dus altijd de laatste aanmelding gebruiken. */
const alsApp = () => { try { return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true } catch { return false } }
function kiesSlot(): string {
  try {
    const bestaand = sessionStorage.getItem('krijt-slot')
    if (bestaand) return bestaand
    let slot = ''
    const oud = localStorage.getItem('krijt-sessie')
    if (oud) {
      // Aanmelding van vóór deze regeling overnemen
      slot = nieuwSlot()
      localStorage.setItem(SLEUTEL + slot, oud)
      localStorage.removeItem('krijt-sessie')
    } else {
      const app = alsApp()
      const alle = Object.keys(localStorage).filter(isSlot).map((k) => k.slice(SLEUTEL.length))
      const gebruikt = (x: string) => Number(localStorage.getItem('krijt-gebruikt-' + x) ?? 0)
      // Enkel plekken mét een aanmelding komen in aanmerking (een lege plek liet je vroeger opnieuw aanmelden).
      // In de app telt "nog open" niet: een net afgesloten app tikte soms nog enkele seconden na.
      const metSessie = alle.filter((x) => heeftSessie(x) && (app || !leeft(x))).sort((a, b) => gebruikt(b) - gebruikt(a))
      slot = metSessie[0] ?? alle.find((x) => !heeftSessie(x) && (app || !leeft(x))) ?? nieuwSlot()
      // Opruimen: lege plekken die niet meer open zijn, en te veel oude aanmeldingen
      for (const x of alle) if (x !== slot && !heeftSessie(x) && !leeft(x)) wisSlot(x)
      for (const x of metSessie.slice(5)) if (x !== slot) wisSlot(x)
    }
    sessionStorage.setItem('krijt-slot', slot)
    return slot
  } catch { return 'standaard' }
}
function wisSlot(slot: string) {
  for (const k of [SLEUTEL + slot, 'krijt-tik-' + slot, 'krijt-gebruikt-' + slot, 'krijt-naam-' + slot]) localStorage.removeItem(k)
}
export const SLOT = kiesSlot()
try {
  const tik = () => {
    localStorage.setItem('krijt-tik-' + SLOT, String(Date.now()))
    // "Laatst gebruikt" telt enkel voor een plek waar iemand aangemeld is
    if (heeftSessie(SLOT)) localStorage.setItem('krijt-gebruikt-' + SLOT, String(Date.now()))
  }
  tik()
  setInterval(tik, 4_000)
  addEventListener('pagehide', () => localStorage.setItem('krijt-tik-' + SLOT, '0'))
  addEventListener('pageshow', tik)
} catch { /* geen opslag */ }

/** Aanmeldingen in andere tabbladen of van eerder, om snel mee verder te gaan. */
export function andereAanmeldingen(): { slot: string; naam: string; open: boolean }[] {
  try {
    return Object.keys(localStorage).filter(isSlot).map((k) => k.slice(SLEUTEL.length)).filter((x) => x !== SLOT && localStorage.getItem('krijt-naam-' + x))
      .map((x) => ({ slot: x, naam: localStorage.getItem('krijt-naam-' + x)!, open: leeft(x) }))
  } catch { return [] }
}
export function gebruikAanmelding(slot: string) {
  try { sessionStorage.setItem('krijt-slot', slot) } catch { /* */ }
  location.reload()
}
export function onthoudNaam(naam: string) {
  try { localStorage.setItem('krijt-naam-' + SLOT, naam) } catch { /* */ }
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: SLEUTEL + SLOT },
})

/** Afmelden in dit tabblad (andere tabbladen en toestellen blijven aangemeld). */
export async function afmelden() {
  try { localStorage.removeItem('krijt-naam-' + SLOT) } catch { /* */ }
  await supabase.auth.signOut({ scope: 'local' })
}

/** Gooit een nette fout als Supabase er één teruggeeft. */
export function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(vertaalFout(res.error.message))
  return res.data
}

export function vertaalFout(m: string) {
  if (/Invalid login credentials/i.test(m)) return 'E-mail of wachtwoord klopt niet.'
  if (/row-level security|permission denied/i.test(m)) return 'Je hebt hier geen toegang toe.'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Geen verbinding. Controleer je internet.'
  return m
}
