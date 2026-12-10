import { useSyncExternalStore } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { check, supabase } from './supabase'

/** Eigen indeling van het menu: volgorde (zonder Vandaag) en welke knoppen onderaan op de gsm staan. */
export interface Menu { volgorde: string[]; balk: string[] }
export const STANDAARD_BALK = ['/agenda', '/resultaten', '/berichten']
export const MAX_BALK = 4

/* Indeling enkel voor dit toestel (localStorage), gedeeld tussen alle onderdelen van de app */
const luisteraars = new Set<() => void>()
const cache = new Map<string, Menu | null>()
const sleutel = (uid: string) => `krijt-menu-${uid}`
function leesToestel(uid: string): Menu | null {
  if (!cache.has(uid)) {
    let m: Menu | null = null
    try { m = JSON.parse(localStorage.getItem(sleutel(uid)) ?? 'null') } catch { m = null }
    cache.set(uid, m)
  }
  return cache.get(uid) ?? null
}
function zetToestel(uid: string, m: Menu | null) {
  try { if (m) localStorage.setItem(sleutel(uid), JSON.stringify(m)); else localStorage.removeItem(sleutel(uid)) } catch { /* privémodus */ }
  cache.set(uid, m)
  luisteraars.forEach((f) => f())
}

export function useMenu(uid: string) {
  const qc = useQueryClient()
  const account = useQuery({
    queryKey: ['menu', uid],
    staleTime: 5 * 60_000,
    queryFn: async () => ((check(await supabase.from('menuvoorkeuren').select('volgorde,balk').eq('profiel_id', uid)) as Menu[])[0] ?? null),
  })
  const toestel = useSyncExternalStore((f) => { luisteraars.add(f); return () => luisteraars.delete(f) }, () => leesToestel(uid))
  const menu = toestel ?? account.data ?? null
  const bron: 'account' | 'toestel' = toestel ? 'toestel' : 'account'

  /** Bewaar voor al je toestellen of enkel voor dit toestel. `null` = standaardindeling. */
  async function bewaar(m: Menu | null, waar: 'account' | 'toestel') {
    if (waar === 'toestel') return zetToestel(uid, m ?? { volgorde: [], balk: STANDAARD_BALK })
    zetToestel(uid, null)
    if (m) check(await supabase.from('menuvoorkeuren').upsert({ profiel_id: uid, volgorde: m.volgorde, balk: m.balk.slice(0, MAX_BALK) }))
    else check(await supabase.from('menuvoorkeuren').delete().eq('profiel_id', uid))
    qc.setQueryData(['menu', uid], m)
  }
  return { menu, bron, bewaar, laden: account.isLoading }
}

/** Zet items in de gekozen volgorde; onbekende (nieuwe) items komen achteraan in hun standaardvolgorde. */
export function inVolgorde<T extends { pad: string }>(lijst: T[], volgorde: string[]) {
  if (!volgorde.length) return lijst
  const plek = (p: string) => { const i = volgorde.indexOf(p); return i < 0 ? 1000 : i }
  return lijst.map((x, i) => ({ x, i })).sort((a, b) => plek(a.x.pad) - plek(b.x.pad) || a.i - b.i).map(({ x }) => x)
}
