import { useId, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { bewaarOnderwerp, onderwerpSleutel, useLesonderwerpen, useMij, useWijzigingen, type Basis } from '../lib/data'
import { lessenOpDag, type Les } from '../lib/rooster'
import type { Roosterwijziging } from '../lib/types'
import { DAGEN_KORT, fmt, ISO_WEEKDAG, plusDagen } from '../lib/utils'
import { Invoer, Knop, Venster, useMeld } from './ui'

/** De eerstvolgende les van hetzelfde vak (zelfde dag later, of de dagen erna), zonder lessen die wegvallen. */
function volgendeLes(lg: string, datum: string, uur: number, basis: Basis, wijz: Roosterwijziging[]) {
  for (let i = 0; i <= 28; i++) {
    const d = plusDagen(datum, i)
    if (ISO_WEEKDAG(d) > 5) continue
    const l = lessenOpDag(d, [lg], basis, wijz).find((x) => x.lesgroep_id === lg && x.status !== 'vervalt' && (i > 0 || x.lesuur > uur))
    if (l) return { lesgroep_id: lg, datum: d, lesuur: l.lesuur }
  }
  return null
}

/** Veld om het lesonderwerp in te vullen, met de keuze om het ook voor de volgende les te gebruiken. */
export function LesonderwerpInvoer({ les, datum, naBewaren }: { les: Les; datum: string; naBewaren?: () => void }) {
  const { basis } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const id = useId()
  const tot = plusDagen(datum, 28)
  const onderwerpen = useLesonderwerpen(datum, tot)
  const wijz = useWijzigingen(datum, tot)
  const huidig = onderwerpen.data?.get(onderwerpSleutel(les.lesgroep_id, datum, les.lesuur)) ?? ''
  const [tekst, setTekst] = useState<string | null>(null)
  const [ookVolgende, setOokVolgende] = useState(false)
  const [bezig, setBezig] = useState(false)
  const waarde = tekst ?? huidig
  const volgende = useMemo(() => (wijz.data ? volgendeLes(les.lesgroep_id, datum, les.lesuur, basis, wijz.data) : null), [wijz.data, les, datum, basis])
  const volgendeHeeft = volgende ? onderwerpen.data?.get(onderwerpSleutel(volgende.lesgroep_id, volgende.datum, volgende.lesuur)) : undefined
  const veranderd = waarde.trim() !== huidig || (ookVolgende && !!waarde.trim())

  const bewaar = async () => {
    if (!veranderd) return naBewaren?.()
    setBezig(true)
    try {
      const doel = [{ lesgroep_id: les.lesgroep_id, datum, lesuur: les.lesuur }, ...(ookVolgende && volgende ? [volgende] : [])]
      await bewaarOnderwerp(doel, waarde)
      await qc.invalidateQueries({ queryKey: ['lesonderwerpen'] })
      meld(!waarde.trim() ? 'Lesonderwerp gewist' : doel.length > 1 ? 'Lesonderwerp bewaard voor deze en de volgende les' : 'Lesonderwerp bewaard')
      setTekst(null); setOokVolgende(false)
      naBewaren?.()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); bewaar() }}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">Lesonderwerp</label>
      <div className="flex gap-2">
        <Invoer id={id} value={waarde} maxLength={200} onChange={(e) => setTekst(e.target.value)} placeholder="Bv. Deel 3 – Thema 2" className="min-w-0 flex-1" />
        <Knop type="submit" bezig={bezig} disabled={!veranderd} className="shrink-0">Opslaan</Knop>
      </div>
      {volgende && (
        <label className="mt-1.5 flex min-h-11 items-center gap-2.5 text-sm">
          <input type="checkbox" checked={ookVolgende} onChange={(e) => setOokVolgende(e.target.checked)} className="size-5 shrink-0 accent-[var(--bord)]" />
          <span>Ook voor de volgende les: {volgende.datum === datum ? 'vandaag' : `${DAGEN_KORT[ISO_WEEKDAG(volgende.datum) % 7]} ${fmt(volgende.datum, 'd MMM')}`}, {volgende.lesuur}e uur
            {volgendeHeeft && <span className="block text-xs text-muted">Daar staat nu: “{volgendeHeeft}”</span>}
          </span>
        </label>
      )}
    </form>
  )
}

/** Snel venster om het onderwerp van een les zonder onderwerp in te vullen. */
export function OnderwerpVenster({ les, datum, sluit, meer }: { les: Les; datum: string; sluit: () => void; meer: () => void }) {
  const { basis } = useMij()
  const lg = basis.lesgroep.get(les.lesgroep_id)
  const vak = basis.vak.get(lg?.vak_id ?? '')
  return (
    <Venster open sluit={sluit} titel={`${vak?.naam ?? 'Les'} · ${basis.klas.get(lg?.klas_id ?? '')?.naam ?? ''}`}
      voet={<Knop variant="rand" className="mr-auto" onClick={meer}>Alle info over deze les<ChevronRight className="size-4" /></Knop>}>
      <p className="mb-3 text-sm text-muted first-letter:uppercase">{fmt(datum, 'EEEE d MMMM')}, {les.lesuur}e lesuur</p>
      <LesonderwerpInvoer les={les} datum={datum} naBewaren={sluit} />
    </Venster>
  )
}
