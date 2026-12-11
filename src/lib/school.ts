import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'

export interface SchoolInfo { id: string; naam: string; afkorting: string | null; kleur: string | null; logo: string | null; schooljaar: string | null; actief: boolean }

/** De eigen school (naam, logo, kleur). Leeg als dat (nog) niet kan. */
export function useSchool() {
  return useQuery({
    queryKey: ['mijn-school'],
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('mijn_school_info')
      return error ? null : (data as SchoolInfo | null)
    },
  })
}

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** Genoeg contrast met witte tekst (WCAG AA) om als accentkleur te dienen? */
export const bruikbareKleur = (k?: string | null) => !!k && /^#[0-9a-f]{6}$/i.test(k) && (1.05 / (lum(k) + 0.05)) >= 4.5

/** De kleur van de school als accent in Krijt (enkel als ze leesbaar blijft). */
export function useSchoolKleur() {
  const k = useSchool().data?.kleur
  useEffect(() => {
    const st = document.documentElement.style
    const props = ['--school', '--school-zacht', '--school-donker', '--school-donker-zacht']
    if (!bruikbareKleur(k)) { props.forEach((p) => st.removeProperty(p)); document.documentElement.classList.remove('schoolkleur'); return }
    st.setProperty('--school', k!)
    st.setProperty('--school-zacht', `color-mix(in srgb, ${k} 13%, white)`)
    st.setProperty('--school-donker', `color-mix(in srgb, ${k} 55%, white)`)
    st.setProperty('--school-donker-zacht', `color-mix(in srgb, ${k} 30%, #141918)`)
    document.documentElement.classList.add('schoolkleur')
  }, [k])
}
