import { Coffee } from 'lucide-react'
import { lkNaam, useMij } from '../lib/data'
import type { Les } from '../lib/rooster'
import { STATUS_LABEL } from '../lib/rooster'
import { cn } from '../lib/utils'

export function LesStatus({ les, klein }: { les: Les; klein?: boolean }) {
  if (les.status === 'normaal') return null
  const kleur = les.status === 'vervalt' ? 'bg-rood-soft text-rood' : les.status === 'extra' ? 'bg-bord-soft text-bord' : 'bg-[color-mix(in_srgb,var(--krijt)_35%,transparent)] text-oranje'
  return <span className={cn('inline-flex shrink-0 items-center rounded-md px-1.5 font-semibold whitespace-nowrap', klein ? 'h-5 text-[10px]' : 'h-6 text-xs', kleur)}>{STATUS_LABEL[les.status]}</span>
}

/** Uitleg onder een gewijzigde les: lokaal, vervanger, opmerking. */
export function wijzigingTekst(les: Les, profielNaam: (id: string) => string) {
  const w = les.wijziging
  if (!w) return ''
  const delen: string[] = []
  if (w.lokaal && les.slot && w.lokaal !== les.slot.lokaal) delen.push(`lokaal ${w.lokaal}`)
  if (w.vervanger_id) delen.push(`vervanging: ${profielNaam(w.vervanger_id)}`)
  if (w.opmerking) delen.push(w.opmerking)
  return delen.join(' · ')
}

/** Kies één of meer leerkrachten (met of zonder account). */
export function LeerkrachtKiezer({ gekozen, zet, label }: { gekozen: string[]; zet: (ids: string[]) => void; label: string }) {
  const { basis } = useMij()
  const over = basis.leerkrachten.filter((k) => !gekozen.includes(k.id))
  return (
    <div>
      <div className="flex flex-wrap gap-1.5" aria-live="polite">
        {gekozen.map((id) => {
          const k = basis.leerkracht.get(id)
          return (
            <span key={id} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-surface-2 pr-1 pl-2.5 text-sm">
              {lkNaam(k)}{k && !k.profiel_id && <span className="text-xs text-muted">· geen account</span>}
              <button type="button" onClick={() => zet(gekozen.filter((x) => x !== id))} className="flex size-8 items-center justify-center rounded-md text-muted hover:text-ink" aria-label={`${lkNaam(k)} weghalen`}>×</button>
            </span>
          )
        })}
        {!gekozen.length && <span className="py-1.5 text-sm text-muted">Nog geen leerkracht gekozen.</span>}
      </div>
      {over.length > 0 && (
        <select value="" onChange={(e) => e.target.value && zet([...gekozen, e.target.value])} aria-label={label}
          className="mt-2 h-11 w-full rounded-xl border border-veld bg-surface px-3 text-ink">
          <option value="">+ Leerkracht toevoegen…</option>
          {over.map((k) => <option key={k.id} value={k.id}>{lkNaam(k)}{k.profiel_id ? '' : ' (geen account)'}</option>)}
        </select>
      )}
    </div>
  )
}

/** Een pauze tussen twee lesuren: naam en tijd, over de volle breedte. */
export function PauzeBalk({ naam, begin, einde, className }: { naam: string; begin: string; einde: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2 bg-surface-2/70 px-3 py-1.5 text-xs text-muted', className)}>
      <Coffee className="size-3.5 shrink-0" aria-hidden />
      <span className="font-semibold text-ink/80">{naam}</span>
      <span className="num">{begin}–{einde}</span>
    </div>
  )
}
