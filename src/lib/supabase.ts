import { createClient } from '@supabase/supabase-js'

// De publishable key is bedoeld voor de browser; alle beveiliging zit in de Row Level Security van de database.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://qadqeavugrcexsgnmnsl.supabase.co'
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_L3LxOPkirlQi4NVeYhvJ4g_UIG0nn8d'

/** Demo-omgeving (fictieve school, demo-knoppen). Zet VITE_DEMO=0 voor een echte school. */
export const DEMO = (import.meta.env.VITE_DEMO ?? '1') !== '0'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'krijt-sessie' },
})

/** Gooit een nette fout als Supabase er één teruggeeft. */
export function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(vertaalFout(res.error.message))
  return res.data
}

export function vertaalFout(m: string) {
  if (/Invalid login credentials/i.test(m)) return 'E-mail of wachtwoord klopt niet.'
  if (/row-level security|permission denied/i.test(m)) return 'Je hebt hier geen toegang toe.'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Geen verbinding. Controleer je internet.'
  return m
}
