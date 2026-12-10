import { useQuery } from '@tanstack/react-query'
import type { Basis } from './data'
import { check, supabase } from './supabase'
import type { AgendaItem, Examen, Examenperiode, Toezicht } from './types'
import { plusDagen, vandaag } from './utils'

/** De examenperiode die nu loopt of binnen enkele weken begint. Leerkrachten zien ze ook vóór ze bekendgemaakt is. */
export function huidigeExamenperiode(basis: Basis, dagen = 14, ookNietBekend = false): Examenperiode | undefined {
  const nu = vandaag()
  return basis.examenperiodes.find((p) => (p.gepubliceerd || ookNietBekend) && plusDagen(p.van, -dagen) <= nu && nu <= p.tot)
}

export function useExamens(periodeIds: string[]) {
  return useQuery({
    queryKey: ['examens', ...periodeIds],
    enabled: periodeIds.length > 0,
    queryFn: async () => check(await supabase.from('examens').select('*').in('periode_id', periodeIds).order('datum').order('begin_tijd')) as Examen[],
  })
}
export function useToezichten(periodeIds: string[]) {
  return useQuery({
    queryKey: ['toezichten', ...periodeIds],
    enabled: periodeIds.length > 0,
    queryFn: async () => check(await supabase.from('toezichten').select('*').in('periode_id', periodeIds).order('datum').order('begin_tijd')) as Toezicht[],
  })
}

export const uurTekst = (x: { begin_tijd: string; eind_tijd: string }) => `${x.begin_tijd.slice(0, 5)}–${x.eind_tijd.slice(0, 5)}`
const min = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export const overlapt = (a: { datum: string; begin_tijd: string; eind_tijd: string }, b: { datum: string; begin_tijd: string; eind_tijd: string }) =>
  a.datum === b.datum && min(a.begin_tijd) < min(b.eind_tijd) && min(b.begin_tijd) < min(a.eind_tijd)

/** Examens als "toetsen" voor de studieplanner (id begint met ex-). */
export function examensAlsItems(examens: Examen[], periodes: Examenperiode[], basis: Basis): AgendaItem[] {
  return examens.map((e) => ({
    id: `ex-${e.id}`, lesgroep_id: e.lesgroep_id, type: 'toets', titel: `Examen ${basis.vakVan(e.lesgroep_id)?.naam ?? ''}`.trim(),
    beschrijving: e.opmerking, datum: e.datum, lesuur: null,
    studietijd: e.studietijd ?? periodes.find((p) => p.id === e.periode_id)?.studietijd ?? 240, auteur_id: null, created_at: e.datum,
  }))
}

/** Examens (en voor leerkrachten: eigen toezichten) per dag voor de aangemelde gebruiker. */
export function useExamenDagen(basis: Basis, opts: { rol: string; lesgroepIds: string[]; mijnLk?: string; klasId?: string }) {
  const ids = basis.examenperiodes.filter((p) => p.tot >= plusDagen(vandaag(), -7)).map((p) => p.id)
  const ex = useExamens(ids)
  const tz = useToezichten(opts.rol === 'leerkracht' ? ids : [])
  return (datum: string) => ({
    examens: (ex.data ?? []).filter((e) => e.datum === datum && (opts.klasId ? basis.lesgroep.get(e.lesgroep_id)?.klas_id === opts.klasId : opts.lesgroepIds.includes(e.lesgroep_id))),
    toezichten: (tz.data ?? []).filter((t) => t.datum === datum && !!opts.mijnLk && t.leerkracht_id === opts.mijnLk),
  })
}
