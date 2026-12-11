import type { SupabaseClient } from '@supabase/supabase-js'
import { vertaalFout } from './fouten'

/** Aanmelden met een e-mailadres of een gebruikersnaam. Geeft een foutmelding terug, of null als het lukte. */
export async function aanmeldenMet(client: SupabaseClient, wie: string, wachtwoord: string): Promise<string | null> {
  wie = wie.trim()
  if (!wie.includes('@')) {
    try {
      const { data, error } = await client.functions.invoke('aanmelden', { body: { gebruikersnaam: wie, wachtwoord } })
      const r = data as { access_token?: string; refresh_token?: string; error?: string } | null
      if (r?.access_token && r.refresh_token) {
        const { error: sErr } = await client.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token })
        return sErr ? vertaalFout(sErr.message) : null
      }
      let bericht = r?.error
      if (!bericht && error && 'context' in error) { try { bericht = (await (error as { context: Response }).context.json()).error } catch { /* */ } }
      return bericht ?? 'Gebruikersnaam of wachtwoord klopt niet.'
    } catch { return 'Aanmelden lukte niet. Controleer je internetverbinding.' }
  }
  const { error } = await client.auth.signInWithPassword({ email: wie, password: wachtwoord })
  return error ? vertaalFout(error.message) : null
}

/** Foutmelding van een edge function netjes uitlezen. */
export async function functieFout(error: unknown): Promise<string> {
  let msg = error instanceof Error ? error.message : String(error)
  try { msg = (await (error as { context?: Response }).context?.json())?.error ?? msg } catch { /* */ }
  return msg
}
