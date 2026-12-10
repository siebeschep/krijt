import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { andereAanmeldingen, DEMO, gebruikAanmelding, supabase, vertaalFout } from '../lib/supabase'
import { Logo } from '../components/Layout'
import { Invoer, Knop, Veld } from '../components/ui'

const DEMO_ACCOUNTS = [
  { label: 'Leerling', wie: 'Mila · 5WEWI', email: 'leerling@krijt.test' },
  { label: 'Ouder', wie: 'Koen · 2 kinderen', email: 'ouder@krijt.test' },
  { label: 'Leerkracht', wie: 'An · wiskunde', email: 'leerkracht@krijt.test' },
  { label: 'Directie', wie: 'Pieter · beheer', email: 'admin@krijt.test' },
]
const DEMO_WACHTWOORD = 'krijt2026'

function Bord() {
  return (
    <svg viewBox="0 0 600 700" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="bord" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#134e42" />
          <stop offset="1" stopColor="#0b3029" />
        </linearGradient>
        <filter id="krijt"><feTurbulence baseFrequency=".9" numOctaves="2" /><feDisplacementMap in="SourceGraphic" scale="2.2" /></filter>
        <radialGradient id="licht" cx=".3" cy=".2" r=".8"><stop offset="0" stopColor="#fff" stopOpacity=".09" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="600" height="700" fill="url(#bord)" />
      <rect width="600" height="700" fill="url(#licht)" />
      <g filter="url(#krijt)" fill="none" stroke="#f3f1e7" strokeLinecap="round" strokeLinejoin="round" opacity=".78">
        <path d="M70 470 Q130 330 190 470 T310 470 T430 470 T550 470" strokeWidth="3" />
        <path d="M60 530 H560 M80 300 V560" strokeWidth="2.4" opacity=".55" />
        <path d="M380 130 l90 150 h-180 z" strokeWidth="3" />
        <path d="M440 250 a16 16 0 0 1 0 30" strokeWidth="2" opacity=".7" />
        <path d="M95 150 q20 -30 40 0 t40 0" strokeWidth="2.6" opacity=".6" />
      </g>
      <g filter="url(#krijt)" fill="#f3f1e7" opacity=".8" fontFamily="Geist, sans-serif" fontWeight="500">
        <text x="80" y="230" fontSize="34">a² + b² = c²</text>
        <text x="330" y="620" fontSize="26" opacity=".7">log₂ 8 = 3</text>
        <text x="90" y="640" fontSize="22" opacity=".55">que je sois…</text>
      </g>
      <rect x="0" y="672" width="600" height="28" fill="#8a6a43" />
      <rect x="420" y="664" width="46" height="10" rx="3" fill="#f7f5ee" />
      <rect x="480" y="666" width="30" height="8" rx="3" fill="#f3d34a" />
    </svg>
  )
}

