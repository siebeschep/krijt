import { Coffee } from 'lucide-react'
import { lkNaam, useMij } from '../lib/data'
import type { Les } from '../lib/rooster'
import { STATUS_LABEL } from '../lib/rooster'
import { cn, jaarLabel, perJaar } from '../lib/utils'

export function LesStatus({ les, klein }: { les: Les; klein?: boolean }) {
  if (les.status === 'normaal') return null
  // Een verplaatste les (weg op het ene uur, erbij op het andere) is één wijziging: "Verplaatst"
  const verplaatst = !!les.wijziging?.koppel
  const kleur = verplaatst ? 'bg-[color-mix(in_srgb,#7c3aed_14%,transparent)] text-[#6d28d9] dark:text-[#c4b5fd]' : les.status === 'vervalt' ? 'bg-rood-soft text-rood' : les.status === 'extra' ? 'bg-bord-soft text-bord' : 'bg-[color-mix(in_srgb,var(--krijt)_35%,transparent)] text-oranje'
  return <span className={cn('inline-flex shrink-0 items-center rounded-md px-1.5 font-semibold whitespace-nowrap', klein ? 'h-5 text-[10px]' : 'h-6 text-xs', kleur)}>{verplaatst ? 'Verplaatst' : STATUS_LABEL[les.status]}</span>
}

/** Uitleg onder een gewijzigde les: lokaal, vervanger, opmerking. */
export function wijzigingTekst(les: Les, profielNaam: (id: string) => string) {
  const w = les.wijziging
  if (!w) return ''
  const delen: string[] = []
  if (w.lokaal && les.slot && w.lokaal !== les.slot.lokaal) delen.push(`lokaal ${w.lokaal}`)
  if (w.vervanger_id) delen.push(`vervanging: ${profielNaam(w.vervanger_id)}`)
  if (w.opmerking) delen.push(w.koppel ? w.opmerking.replace(/^Verplaatst /, '') : w.opmerking)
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
export function PauzeBalk({ naam, begin, einde, className, nu }: { naam: string; begin: string; einde: string; className?: string; nu?: string }) {
  return (
    <div className={cn('flex items-center gap-2 bg-surface-2/70 px-3 py-1.5 text-xs text-muted', nu && 'bg-rood-soft/60', className)}>
      <Coffee className="size-3.5 shrink-0" aria-hidden />
      <span className="font-semibold text-ink/80">{naam}</span>
      <span className="num">{begin}–{einde}</span>
      {nu && <span className="ml-auto inline-flex items-center gap-1.5 font-semibold text-rood"><span className="size-2 animate-pulse rounded-full bg-rood" aria-hidden />Nu · <span className="num">{nu}</span></span>}
    </div>
  )
}

/** Keuzelijst-opties voor vakken, gegroepeerd per klas (zodat klassen niet door elkaar staan). */
export function LesgroepOpties({ lesgroepen }: { lesgroepen: { id: string; vak_id: string; klas_id: string }[] }) {
  const { basis } = useMij()
  const perKlas = new Map<string, typeof lesgroepen>()
  for (const l of lesgroepen) perKlas.set(l.klas_id, [...(perKlas.get(l.klas_id) ?? []), l])
  const klassen = [...perKlas.keys()].sort((a, b) => (basis.klas.get(a)?.naam ?? '').localeCompare(basis.klas.get(b)?.naam ?? '', 'nl', { numeric: true }))
  const naam = (l: { vak_id: string }) => basis.vak.get(l.vak_id)?.naam ?? ''
  if (klassen.length === 1) return <>{perKlas.get(klassen[0])!.sort((a, b) => naam(a).localeCompare(naam(b))).map((l) => <option key={l.id} value={l.id}>{naam(l)}</option>)}</>
  return (
    <>
      {klassen.map((k) => (
        <optgroup key={k} label={basis.klas.get(k)?.naam ?? ''}>
          {perKlas.get(k)!.sort((a, b) => naam(a).localeCompare(naam(b))).map((l) => <option key={l.id} value={l.id}>{naam(l)} · {basis.klas.get(k)?.naam}</option>)}
        </optgroup>
      ))}
    </>
  )
}

/** Keuzelijst-opties voor klassen, gegroepeerd per jaar (1ste jaar, 2de jaar…). */
export function KlasOpties({ klassen }: { klassen: { id: string; naam: string }[] }) {
  const groepen = perJaar(klassen, (k) => k.naam)
  if (groepen.length < 2) return <>{groepen.flatMap(([, l]) => l).map((k) => <option key={k.id} value={k.id}>{k.naam}</option>)}</>
  return <>{groepen.map(([j, l]) => <optgroup key={j} label={jaarLabel(j)}>{l.map((k) => <option key={k.id} value={k.id}>{k.naam}</option>)}</optgroup>)}</>
}
