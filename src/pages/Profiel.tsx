import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { MeldingenKaart } from '../components/Meldingen'
import { MenuKaart } from '../components/MenuKaart'
import { Check, LogOut } from 'lucide-react'
import { useMij, useSessie } from '../lib/data'
import { afmelden, supabase, vertaalFout } from '../lib/supabase'
import { cn, naam, ROL_LABEL } from '../lib/utils'
import { Avatar, Invoer, Kaart, Knop, PaginaKop, Segment, Veld, useMeld } from '../components/ui'
import { GebruikersnaamInvoer } from '../components/Gebruikersnaam'

const KLEUREN: [string, string][] = [['#0f5c4d', 'bordgroen'], ['#2563eb', 'blauw'], ['#7c3aed', 'paars'], ['#c026d3', 'roze'], ['#e11d48', 'rood'], ['#ea580c', 'oranje'], ['#ca8a04', 'oker'], ['#16a34a', 'groen'], ['#0891b2', 'turkoois'], ['#475569', 'leigrijs']]

function huidigThema(): 'systeem' | 'licht' | 'donker' {
  try { const t = localStorage.getItem('krijt-thema'); return t === 'licht' || t === 'donker' ? t : 'systeem' } catch { return 'systeem' }
}

export function Profiel() {
  const { ik, rol, basis, kinderen } = useMij()
  const sessie = useSessie()
  const qc = useQueryClient()
  const meld = useMeld()
  const [thema, setThema] = useState(huidigThema)
  const [ww, setWw] = useState('')
  const [ww2, setWw2] = useState('')
  const [bezig, setBezig] = useState(false)
  const [wwFout, setWwFout] = useState('')

  const kiesThema = (t: 'systeem' | 'licht' | 'donker') => {
    setThema(t)
    try { if (t === 'systeem') localStorage.removeItem('krijt-thema'); else localStorage.setItem('krijt-thema', t) } catch { /* */ }
    const donker = t === 'donker' || (t === 'systeem' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', donker)
    meld(t === 'systeem' ? 'Weergave volgt je toestel' : t === 'donker' ? 'Donkere weergave' : 'Lichte weergave')
  }
  const kiesKleur = async (k: string, n: string) => {
    const res = await supabase.from('profielen').update({ kleur: k }).eq('id', ik.id)
    if (res.error) return meld(res.error.message, true)
    await qc.invalidateQueries({ queryKey: ['basis'] })
    meld(`Avatarkleur: ${n}`)
  }
  const wijzigWachtwoord = async (e: React.FormEvent) => {
    e.preventDefault()
    if (ww.length < 8) return setWwFout('Gebruik minstens 8 tekens.')
    if (ww !== ww2) return setWwFout('De twee wachtwoorden zijn niet gelijk.')
    setWwFout('')
    setBezig(true)
    const { error } = await supabase.auth.updateUser({ password: ww })
    setBezig(false)
    if (error) return setWwFout(vertaalFout(error.message))
    setWw(''); setWw2('')
    meld('Je wachtwoord is gewijzigd. Gebruik het vanaf je volgende aanmelding.')
  }

  // Altijd de actuele account ophalen: de directie kan het e-mailadres intussen gewijzigd of weggehaald hebben
  const account = useQuery({ queryKey: ['ik-account', sessie?.user.id], queryFn: async () => (await supabase.auth.getUser()).data.user, staleTime: 30_000 })
  const gebruiker = account.data ?? sessie?.user
  const zonderEmail = !!gebruiker?.app_metadata?.zonder_email || /@geen-mail\.krijt\./.test(gebruiker?.email ?? '')
  const email = zonderEmail ? undefined : gebruiker?.email

  return (
    <>
      <PaginaKop titel="Profiel" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Kaart>
          <div className="flex items-center gap-4 pt-2">
            <span className="scale-150 p-2"><Avatar p={ik} /></span>
            <div className="min-w-0">
              <p className="truncate text-xl font-semibold">{naam(ik)}</p>
              <p className="text-muted">{ROL_LABEL[rol]}{ik.klas_id ? ` · ${basis.klas.get(ik.klas_id)?.naam}` : ''}</p>
              {email && <p className="truncate text-sm text-muted">{email}</p>}
              {kinderen.length > 0 && <p className="text-sm text-muted">Ouder van {kinderen.map((k) => k.voornaam).join(' en ')}</p>}
            </div>
          </div>
          <p id="kleur-label" className="mt-5 mb-2 text-sm font-medium">Kleur van je avatar</p>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="kleur-label">
            {KLEUREN.map(([k, n]) => (
              <button key={k} type="button" onClick={() => kiesKleur(k, n)} aria-label={n} aria-pressed={ik.kleur === k} title={n}
                className={cn('flex size-11 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-surface', ik.kleur === k && 'ring-3 ring-ink')} style={{ background: k }}>
                {ik.kleur === k && <Check className="size-5" strokeWidth={3} aria-hidden />}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Gekozen: {KLEUREN.find(([k]) => k === ik.kleur)?.[1] ?? 'eigen kleur'}</p>
        </Kaart>

        <Kaart titel="Weergave">
          <Segment label="Weergave" waarde={thema} kies={kiesThema} opties={[{ w: 'systeem', label: 'Automatisch' }, { w: 'licht', label: 'Licht' }, { w: 'donker', label: 'Donker' }]} />
          <p className="mt-5 mb-2 hidden text-sm font-medium md:block">Sneltoetsen</p>
          <ul className="hidden space-y-1.5 text-sm md:block">
            <li className="flex justify-between"><span className="text-muted">Zoeken of springen</span><kbd className="rounded-md border border-line px-1.5 text-xs">Ctrl K</kbd></li>
            <li className="flex justify-between"><span className="text-muted">Naar menu-onderdeel</span><kbd className="rounded-md border border-line px-1.5 text-xs">1 – 8</kbd></li>
            <li className="flex justify-between"><span className="text-muted">Bericht versturen</span><kbd className="rounded-md border border-line px-1.5 text-xs">Ctrl Enter</kbd></li>
            <li className="flex justify-between"><span className="text-muted">Resultaten: volgende leerling / volgende toets</span><kbd className="rounded-md border border-line px-1.5 text-xs">Tab / Enter</kbd></li>
          </ul>
        </Kaart>

        <MenuKaart />
        <MeldingenKaart />
        <Kaart titel="Aanmelden">
          <p className="mb-3 text-sm text-muted">{zonderEmail ? 'Je account heeft geen e-mailadres: je meldt aan met je gebruikersnaam.' : <>Je meldt aan met <b className="font-medium text-ink">{email}</b> of met een gebruikersnaam die je zelf kiest.</>}</p>
          <GebruikersnaamInvoer uid={ik.id} />
        </Kaart>

        <Kaart titel="Wachtwoord wijzigen">
          <form onSubmit={wijzigWachtwoord} className="space-y-3">
            <Veld label="Nieuw wachtwoord" hint="Minstens 8 tekens."><Invoer type="password" autoComplete="new-password" value={ww} onChange={(e) => setWw(e.target.value)} /></Veld>
            <Veld label="Herhaal het nieuwe wachtwoord" fout={wwFout}><Invoer type="password" autoComplete="new-password" value={ww2} onChange={(e) => setWw2(e.target.value)} /></Veld>
            <Knop type="submit" bezig={bezig}>Wijzigen</Knop>
          </form>
        </Kaart>

        <Kaart titel="Afmelden">
          <p className="mb-3 text-sm text-muted">Op een gedeelde computer meld je best altijd af.</p>
          <Knop variant="gevaar" onClick={() => { try { sessionStorage.setItem('krijt-afgemeld', '1') } catch { /* */ } afmelden() }}><LogOut className="size-4" />Afmelden</Knop>
        </Kaart>
      </div>
    </>
  )
}