export function Login() {
  const [email, setEmail] = useState('')
  const [ww, setWw] = useState('')
  const [fout, setFout] = useState('')
  const [bezig, setBezig] = useState<string | null>(null)
  const [afgemeld, setAfgemeld] = useState(false)
  const [andere] = useState(andereAanmeldingen)
  useEffect(() => {
    document.title = 'Aanmelden · Krijt'
    try { if (sessionStorage.getItem('krijt-afgemeld')) { setAfgemeld(true); sessionStorage.removeItem('krijt-afgemeld') } } catch { /* */ }
  }, [])

  const aanmelden = async (e?: React.FormEvent, demo?: string) => {
    e?.preventDefault()
    setFout('')
    setBezig(demo ?? 'form')
    const wie = (demo ?? email).trim()
    if (!demo && !wie.includes('@')) {
      // Aanmelden met een gebruikersnaam
      try {
        const { data, error } = await supabase.functions.invoke('aanmelden', { body: { gebruikersnaam: wie, wachtwoord: ww } })
        const r = data as { access_token?: string; refresh_token?: string; error?: string } | null
        if (r?.access_token && r.refresh_token) {
          const { error: sErr } = await supabase.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token })
          if (sErr) setFout(vertaalFout(sErr.message))
        } else {
          let bericht = r?.error
          if (!bericht && error && 'context' in error) { try { bericht = (await (error as { context: Response }).context.json()).error } catch { /* */ } }
          setFout(bericht ?? 'Gebruikersnaam of wachtwoord klopt niet.')
        }
      } catch { setFout('Aanmelden lukte niet. Controleer je internetverbinding.') }
      setBezig(null)
      return
    }
    const { error } = await supabase.auth.signInWithPassword({ email: wie, password: demo ? DEMO_WACHTWOORD : ww })
    if (error) setFout(vertaalFout(error.message))
    setBezig(null)
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden lg:block">
        <Bord />
        <div className="absolute inset-x-12 bottom-24 text-[#f3f1e7]">
          <p className="max-w-md text-[40px] leading-[1.05] font-semibold tracking-tight text-balance">Je hele schooldag. Eén rustig overzicht.</p>
          <p className="mt-4 max-w-sm text-[#f3f1e7]/75">Agenda, resultaten, berichten en cursussen voor leerlingen, ouders en leerkrachten. Met een studieplanner die zelf meedenkt.</p>
        </div>
      </div>

      <main className="flex flex-col px-5 py-8 sm:px-10">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-[30px] leading-tight font-semibold tracking-tight">Aanmelden</h1>
          <p className="mt-1.5 text-muted">Met het account dat je van school kreeg.</p>
          {afgemeld && <p role="status" className="mt-4 rounded-xl bg-bord-soft px-3 py-2 text-sm text-bord">Je bent afgemeld. Op een gedeelde computer sluit je best ook de browser.</p>}

          {andere.length > 0 && (
            <div className="mt-6">
              <p className="mb-2 text-sm font-medium">Verder als</p>
              <ul className="space-y-1.5">
                {andere.map((a) => (
                  <li key={a.slot}>
                    <button type="button" onClick={() => gebruikAanmelding(a.slot)} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-left hover:border-bord">
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.naam.split(' · ')[0]}</span><span className="block truncate text-xs text-muted">{a.naam.split(' · ')[1]}{a.open ? ' · open in een ander tabblad' : ''}</span></span>
                      <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-muted">Of meld hieronder aan met een ander account. Elk tabblad kan een eigen account hebben.</p>
            </div>
          )}
          <form onSubmit={aanmelden} className={andere.length ? 'mt-4 space-y-4' : 'mt-7 space-y-4'}>
            <Veld label="E-mailadres of gebruikersnaam">
              <Invoer type="text" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="naam@school.be of je gebruikersnaam" />
            </Veld>
            <Veld label="Wachtwoord">
              <Invoer type="password" autoComplete="current-password" value={ww} onChange={(e) => setWw(e.target.value)} required />
            </Veld>
            {fout && <p id="login-fout" className="rounded-xl bg-rood-soft px-3 py-2 text-sm text-rood" role="alert">{fout}</p>}
            <Knop type="submit" className="w-full" bezig={bezig === 'form'}>Aanmelden <ArrowRight className="size-4" /></Knop>
          </form>
          <p className="mt-3 text-center text-xs text-muted">Wachtwoord vergeten? Vraag de directie of het secretariaat om een nieuw startwachtwoord.</p>

          {DEMO && (
            <section className="mt-10" aria-labelledby="demo-titel">
              <h2 id="demo-titel" className="mb-1 text-sm font-semibold">Demo-accounts</h2>
              <p className="mb-3 text-xs text-muted">Probeer Krijt als fictieve leerling, ouder, leerkracht of directie. Alle gegevens zijn verzonnen.</p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((d) => (
                  <button key={d.email} type="button" onClick={() => aanmelden(undefined, d.email)} disabled={!!bezig}
                    className="min-h-16 rounded-2xl border border-veld bg-surface p-3 text-left transition-colors hover:border-bord disabled:opacity-60">
                    <span className="block font-medium">{bezig === d.email ? 'Even geduld…' : `Demo: ${d.label}`}</span>
                    <span className="block text-xs text-muted">{d.wie}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
