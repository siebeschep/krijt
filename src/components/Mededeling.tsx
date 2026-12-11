import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Info, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { cn } from '../lib/utils'

type M = { id: string; titel: string; tekst: string | null; soort: 'info' | 'let_op' | 'storing' }
const SLEUTEL = 'krijt-mededeling-weg'

/** Mededelingen van de beheerder van Krijt (bv. onderhoud), bovenaan elke pagina tot je ze wegklikt. */
export function MededelingBalk({ className }: { className?: string }) {
  const q = useQuery({
    queryKey: ['mededelingen'], staleTime: 5 * 60_000, refetchInterval: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('mededelingen').select('id,titel,tekst,soort').order('van', { ascending: false })
      return error ? [] : (data as M[])
    },
  })
  const [weg, setWeg] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(SLEUTEL) ?? '[]') } catch { return [] } })
  const lijst = (q.data ?? []).filter((m) => !weg.includes(m.id))
  if (!lijst.length) return null
  const verberg = (id: string) => {
    const nieuw = [...weg, id].slice(-50)
    setWeg(nieuw)
    try { localStorage.setItem(SLEUTEL, JSON.stringify(nieuw)) } catch { /* */ }
  }
  return (
    <div className={cn('space-y-2', className)}>
      {lijst.map((m) => (
        <div key={m.id} role="status" className={cn('flex items-start gap-3 rounded-2xl border px-4 py-3',
          m.soort === 'storing' ? 'border-rood/30 bg-rood-soft text-rood' : m.soort === 'let_op' ? 'border-oranje/30 bg-oranje/10 text-oranje' : 'border-bord/25 bg-bord-soft text-bord')}>
          {m.soort === 'info' ? <Info className="mt-0.5 size-5 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />}
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{m.titel}</p>
            {m.tekst && <p className="mt-0.5 text-sm whitespace-pre-line text-ink/80">{m.tekst}</p>}
          </div>
          <button type="button" onClick={() => verberg(m.id)} aria-label="Mededeling verbergen" className="-my-1 -mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-xl hover:bg-black/5"><X className="size-4" /></button>
        </div>
      ))}
    </div>
  )
}
