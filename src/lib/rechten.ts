import { useQuery } from '@tanstack/react-query'
import { check, supabase } from './supabase'

import type { Rechten } from './rechtenlijst'
export * from './rechtenlijst'

/** Wat mag ik in het beheer? Leeg = geen toegang tot de beheer-app. */
export function useRechten(aan = true) {
  return useQuery({
    queryKey: ['rechten'],
    enabled: aan,
    staleTime: 5 * 60_000,
    queryFn: async () => ((check(await supabase.rpc('mijn_rechten')) as Rechten | null) ?? {}),
  })
}

export const magIets = (r?: Rechten) => !!r && Object.keys(r).length > 0
