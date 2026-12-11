import { useMij } from '../lib/data'
import { supabase } from '../lib/supabase'
import { RollenBeheer } from '../components/RollenBeheer'

/** Rollen en rechten van de eigen school (enkel de directie) */
export function Rollen() {
  const { basis } = useMij()
  return <RollenBeheer client={supabase} personeel={basis.profielen.filter((p) => p.rol === 'leerkracht')} directie={basis.profielen.filter((p) => p.rol === 'admin')} />
}
