import { useQuery } from '@tanstack/react-query'
import { check, supabase } from './supabase'
import { onderwerpSleutel, useEvaluaties, useItems, useLesonderwerpen, useMij, useOngelezen, useStatus, useWijzigingen } from './data'
import { lessenOpDag, telWijzigingen } from './rooster'
import { ISO_WEEKDAG, plusDagen, vandaag } from './utils'
import { useUitnodigingen } from './afspraken'
import { useGezien, wijzSleutel } from './gezien'

/** Per pagina: hoeveel er nog openstaat (het getal in het menu) en een korte uitleg voor schermlezers. */
export function useMeldingen(): Record<string, { n: number; uitleg: string }> {
  const { ik, rol, doel, basis, lesgroepIds, beheert } = useMij()
  const nu = vandaag()
  const morgen = plusDagen(nu, 1)
  const maandag = plusDagen(nu, 1 - ISO_WEEKDAG(nu))
  const vrijdag = plusDagen(maandag, 4)
  const gezien = useGezien(ik.id)
  const alsLk = rol === 'leerkracht' ? basis.mijnLk(ik.id)?.id ?? '-' : undefined

  const wijz = useWijzigingen(nu, morgen)
  const items = useItems(nu, plusDagen(nu, 7), rol === 'leerling' || rol === 'ouder' ? lesgroepIds : [])
  const status = useStatus(doel?.id)
  const evals = useEvaluaties(beheert ? lesgroepIds : [])
  const onderwerpen = useLesonderwerpen(maandag, vrijdag)
  const wijzWeek = useWijzigingen(maandag, vrijdag)
  const ongelezen = useOngelezen()
  const uitnodigingen = useUitnodigingen(ik.id).filter(({ g }) => g.antwoord === 'open').length
  const teWettigen = useQuery({
    queryKey: ['afwezigheden', 'te-wettigen'], enabled: rol === 'admin', refetchInterval: 120_000,
    queryFn: async () => check(await supabase.from('afwezigheden').select('*').eq('status', 'gemeld').order('datum', { ascending: false }).limit(500)) as unknown[],
  })

  const uit: Record<string, { n: number; uitleg: string }> = {}
  const zet = (pad: string, n: number, een: string, meer: string) => { if (n > 0) uit[pad] = { n, uitleg: n === 1 ? een : meer } }

  if (rol !== 'admin') {
    // Enkel wijzigingen die je nog niet bekeek (in de agenda of via Vandaag)
    const lessen = [nu, morgen].flatMap((d) => lessenOpDag(d, lesgroepIds, basis, wijz.data ?? [], alsLk)).filter((l) => !l.wijziging || !gezien.has(wijzSleutel(l.wijziging)))
    const w = telWijzigingen(lessen)
    zet('/', w + uitnodigingen, w ? (uitnodigingen ? 'nieuwe roosterwijzigingen en uitnodigingen' : 'nieuwe roosterwijziging vandaag of morgen') : 'nieuwe uitnodiging',
      w ? (uitnodigingen ? 'nieuwe roosterwijzigingen en uitnodigingen' : 'nieuwe roosterwijzigingen vandaag en morgen') : 'nieuwe uitnodigingen')
  } else zet('/', uitnodigingen, 'nieuwe uitnodiging', 'nieuwe uitnodigingen')
  if (rol === 'leerling' || rol === 'ouder') {
    const klaar = status.data
    zet('/taken', (items.data ?? []).filter((i) => i.type !== 'info' && !klaar?.has(i.id)).length, 'taak of toets deze week nog niet afgevinkt', 'taken en toetsen deze week nog niet afgevinkt')
  }
  if (rol === 'leerkracht' && onderwerpen.data && wijzWeek.data) {
    let n = 0
    // Alle lessen van deze week (ook extra lessen) zonder lesonderwerp — zoals de gestippelde tegels
    for (let d = maandag; d <= vrijdag; d = plusDagen(d, 1)) {
      n += lessenOpDag(d, lesgroepIds, basis, wijzWeek.data, alsLk)
        .filter((l) => l.status !== 'vervalt' && !onderwerpen.data.has(onderwerpSleutel(l.lesgroep_id, d, l.lesuur))).length
    }
    zet('/agenda', n, 'les zonder lesonderwerp deze week', 'lessen zonder lesonderwerp deze week')
  }
  if (beheert) zet('/resultaten', (evals.data ?? []).filter((e) => !e.gepubliceerd).length, 'evaluatie nog niet gepubliceerd', 'evaluaties nog niet gepubliceerd')
  zet('/berichten', ongelezen, 'ongelezen bericht', 'ongelezen berichten')
  if (rol === 'admin') zet('/afwezigheden', teWettigen.data?.length ?? 0, 'afwezigheid nog te wettigen', 'afwezigheden nog te wettigen')
  return uit
}
