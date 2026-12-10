import { addDays, differenceInCalendarDays } from 'date-fns'
import type { AgendaItem, Studiesessie } from './types'
import { datum, iso } from './utils'

export const STANDAARD_TIJD = { toets: 120, taak: 45 } as const
export const nodigeTijd = (i: AgendaItem) => i.studietijd ?? (i.type === 'toets' ? STANDAARD_TIJD.toets : STANDAARD_TIJD.taak)

export interface PlanInvoer {
  items: AgendaItem[]
  klaar: Set<string>
  sessies: Studiesessie[]
  /** minuten per weekdag, sleutel = getDay() (0 = zondag) */
  voorkeur: Record<string, number>
  vandaag: string
}
export interface PlanSessie { item_id: string; datum: string; minuten: number }
export interface PlanUitkomst {
  sessies: PlanSessie[]
  tekort: { item: AgendaItem; minuten: number }[]
}

const rond5 = (n: number) => Math.max(5, Math.round(n / 5) * 5)

/**
 * Slimme studieplanning ("blokken"):
 * - vroegste deadline eerst
 * - leerwerk zo dicht mogelijk vóór de toets: de dag ervoor eerst, dan de dag daarvoor, …
 *   zodat elke dag rond één of twee vakken draait in plaats van overal een beetje
 * - toets tot 7 dagen terug, groot examen tot 10, taak tot 4
 * - nooit meer dan je beschikbare tijd per dag, geen blokjes korter dan 15 minuten
 */
export function maakPlan({ items, klaar, sessies, voorkeur, vandaag }: PlanInvoer): PlanUitkomst {
  const start = datum(vandaag)
  // Wat al afgewerkt is of wat je zelf inplande, blijft staan: telt mee voor de toets en neemt tijd op die dag
  const vast = sessies.filter((s) => s.klaar || s.handmatig)
  const cap = new Map<string, number>()
  const capVan = (d: string) => {
    if (!cap.has(d)) {
      const wd = datum(d).getDay()
      const gedaanOpDag = vast.filter((s) => s.datum === d).reduce((a, s) => a + s.minuten, 0)
      cap.set(d, Math.max(0, (voorkeur[String(wd)] ?? 60) - gedaanOpDag))
    }
    return cap.get(d)!
  }
  const gedaan = new Map<string, number>()
  for (const s of vast) if (s.item_id) gedaan.set(s.item_id, (gedaan.get(s.item_id) ?? 0) + s.minuten)

  const relevant = items
    .filter((i) => i.datum > vandaag && (i.type === 'toets' || (i.type === 'taak' && !klaar.has(i.id))))
    .sort((a, b) => a.datum.localeCompare(b.datum) || nodigeTijd(b) - nodigeTijd(a))

  const uit = new Map<string, PlanSessie>()
  const tekort: PlanUitkomst['tekort'] = []

  for (const item of relevant) {
    let rest = nodigeTijd(item) - (gedaan.get(item.id) ?? 0)
    if (rest <= 0) continue
    const groot = nodigeTijd(item) >= 240
    const venster = item.type === 'taak' ? 4 : groot ? 10 : 7
    const zelfdeDag = Math.max(1, relevant.filter((x) => x.type === 'toets' && x.datum === item.datum).length)
    const plafond = item.type === 'taak' ? 60 : Math.max(45, Math.round((groot ? 180 : 90) / zelfdeDag))
    const deadline = datum(item.datum)
    const dagen: string[] = []
    for (let k = 1; k <= venster; k++) {
      const d = addDays(deadline, -k)
      if (differenceInCalendarDays(d, start) >= 0) dagen.push(iso(d))
    }
    const zet = (d: string, wil: number) => {
      const m = Math.min(wil, capVan(d), rest)
      if (m <= 0 || (m < 15 && m < rest)) return
      const echt = Math.min(rond5(m), capVan(d), rest)
      if (echt <= 0) return
      cap.set(d, capVan(d) - echt)
      rest -= echt
      const sleutel = `${item.id}|${d}`
      const bestaand = uit.get(sleutel)
      if (bestaand) bestaand.minuten += echt
      else uit.set(sleutel, { item_id: item.id, datum: d, minuten: echt })
    }
    // 1. van de dag vóór de toets terug in de tijd, met een plafond per dag
    for (const d of dagen) { if (rest <= 0) break; zet(d, plafond) }
    // 2. wat overblijft: bestaande blokken verlengen of vrije tijd opvullen
    for (const d of dagen) { if (rest <= 0) break; zet(d, rest) }
    if (rest > 0) tekort.push({ item, minuten: rest })
  }

  return { sessies: [...uit.values()].sort((a, b) => a.datum.localeCompare(b.datum)), tekort }
}
