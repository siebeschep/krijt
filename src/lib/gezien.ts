import { useSyncExternalStore } from 'react'
import type { Les } from './rooster'
import type { Roosterwijziging } from './types'

/* Welke roosterwijzigingen heeft deze gebruiker al gezien? (op dit toestel) — voor het getal in het menu */
const luisteraars = new Set<() => void>()
const cache = new Map<string, Set<string>>()
const sleutel = (uid: string) => `krijt-gezien-wijz-${uid}`
function lees(uid: string) {
  let s = cache.get(uid)
  if (!s) {
    try { s = new Set(JSON.parse(localStorage.getItem(sleutel(uid)) ?? '[]') as string[]) } catch { s = new Set() }
    cache.set(uid, s)
  }
  return s
}
/** Een wijziging telt opnieuw als ze inhoudelijk verandert. */
export const wijzSleutel = (w: Roosterwijziging) => [w.id, w.soort, w.datum, w.lesuur, w.lokaal ?? '', w.vervanger_id ?? '', w.opmerking ?? ''].join('|')

export function markeerGezien(uid: string, lessen: Les[]) {
  const oud = lees(uid)
  const nieuw = lessen.flatMap((l) => (l.wijziging ? [wijzSleutel(l.wijziging)] : [])).filter((k) => !oud.has(k))
  if (!nieuw.length) return
  const lijst = [...oud, ...nieuw].slice(-500)
  cache.set(uid, new Set(lijst))
  try { localStorage.setItem(sleutel(uid), JSON.stringify(lijst)) } catch { /* privémodus */ }
  luisteraars.forEach((f) => f())
}
export function useGezien(uid: string) {
  return useSyncExternalStore((f) => { luisteraars.add(f); return () => luisteraars.delete(f) }, () => lees(uid))
}
