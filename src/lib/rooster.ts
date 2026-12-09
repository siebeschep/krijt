import type { Basis } from './data'
import type { RoosterSlot, Roosterwijziging } from './types'
import { ISO_WEEKDAG } from './utils'

export interface Les {
  sleutel: string
  lesgroep_id: string
  lesuur: number
  lokaal: string | null
  leerkracht_id: string | null
  status: 'normaal' | 'vervalt' | 'gewijzigd' | 'extra'
  slot?: RoosterSlot
  wijziging?: Roosterwijziging
}

/**
 * De lessen zoals ze écht doorgaan op een dag: vast rooster + wijzigingen.
 * `alsVervanger` voegt lessen toe waarin die leerkracht invalt.
 */
export function lessenOpDag(datum: string, lesgroepIds: Iterable<string>, basis: Basis, wijzigingen: Roosterwijziging[] = [], alsVervanger?: string): Les[] {
  const ids = new Set(lesgroepIds)
  const wd = ISO_WEEKDAG(datum)
  const vandaagW = wijzigingen.filter((w) => w.datum === datum)
  const zoekW = (lg: string, u: number) => vandaagW.find((w) => w.lesgroep_id === lg && w.lesuur === u && w.soort !== 'extra')
  const uit: Les[] = []
  for (const s of basis.rooster) {
    if (s.weekdag !== wd) continue
    const w = zoekW(s.lesgroep_id, s.lesuur)
    const mijn = ids.has(s.lesgroep_id) || (!!alsVervanger && w?.vervanger_id === alsVervanger)
    if (!mijn) continue
    const lk = basis.lesgroep.get(s.lesgroep_id)?.leerkracht_id ?? null
    uit.push({
      sleutel: s.id, lesgroep_id: s.lesgroep_id, lesuur: s.lesuur, slot: s, wijziging: w,
      lokaal: w?.lokaal || s.lokaal,
      leerkracht_id: w?.vervanger_id ?? lk,
      status: !w ? 'normaal' : w.soort === 'vervalt' ? 'vervalt' : 'gewijzigd',
    })
  }
  for (const w of vandaagW) {
    if (w.soort !== 'extra') continue
    if (!ids.has(w.lesgroep_id) && !(alsVervanger && w.vervanger_id === alsVervanger)) continue
    uit.push({
      sleutel: w.id, lesgroep_id: w.lesgroep_id, lesuur: w.lesuur, wijziging: w, lokaal: w.lokaal,
      leerkracht_id: w.vervanger_id ?? basis.lesgroep.get(w.lesgroep_id)?.leerkracht_id ?? null, status: 'extra',
    })
  }
  return uit.sort((a, b) => a.lesuur - b.lesuur)
}

export const STATUS_LABEL: Record<Les['status'], string> = { normaal: '', vervalt: 'Valt weg', gewijzigd: 'Gewijzigd', extra: 'Extra les' }
