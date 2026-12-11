import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { schoonGebruikersnaam } from './Gebruikersnaam'
import { afmelden, supabase } from '../lib/supabase'
import { Invoer, Knop, Veld } from './ui'
import { Logo } from './Logo'

/** Bij de eerste aanmelding (of na een nieuw startwachtwoord) kiest iedereen eerst een eigen wachtwoord. */
export function EigenWachtwoord({ voornaam, uid, logo = <Logo /> }: { voornaam?: string; uid: string; logo?: ReactNode }) {
  const [gnaam, setGnaam] = useState<string | null>(null)
  const [oudeNaam, setOudeNaam] = useState('')
  useEffect(() => {
    supabase.from('gebruikersnamen').select('naam').eq('profiel_id', uid).maybeSingle().then(({ data }) => { setOudeNaam(data?.naam ?? ''); setGnaam((g) => g ?? data?.naam ?? '') })
  }, [uid])
  const [ww, setWw] = useState('')
  const [ww2, setWw2] = useState('')
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState(false)
  const bewaar = async (e: FormEvent) => {
    e.preventDefault()
    if (ww.length < 8) return setFout('Kies minstens 8 tekens.')
    if (ww !== ww2) return setFout('De twee wachtwoorden zijn niet gelijk.')
    setFout(''); setBezig(true)
    if (gnaam && gnaam !== oudeNaam) {
      const { error } = await supabase.rpc('zet_gebruikersnaam', { p_naam: gnaam })
      if (error) { setBezig(false); return setFout(error.message) }
    }
    const { error } = await supabase.auth.updateUser({ password: ww, data: { nieuw_wachtwoord: false } })
    setBezig(false)
    if (error) setFout(/same|different/i.test(error.message) ? 'Kies een ander wachtwoord dan je startwachtwoord.' : error.message)
  }
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg p-5">
      <form onSubmit={bewaar} className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 shadow-sm">
        {logo}
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">{voornaam ? `Welkom, ${voornaam}` : 'Welkom'}</h1>
        <p className="mt-1 mb-5 text-muted">Je meldde aan met een startwachtwoord van school. Kies nu een wachtwoord dat alleen jij kent.</p>
        <div className="space-y-4">
          <Veld label="Nieuw wachtwoord" hint="Minstens 8 tekens."><Invoer type="password" autoComplete="new-password" value={ww} onChange={(e) => setWw(e.target.value)} autoFocus /></Veld>
          <Veld label="Herhaal je wachtwoord" fout={fout || undefined}><Invoer type="password" autoComplete="new-password" value={ww2} onChange={(e) => setWw2(e.target.value)} /></Veld>
          <Veld label="Gebruikersnaam (mag je zelf kiezen)" hint="Om voortaan aan te melden zonder e-mailadres. Kleine letters, cijfers, punt, - of _.">
            <Invoer value={gnaam ?? ''} onChange={(e) => setGnaam(schoonGebruikersnaam(e.target.value))} autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={30} placeholder="bv. an.desmet" />
          </Veld>
        </div>
        <Knop type="submit" bezig={bezig} className="mt-5 w-full">Wachtwoord opslaan</Knop>
        <button type="button" onClick={() => afmelden()} className="mt-3 min-h-11 w-full text-sm font-medium text-muted hover:text-ink">Afmelden</button>
      </form>
    </main>
  )
}

