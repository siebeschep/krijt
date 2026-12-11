import { supabase } from './supabase'
import { functieFout } from './aanmelden'

/** Accounts beheren via de edge function (enkel met het recht "accounts"). */
export async function gebruikersApi(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('gebruikers', { body })
  if (error) throw new Error(await functieFout(error))
  return data
}

export type Account = {
  id: string; email: string; gebruikersnaam?: string; aangemaakt: string; voornaam: string; achternaam: string
  heeftRol?: boolean; startwachtwoord?: boolean; laatst?: string | null; geblokkeerd?: boolean
}
export type AccountLijst = { emails: Record<string, string>; gebruikersnamen?: Record<string, string>; accounts?: Account[] }
