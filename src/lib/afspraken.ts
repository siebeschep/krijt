import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { addMonths } from 'date-fns'
import { check, supabase } from './supabase'
import type { Afspraak, Antwoord, Genodigde, Herhaal } from './types'
import { iso, datum, plusDagen, vandaag } from './utils'

export const HERHAAL: { w: Herhaal; label: string }[] = [
  { w: 'nooit', label: 'Niet herhalen' },
  { w: 'dag', label: 'Elke dag' },
  { w: 'week', label: 'Elke week' },
  { w: '2weken', label: 'Om de 2 weken' },
  { w: 'maand', label: 'Elke maand' },
]

/** Alle afspraken die je mag zien (eigen, van je kind, of waarvoor jij of je kind uitgenodigd bent) met de genodigden. */
export function useAfsprakenData() {
  return useQuery({
    queryKey: ['afspraken'],
    staleTime: 60_000,
    queryFn: async () => {
      const afspraken = check(await supabase.from('afspraken').select('*').order('datum')) as Afspraak[]
      const genodigden = afspraken.length
        ? (check(await supabase.from('afspraak_genodigden').select('*').in('afspraak_id', afspraken.map((a) => a.id))) as Genodigde[])
        : []
      return { afspraken, genodigden }
    },
  })
}

/** Data waarop de afspraak plaatsvindt tussen van en tot (herhalingen meegerekend). */
export function voorkomens(a: Pick<Afspraak, 'datum' | 'herhaal' | 'herhaal_tot'>, van: string, tot: string): string[] {
  const uit: string[] = []
  for (let k = 0; k < 800; k++) {
    const d = a.herhaal === 'nooit' ? a.datum
      : a.herhaal === 'maand' ? iso(addMonths(datum(a.datum), k))
      : plusDagen(a.datum, k * (a.herhaal === 'dag' ? 1 : a.herhaal === 'week' ? 7 : 14))
    if (d > tot || (a.herhaal_tot && d > a.herhaal_tot)) break
    if (d >= van) uit.push(d)
    if (a.herhaal === 'nooit') break
  }
  return uit
}
/** Laatste dag waarop de afspraak nog plaatsvindt (undefined = blijft herhalen) */
export const laatsteDag = (a: Afspraak) => (a.herhaal === 'nooit' ? a.datum : a.herhaal_tot ?? undefined)

export const tijdTekst = (a: Pick<Afspraak, 'begin_tijd' | 'eind_tijd'>) => (a.begin_tijd && a.eind_tijd ? `${a.begin_tijd.slice(0, 5)}–${a.eind_tijd.slice(0, 5)}` : 'Hele dag')

export interface AfspraakOp { a: Afspraak; datum: string; eigen: boolean; antwoord?: Antwoord }

/**
 * Afspraken voor deze personen (jij en, voor een ouder, je kind): eigen afspraken en uitnodigingen waarop ja gezegd werd.
 * Geeft een functie die per dag de afspraken teruggeeft, gesorteerd op uur.
 */
export function useAfsprakenOp(personen: string[]) {
  const q = useAfsprakenData()
  return useMemo(() => {
    const ids = new Set(personen)
    const data = q.data
    const relevant = (data?.afspraken ?? []).flatMap((a): Omit<AfspraakOp, 'datum'>[] => {
      if (ids.has(a.eigenaar_id)) return [{ a, eigen: true }]
      const g = data!.genodigden.find((x) => x.afspraak_id === a.id && ids.has(x.profiel_id) && x.antwoord === 'ja')
      return g ? [{ a, eigen: false, antwoord: g.antwoord }] : []
    })
    return (d: string): AfspraakOp[] => relevant
      .filter(({ a }) => a.datum <= d && voorkomens(a, d, d).length > 0)
      .map((r) => ({ ...r, datum: d }))
      .sort((x, y) => (x.a.begin_tijd ?? '').localeCompare(y.a.begin_tijd ?? '') || x.a.titel.localeCompare(y.a.titel))
  }, [q.data, personen.join()]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Uitnodigingen waarop deze persoon nog niet antwoordde (enkel afspraken die nog moeten komen). */
export function useUitnodigingen(profielId?: string) {
  const q = useAfsprakenData()
  return useMemo(() => {
    if (!profielId || !q.data) return []
    const nu = vandaag()
    return q.data.genodigden
      .filter((g) => g.profiel_id === profielId)
      .map((g) => ({ g, a: q.data!.afspraken.find((a) => a.id === g.afspraak_id)! }))
      .filter(({ a }) => a && (laatsteDag(a) ?? '9999') >= nu && a.eigenaar_id !== profielId)
      .sort((x, y) => x.a.datum.localeCompare(y.a.datum))
  }, [q.data, profielId])
}

export function useAntwoord() {
  const qc = useQueryClient()
  return async (afspraakId: string, profielId: string, antwoord: Antwoord) => {
    qc.setQueryData<{ afspraken: Afspraak[]; genodigden: Genodigde[] }>(['afspraken'], (o) => o && ({
      ...o, genodigden: o.genodigden.map((g) => (g.afspraak_id === afspraakId && g.profiel_id === profielId ? { ...g, antwoord } : g)),
    }))
    const res = await supabase.from('afspraak_genodigden').update({ antwoord }).eq('afspraak_id', afspraakId).eq('profiel_id', profielId)
    if (res.error) { await qc.invalidateQueries({ queryKey: ['afspraken'] }); throw new Error(res.error.message) }
  }
}
