// De publishable key is bedoeld voor de browser; alle beveiliging zit in de Row Level Security van de database.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://qadqeavugrcexsgnmnsl.supabase.co'
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_L3LxOPkirlQi4NVeYhvJ4g_UIG0nn8d'

/** Demo-omgeving (fictieve school, demo-knoppen). Zet VITE_DEMO=0 voor een echte school. */
export const DEMO = (import.meta.env.VITE_DEMO ?? '1') !== '0'
