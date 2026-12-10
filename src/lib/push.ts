import { supabase } from './supabase'

const BASIS = import.meta.env.BASE_URL
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const opBeginscherm = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
export const pushMogelijk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
/** Op iPhone/iPad werken meldingen enkel als Krijt op het beginscherm staat. */
export const eerstBeginscherm = () => isIOS() && !opBeginscherm()

export function registreer() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(undefined)
  return navigator.serviceWorker.register(`${BASIS}sw.js`, { scope: BASIS })
}

const naarBytes = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}
function toestel() {
  const u = navigator.userAgent
  const os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Computer'
  const br = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : ''
  return `${os}${br && !opBeginscherm() ? ` · ${br}` : opBeginscherm() ? ' · app' : ''}`
}

export async function huidigAbonnement() {
  if (!pushMogelijk()) return null
  const reg = await navigator.serviceWorker.getRegistration(BASIS)
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** Meldingen aanzetten op dit toestel. Roep op vanuit een klik (iOS vraagt dan toestemming). */
export async function zetAan() {
  const toestemming = await Notification.requestPermission()
  if (toestemming !== 'granted') throw new Error(toestemming === 'denied' ? 'Meldingen zijn geblokkeerd. Zet ze aan in de instellingen van je toestel of browser.' : 'Je gaf geen toestemming voor meldingen.')
  const reg = await registreer()
  if (!reg) throw new Error('Deze browser ondersteunt geen meldingen.')
  await navigator.serviceWorker.ready
  let sleutel = (await supabase.rpc('push_publieke_sleutel')).data as string | null
  if (!sleutel) sleutel = ((await supabase.functions.invoke('push', { body: { actie: 'sleutel' } })).data as { publiek?: string } | null)?.publiek ?? null
  if (!sleutel) throw new Error('Meldingen zijn nog niet klaar op de server. Probeer het later opnieuw.')
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: naarBytes(sleutel) }))
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  const { error } = await supabase.from('push_abonnementen').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, toestel: toestel() }, { onConflict: 'profiel_id,endpoint' })
  if (error) throw new Error(error.message)
}

/** Meldingen voor dit account op dit toestel uitzetten. */
export async function zetUit() {
  const sub = await huidigAbonnement()
  if (sub) await supabase.from('push_abonnementen').delete().eq('endpoint', sub.endpoint)
}

/** Staat dit account aangemeld voor meldingen op dit toestel? */
export async function staatAan() {
  const sub = await huidigAbonnement()
  if (!sub || Notification.permission !== 'granted') return false
  const { data } = await supabase.from('push_abonnementen').select('id').eq('endpoint', sub.endpoint).limit(1)
  return !!data?.length
}

export async function testMelding() {
  const { data, error } = await supabase.functions.invoke('push', { body: { actie: 'test' } })
  if (error) throw new Error('De testmelding kon niet verstuurd worden.')
  return data as { ok: number }
}

export const SOORTEN: { w: string; label: string; rollen: string[] }[] = [
  { w: 'berichten', label: 'Nieuwe berichten', rollen: ['leerling', 'ouder', 'leerkracht', 'admin'] },
  { w: 'resultaten', label: 'Nieuwe resultaten', rollen: ['leerling', 'ouder'] },
  { w: 'rooster', label: 'Roosterwijzigingen', rollen: ['leerling', 'ouder', 'leerkracht'] },
  { w: 'taken', label: 'Nieuwe taken en toetsen', rollen: ['leerling', 'ouder'] },
  { w: 'rapport', label: 'Rapport klaar', rollen: ['leerling', 'ouder'] },
  { w: 'afwezigheden', label: 'Afwezigheden', rollen: ['ouder', 'admin'] },
  { w: 'examens', label: 'Examens en toezichten', rollen: ['leerling', 'ouder', 'leerkracht'] },
  { w: 'afspraken', label: 'Uitnodigingen voor afspraken', rollen: ['leerling', 'ouder', 'leerkracht', 'admin'] },
]
