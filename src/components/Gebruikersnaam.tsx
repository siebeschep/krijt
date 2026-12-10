import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Invoer, Knop, Veld, useMeld } from './ui'

const PATROON = /^[a-z0-9][a-z0-9._-]{2,29}$/
export const schoonGebruikersnaam = (s: string) => s.toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '')

/** Eigen gebruikersnaam kiezen of wijzigen (enkel om aan te melden; niemand anders ziet hem). */
export function GebruikersnaamInvoer({ uid, naBewaren, knopTekst = 'Opslaan' }: { uid: string; naBewaren?: () => void; knopTekst?: string }) {
  const qc = useQueryClient()
  const meld = useMeld()
  const huidig = useQuery({
    queryKey: ['gebruikersnaam', uid],
    queryFn: async () => ((await supabase.from('gebruikersnamen').select('naam').eq('profiel_id', uid).maybeSingle()).data?.naam as string | undefined) ?? '',
  })
  const [naam, setNaam] = useState<string | null>(null)
  const [vrij, setVrij] = useState<boolean | null>(null)
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const waarde = naam ?? huidig.data ?? ''
  const geldig = PATROON.test(waarde)
  const veranderd = waarde !== (huidig.data ?? '')

  useEffect(() => {
    setVrij(null)
    if (!veranderd || !geldig) return
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('gebruikersnaam_vrij', { p_naam: waarde })
      setVrij(data === true)
    }, 350)
    return () => clearTimeout(t)
  }, [waarde, veranderd, geldig])

  const bewaar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!veranderd) return naBewaren?.()
    if (waarde && !geldig) return setFout('3 tot 30 tekens: kleine letters, cijfers, punt, - of _. Begin met een letter of cijfer.')
    setFout(''); setBezig(true)
    const { error } = await supabase.rpc('zet_gebruikersnaam', { p_naam: waarde })
    setBezig(false)
    if (error) return setFout(error.message)
    await qc.invalidateQueries({ queryKey: ['gebruikersnaam', uid] })
    setNaam(null)
    meld(waarde ? `Je gebruikersnaam is nu “${waarde}”` : 'Gebruikersnaam weggehaald')
    naBewaren?.()
  }

  const hint = fout ? undefined
    : !waarde ? 'Kies zelf een naam om mee aan te melden, bv. voornaam.achternaam.'
      : !geldig ? '3 tot 30 tekens: kleine letters, cijfers, punt, - of _.'
        : veranderd && vrij === false ? 'Deze gebruikersnaam is al bezet.'
          : veranderd && vrij ? 'Deze gebruikersnaam is nog vrij.' : 'Hiermee meld je aan in plaats van met je e-mailadres.'
  return (
    <form onSubmit={bewaar} className="space-y-3">
      <Veld label="Gebruikersnaam" hint={hint} fout={fout || (veranderd && vrij === false ? 'Deze gebruikersnaam is al bezet.' : undefined)}>
        <div className="relative">
          <Invoer aria-label="Gebruikersnaam" value={waarde} onChange={(e) => setNaam(schoonGebruikersnaam(e.target.value))} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" maxLength={30} placeholder="bv. an.desmet" className="pr-10" />
          {veranderd && geldig && vrij && <Check className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-bord" aria-hidden />}
        </div>
      </Veld>
      <Knop type="submit" bezig={bezig} disabled={veranderd && (vrij === false || (!!waarde && !geldig))}>{knopTekst}</Knop>
    </form>
  )
}
