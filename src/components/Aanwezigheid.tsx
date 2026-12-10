import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import { cn, naam } from '../lib/utils'
import { REDEN, useAfwezigheden } from '../lib/resultaten'
import { useMeld } from './ui'

type Stand = 'aanwezig' | 'afwezig' | 'te_laat'

/** Aanwezigheden opnemen tijdens één lesuur (voor de leerkracht van die les). */
export function Aanwezigheid({ klasId, datum, lesuur }: { klasId: string; datum: string; lesuur: number }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const leerlingen = basis.profielen.filter((p) => p.rol === 'leerling' && p.klas_id === klasId).sort((a, b) => naam(a).localeCompare(naam(b)))
  const afw = useAfwezigheden(datum, datum, leerlingen.map((l) => l.id))
  const [open, setOpen] = useState(false)
  const [bezig, setBezig] = useState<string | null>(null)

  const vanLes = (id: string) => (afw.data ?? []).find((a) => a.leerling_id === id && a.lesuur === lesuur)
  const heleDag = (id: string) => (afw.data ?? []).find((a) => a.leerling_id === id && a.lesuur == null && a.soort === 'afwezig')
  const stand = (id: string): Stand => (vanLes(id)?.soort as Stand | undefined) ?? 'aanwezig'

  const zet = async (id: string, nieuw: Stand) => {
    const oud = vanLes(id)
    if ((oud?.soort ?? 'aanwezig') === nieuw) return
    setBezig(id)
    try {
      if (oud) check(await supabase.from('afwezigheden').delete().eq('id', oud.id))
      if (nieuw !== 'aanwezig') check(await supabase.from('afwezigheden').insert({ leerling_id: id, datum, lesuur, soort: nieuw, status: 'gemeld', bron: 'leerkracht' }))
      await qc.invalidateQueries({ queryKey: ['afwezigheden'] })
    } catch (e) {
      meld(/row-level|policy/i.test((e as Error).message) ? 'Dit werd al door de directie verwerkt en kan je niet meer wijzigen.' : (e as Error).message, true)
    } finally { setBezig(null) }
  }

  const afwezig = leerlingen.filter((l) => stand(l.id) === 'afwezig' || heleDag(l.id)).length
  const laat = leerlingen.filter((l) => stand(l.id) === 'te_laat').length
  const samenvatting = afw.isLoading ? 'Laden…' : !afwezig && !laat ? 'Iedereen aanwezig' : [afwezig && `${afwezig} afwezig`, laat && `${laat} te laat`].filter(Boolean).join(' · ')

  return (
    <section className="border-t border-line pt-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-10 w-full items-center justify-between gap-2 text-left">
        <span className="text-sm font-semibold">Aanwezigheid</span>
        <span className="flex items-center gap-2 text-sm text-muted">{samenvatting}<ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden /></span>
      </button>
      {open && (
        <ul className="mt-1 divide-y divide-line rounded-xl border border-line">
          {leerlingen.map((l) => {
            const dag = heleDag(l.id)
            const s = stand(l.id)
            return (
              <li key={l.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5', bezig === l.id && 'opacity-60')}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{naam(l)}</span>
                  {dag && <span className="block text-xs text-muted">Hele dag afwezig gemeld{dag.reden ? ` · ${REDEN[dag.reden].toLowerCase()}` : ''}</span>}
                </span>
                <span className="inline-flex rounded-lg bg-surface-2 p-0.5" role="group" aria-label={`Aanwezigheid ${naam(l)}`}>
                  {([['aanwezig', 'Aanwezig'], ['afwezig', 'Afwezig'], ['te_laat', 'Te laat']] as [Stand, string][]).map(([w, t]) => (
                    <button key={w} type="button" aria-pressed={s === w} disabled={bezig === l.id} onClick={() => zet(l.id, w)}
                      className={cn('min-h-8 rounded-md px-2.5 text-xs font-semibold', s === w ? (w === 'aanwezig' ? 'bg-surface text-ink shadow-sm' : w === 'afwezig' ? 'bg-rood text-white' : 'bg-oranje text-white') : 'text-muted hover:text-ink')}>
                      {t}
                    </button>
                  ))}
                </span>
              </li>
            )
          })}
          {!leerlingen.length && <li className="px-3 py-3 text-sm text-muted">Geen leerlingen in deze klas.</li>}
        </ul>
      )}
    </section>
  )
}

