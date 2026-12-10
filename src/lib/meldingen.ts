import { useQuery } from '@tanstack/react-query'
import { check, supabase } from './supabase'
import { onderwerpSleutel, useEvaluaties, useItems, useLesonderwerpen, useMij, useOngelezen, useStatus, useWijzigingen } from './data'
import { lessenOpDag, telWijzigingen } from './rooster'
import { ISO_WEEKDAG, plusDagen, vandaag } from './utils'

/** Per pagina: hoeveel er nog openstaat (het getal in het menu) en een korte uitleg voor schermlezers. */
export function useMeldingen(): Record<string, { n: number; uitleg: string }> {
  const { ik, rol, doel, basis, lesgroepIds, beheert } = useMij()
  const nu = vandaag()
  const morgen = plusDagen(nu, 1)
  const maandag = plusDagen(nu, 1 - ISO_WEEKDAG(nu))
  const alsLk = rol === 'leerkracht' ? basis.mijnLk(ik.id)?.id ?? '-' : undefined

  const wijz = useWijzigingen(nu, morgen)
  const items = useItems(nu, plusDagen(nu, 7), rol === 'leerling' || rol === 'ouder' ? lesgroepIds : [])
  const status = useStatus(doel?.id)
  const evals = useEvaluaties(beheert ? lesgroepIds : [])
  const onderwerpen = useLesonderwerpen(maandag, nu)
  const wijzWeek = useWijzigingen(maandag, nu)
  const ongelezen = useOngelezen()
  const teWettigen = useQuery({
    queryKey: ['afwezigheden', 'te-wettigen'], enabled: rol === 'admin', refetchInterval: 120_000,
    queryFn: async () => check(await supabase.from('afwezigheden').select('*').eq('status', 'gemeld').order('datum', { ascending: false }).limit(500)) as unknown[],
  })

  const uit: Record<string, { n: number; uitleg: string }> = {}
  const zet = (pad: string, n: number, uitleg: string) => { if (n > 0) uit[pad] = { n, uitleg } }

  if (rol !== 'admin') {
    const lessen = [nu, morgen].flatMap((d) => lessenOpDag(d, lesgroepIds, basis, wijz.data ?? [], alsLk))
    zet('/', telWijzigingen(lessen), 'roosterwijzigingen vandaag en morgen')
  }
  if (rol === 'leerling' || rol === 'ouder') {
    const klaar = status.data
    zet('/taken', (items.data ?? []).filter((i) => i.type !== 'info' && !klaar?.has(i.id)).length, 'taken en toetsen deze week nog niet afgevinkt')
  }
  if (rol === 'leerkracht' && onderwerpen.data && wijzWeek.data) {
    let n = 0
    for (let d = maandag; d <= nu; d = plusDagen(d, 1)) {
      if (ISO_WEEKDAG(d) > 5) continue
      n += lessenOpDag(d, lesgroepIds, basis, wijzWeek.data, alsLk)
        .filter((l) => l.status !== 'vervalt' && !onderwerpen.data.has(onderwerpSleutel(l.lesgroep_id, d, l.lesuur))).length
    }
    zet('/agenda', n, 'lessen zonder lesonderwerp deze week')
  }
  if (beheert) zet('/resultaten', (evals.data ?? []).filter((e) => !e.gepubliceerd).length, 'evaluaties nog niet gepubliceerd')
  zet('/berichten', ongelezen, 'ongelezen berichten')
  if (rol === 'admin') zet('/afwezigheden', teWettigen.data?.length ?? 0, 'afwezigheden nog te wettigen')
  return uit
}
