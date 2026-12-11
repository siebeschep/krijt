import { createClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '../lib/config'
import { functieFout } from '../lib/aanmelden'

/** Het platform heeft een eigen aanmelding, los van Krijt en Krijt Beheer (ook in hetzelfde browservenster). */
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'krijt-platform-sessie' },
})

export async function gebruikers(body: Record<string, unknown>) {
  const { data, error } = await sb.functions.invoke('gebruikers', { body })
  if (error) throw new Error(await functieFout(error))
  return data
}

export interface School {
  id: string; naam: string; afkorting: string | null; kleur: string | null; logo: string | null; schooljaar: string | null
  actief: boolean; aangemaakt: string
  leerlingen: number; leerkrachten: number; ouders: number; directie: number; actief_7d: number; actief_30d: number; laatst: string | null
}
export interface Personeel {
  id: string; voornaam: string; achternaam: string; rol: 'admin' | 'leerkracht'; email: string | null; gebruikersnaam: string | null
  laatst: string | null; geblokkeerd: boolean; rollen: string[]
}
export interface Cijfers {
  accounts: number; actief_vandaag: number; actief_7d: number; actief_30d: number; nooit_aangemeld: number; push: number
  items_7d: number; berichten_7d: number; scores_7d: number; afwezigheden_7d: number; klassen: number; lesgroepen: number
  aanmeldingen_per_dag: { dag: string; aantal: number }[]
}
export interface Status {
  databank_mb: number; accounts: number; zonder_profiel: number; meldingen_24u: number; meldingen_verstuurd_24u: number
  meldingen_wachtend: number; meldingen_fouten_24u: number; laatste_fout: { wanneer: string; resultaat: string } | null
  laatste_melding: string | null; push_abonnementen: number; tijd: string
}
export interface Mededeling {
  id: string; titel: string; tekst: string | null; soort: 'info' | 'let_op' | 'storing'
  doelgroep: string[] | null; scholen: string[] | null; van: string; tot: string | null; aangemaakt: string
}
