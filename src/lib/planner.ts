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
 * Slimme studieplanning:
 * - vroegste deadline eerst
 * - leerwerk gespreid over de dagen ervóór (toets tot 7 dagen, groot examen tot 10, taak tot 4)
 * - altijd een herhaling op de dag vóór een toets
 * - nooit meer dan je beschikbare tijd per dag, max. 2 blokken per vak per dag
 */
export function maakPlan({ items, klaar, sessies, voorkeur, vandaag }: PlanInvoer): PlanUitkomst {
  const start = datum(vandaag)
  const cap = new Map<string, number>()
  const capVan = (d: string) => {
    if (!cap.has(d)) {
      const wd = datum(d).getDay()
      const gedaanOpDag = sessies.filter((s) => s.klaar && s.datum === d).reduce((a, s) => a + s.minuten, 0)
      cap.set(d, Math.max(0, (voorkeur[String(wd)] ?? 60) - gedaanOpDag))
    }
    return cap.get(d)!
  }
  const gedaan = new Map<string, number>()
  for (const s of sessies) if (s.klaar && s.item_id) gedaan.set(s.item_id, (gedaan.get(s.item_id) ?? 0) + s.minuten)

  const relevant = items
    .filter((i) => i.datum > vandaag && (i.type === 'toets' || (i.type === 'taak' && !klaar.has(i.id))))
    .sort((a, b) => a.datum.localeCompare(b.datum) || nodigeTijd(b) - nodigeTijd(a))

  const uit = new Map<string, PlanSessie>()
  const tekort: PlanUitkomst['tekort'] = []

  for (const item of relevant) {
    let rest = nodigeTijd(item) - (gedaan.get(item.id) ?? 0)
    if (rest <= 0) continue
    const deadline = datum(item.datum)
    const venster = item.type === 'taak' ? 4 : nodigeTijd(item) >= 240 ? 10 : 7
    const dagen: string[] = []
    for (let k = venster; k >= 1; k--) {
      const d = addDays(deadline, -k)
      if (differenceInCalendarDays(d, start) >= 0) dagen.push(iso(d))
    }
    if (!dagen.length) { tekort.push({ item, minuten: rest }); continue }

    const blokken = new Map<string, number>()
    const zet = (d: string, min: number) => {
      const m = Math.min(min, capVan(d), rest)
      if (m < 15 && m < rest) return 0
      if (m <= 0) return 0
      const r = rond5(m)
      const echt = Math.min(r, capVan(d))
      if (echt <= 0) return 0
      cap.set(d, capVan(d) - echt)
      rest -= echt
      blokken.set(d, (blokken.get(d) ?? 0) + 1)
      const sleutel = `${item.id}|${d}`
      const bestaand = uit.get(sleutel)
      if (bestaand) bestaand.minuten += echt
      else uit.set(sleutel, { item_id: item.id, datum: d, minuten: echt })
      return echt
    }

    // 1. herhaling op de laatste dag
    if (item.type === 'toets') zet(dagen[dagen.length - 1], Math.min(45, Math.ceil(rest / 3)))

    // 2. rest spreiden: telkens de dag met de meeste vrije tijd, liefst nog niet gebruikt
    let veiligheid = 200
    while (rest > 0 && veiligheid-- > 0) {
      let beste: string | null = null
      let score = -Infinity
      dagen.forEach((d, idx) => {
        const vrij = capVan(d)
        const b = blokken.get(d) ?? 0
        if (vrij < 15 || b >= 2) return
        const s = vrij - b * 45 + idx * 2 // lichte voorkeur voor later (dichter bij de toets)
        if (s > score) { score = s; beste = d }
      })
      if (!beste) break
      const blok = item.type === 'taak' ? Math.min(rest, 60) : Math.min(rest, 60, Math.max(30, Math.ceil(rest / dagen.length / 5) * 5))
      if (!zet(beste, blok)) break
    }
    if (rest > 0) tekort.push({ item, minuten: rest })
  }

  return { sessies: [...uit.values()].sort((a, b) => a.datum.localeCompare(b.datum)), tekort }
}
