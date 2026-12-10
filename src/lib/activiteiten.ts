import type { Basis } from './data'
import type { Activiteit, Profiel, Roosterwijziging } from './types'
import { fmt, jaarLabel, jaarVan, LESUREN, opsomming } from './utils'

const min = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export const opDag = (a: Activiteit, datum: string) => a.van <= datum && datum <= a.tot
/** Valt een lesuur (deels) binnen de uren van de activiteit? Zonder uren: de hele dag. */
export function overlaptLesuur(a: Activiteit, lesuur: number) {
  if (!a.begin_tijd || !a.eind_tijd) return true
  const u = LESUREN[lesuur]
  if (!u) return false
  return min(a.begin_tijd) < min(u[1]) && min(a.eind_tijd) > min(u[0])
}
export function klasDoetMee(a: Activiteit, klasId: string | null | undefined, basis: Basis) {
  if (!klasId) return false
  return a.klassen.includes(klasId) || a.jaren.includes(jaarVan(basis.klas.get(klasId)?.naam ?? ''))
}
export const leerlingDoetMee = (a: Activiteit, p: Profiel | null | undefined, basis: Basis) => !!p && (a.leerlingen.includes(p.id) || klasDoetMee(a, p.klas_id, basis))

/**
 * Valt een les weg door een activiteit? Ja als de klas meedoet, of als alle leerkrachten van de les begeleiden.
 * Geeft een "virtuele" roosterwijziging terug die het rooster gewoon kan tonen.
 */
export function activiteitVoorLes(basis: Basis, datum: string, lesuur: number, lesgroepId: string, leerkrachtIds: string[]): Roosterwijziging | undefined {
  if (!basis.activiteiten?.length) return undefined
  const klasId = basis.lesgroep.get(lesgroepId)?.klas_id
  for (const a of basis.activiteiten) {
    if (!opDag(a, datum) || !overlaptLesuur(a, lesuur)) continue
    const klas = klasDoetMee(a, klasId, basis)
    const begeleid = leerkrachtIds.length > 0 && leerkrachtIds.every((id) => a.leerkrachten.includes(id))
    if (!klas && !begeleid) continue
    return {
      id: `act-${a.id}-${lesgroepId}-${lesuur}`, datum, lesgroep_id: lesgroepId, lesuur, soort: 'vervalt', lokaal: null, vervanger_id: null,
      opmerking: klas ? `${a.naam}${a.plaats ? ` (${a.plaats})` : ''}` : `Leerkracht begeleidt ${a.naam}`, activiteit_id: a.id,
    }
  }
  return undefined
}

export const tijdTekst = (a: Activiteit) => (a.begin_tijd && a.eind_tijd ? `${a.begin_tijd.slice(0, 5)}–${a.eind_tijd.slice(0, 5)}` : 'hele dag')
export const periodeTekst = (a: Activiteit) => (a.van === a.tot ? fmt(a.van, 'EEEE d MMMM') : `${fmt(a.van, 'd MMM')} – ${fmt(a.tot, 'd MMM yyyy')}`)
/** Korte omschrijving van wie meedoet. */
export function wieTekst(a: Activiteit, basis: Basis) {
  const delen = [
    ...a.jaren.map((j) => jaarLabel(j)),
    ...a.klassen.map((k) => basis.klas.get(k)?.naam ?? '').filter(Boolean),
    a.leerlingen.length ? `${a.leerlingen.length} ${a.leerlingen.length === 1 ? 'leerling' : 'leerlingen'}` : '',
  ].filter(Boolean)
  return opsomming(delen) || 'enkel begeleiders'
}
