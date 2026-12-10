import { lkNaam, type Basis } from './data'
import type { Leerkracht, RoosterSlot, Roosterwijziging } from './types'
import { ISO_WEEKDAG } from './utils'
import { activiteitVoorLes } from './activiteiten'

export interface Les {
  sleutel: string
  lesgroep_id: string
  lesuur: number
  lokaal: string | null
  /** wie deze les écht geeft (vervanger, afwijkende leerkrachten voor dit uur, of die van het vak) */
  leerkrachten: Leerkracht[]
  status: 'normaal' | 'vervalt' | 'gewijzigd' | 'extra'
  slot?: RoosterSlot
  wijziging?: Roosterwijziging
}

/**
 * De lessen zoals ze écht doorgaan op een dag: vast rooster + wijzigingen.
 * Met `alsLeerkracht` (leerkracht-id) krijg je het rooster van die leerkracht: zijn eigen uren en de uren waarin hij invalt.
 */
export function lessenOpDag(datum: string, lesgroepIds: Iterable<string>, basis: Basis, wijzigingen: Roosterwijziging[] = [], alsLeerkracht?: string): Les[] {
  // Geen lessen in een vakantie of op een vrije dag
  if (basis.vakantieOp?.(datum)) return []
  // Tijdens de examens: geen gewone lessen
  if (basis.examenOp?.(datum)) return []
  // Vrij vanaf een lesuur (bv. klassenraden vanaf het 5e uur): de lessen daarna vallen weg
  const vrijVanaf = basis.vakantieVanaf?.(datum)?.lesuur ?? 99
  const ids = new Set(lesgroepIds)
  const wd = ISO_WEEKDAG(datum)
  const vandaagW = wijzigingen.filter((w) => w.datum === datum)
  const zoekW = (lg: string, u: number) => vandaagW.find((w) => w.lesgroep_id === lg && w.lesuur === u && w.soort !== 'extra')
  const vervanger = (w?: Roosterwijziging) => (w?.vervanger_id ? basis.leerkracht.get(w.vervanger_id) : undefined)
  const uit: Les[] = []
  for (const s of basis.rooster) {
    if (s.weekdag !== wd || s.lesuur >= vrijVanaf) continue
    const vast = basis.lkVanSlot(s)
    const w = zoekW(s.lesgroep_id, s.lesuur) ?? activiteitVoorLes(basis, datum, s.lesuur, s.lesgroep_id, vast.map((k) => k.id))
    const mijn = alsLeerkracht
      ? vast.some((k) => k.id === alsLeerkracht) || w?.vervanger_id === alsLeerkracht
      : ids.has(s.lesgroep_id)
    if (!mijn) continue
    const v = vervanger(w)
    uit.push({
      sleutel: s.id, lesgroep_id: s.lesgroep_id, lesuur: s.lesuur, slot: s, wijziging: w,
      lokaal: w?.lokaal || s.lokaal,
      leerkrachten: v ? [v] : vast,
      status: !w ? 'normaal' : w.soort === 'vervalt' ? 'vervalt' : 'gewijzigd',
    })
  }
  for (const w of vandaagW) {
    if (w.soort !== 'extra') continue
    const vast = basis.lkVanLesgroep(w.lesgroep_id)
    const mijn = alsLeerkracht ? vast.some((k) => k.id === alsLeerkracht) || w.vervanger_id === alsLeerkracht : ids.has(w.lesgroep_id)
    if (!mijn) continue
    const v = vervanger(w)
    uit.push({
      sleutel: w.id, lesgroep_id: w.lesgroep_id, lesuur: w.lesuur, wijziging: w, lokaal: w.lokaal,
      leerkrachten: v ? [v] : vast, status: 'extra',
    })
  }
  return uit.sort((a, b) => a.lesuur - b.lesuur)
}

export const STATUS_LABEL: Record<Les['status'], string> = { normaal: '', vervalt: 'Valt weg', gewijzigd: 'Gewijzigd', extra: 'Extra les' }
export const namenVan = (les: Les) => les.leerkrachten.map(lkNaam).join(', ') || 'Geen leerkracht'

/** Aantal roosterwijzigingen in een lijst lessen; een verplaatste les (weg + elders) telt als één. */
export function telWijzigingen(lessen: Les[]) {
  const gezien = new Set<string>()
  let n = 0
  for (const l of lessen) {
    if (l.status === 'normaal') continue
    const k = l.wijziging?.koppel
    if (k) { if (gezien.has(k)) continue; gezien.add(k) }
    n++
  }
  return n
}
