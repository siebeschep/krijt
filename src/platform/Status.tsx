import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, RefreshCw, XCircle } from 'lucide-react'
import { SUPABASE_URL } from '../lib/config'
import { check } from '../lib/fouten'
import { cn, relTijd } from '../lib/utils'
import { Knop, Laden } from '../components/ui'
import { sb, type Status as StatusT } from './client'

type Toestand = 'goed' | 'let_op' | 'fout'
const FUNCTIES = [
  { naam: 'aanmelden', uitleg: 'Aanmelden met een gebruikersnaam' },
  { naam: 'gebruikers', uitleg: 'Accounts maken en beheren' },
  { naam: 'push', uitleg: 'Pushmeldingen versturen' },
]

function Lamp({ t }: { t: Toestand }) {
  if (t === 'goed') return <CheckCircle2 className="size-5 shrink-0 text-[var(--goed)]" aria-label="In orde" />
  if (t === 'let_op') return <AlertTriangle className="size-5 shrink-0 text-oranje" aria-label="Let op" />
  return <XCircle className="size-5 shrink-0 text-rood" aria-label="Probleem" />
}

function Rij({ t, titel, uitleg, waarde }: { t: Toestand; titel: string; uitleg: string; waarde?: string }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <Lamp t={t} />
      <span className="min-w-0 flex-1"><span className="block font-medium">{titel}</span><span className="block text-sm text-muted">{uitleg}</span></span>
      {waarde && <span className="shrink-0 text-right text-sm font-medium num">{waarde}</span>}
    </li>
  )
}

export function Status() {
  const status = useQuery({
    queryKey: ['platform', 'status'], refetchInterval: 60_000,
    queryFn: async () => {
      const start = performance.now()
      const s = check(await sb.rpc('platform_status')) as StatusT
      return { s, ms: Math.round(performance.now() - start) }
    },
  })
  const functies = useQuery({
    queryKey: ['platform', 'functies'], refetchInterval: 120_000,
    queryFn: async () => Promise.all(FUNCTIES.map(async (f) => {
      const start = performance.now()
      try {
        const r = await fetch(`${SUPABASE_URL}/functions/v1/${f.naam}`, { method: 'OPTIONS' })
        return { ...f, ok: r.ok, ms: Math.round(performance.now() - start) }
      } catch { return { ...f, ok: false, ms: 0 } }
    })),
  })
  const laad = () => { status.refetch(); functies.refetch() }
  const d = status.data?.s
  const fouten = d?.meldingen_fouten_24u ?? 0
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{status.dataUpdatedAt ? `Bijgewerkt ${relTijd(new Date(status.dataUpdatedAt).toISOString())}` : 'Bezig met controleren…'}</p>
        <Knop variant="rand" klein onClick={laad} bezig={status.isFetching || functies.isFetching}><RefreshCw className="size-4" />Opnieuw controleren</Knop>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface px-4 md:px-5" aria-labelledby="db">
          <h2 id="db" className="pt-4 font-semibold">Databank</h2>
          {status.isLoading ? <div className="py-4"><Laden regels={3} /></div> : status.isError ? (
            <ul><Rij t="fout" titel="Niet bereikbaar" uitleg={(status.error as Error).message} /></ul>
          ) : (
            <ul className="divide-y divide-line">
              <Rij t={status.data!.ms < 800 ? 'goed' : 'let_op'} titel="Bereikbaar" uitleg="Antwoordtijd van de databank" waarde={`${status.data!.ms} ms`} />
              <Rij t={d!.databank_mb < 400 ? 'goed' : 'let_op'} titel="Grootte" uitleg="Gratis plan: tot 500 MB" waarde={`${d!.databank_mb.toLocaleString('nl-BE')} MB`} />
              <Rij t={d!.zonder_profiel ? 'let_op' : 'goed'} titel="Accounts" uitleg={d!.zonder_profiel ? `${d!.zonder_profiel} zonder school of rol` : 'Elk account hoort bij een school'} waarde={String(d!.accounts)} />
            </ul>
          )}
        </section>
        <section className="rounded-2xl border border-line bg-surface px-4 md:px-5" aria-labelledby="fn">
          <h2 id="fn" className="pt-4 font-semibold">Functies</h2>
          {functies.isLoading ? <div className="py-4"><Laden regels={3} /></div> : (
            <ul className="divide-y divide-line">
              {(functies.data ?? []).map((f) => <Rij key={f.naam} t={f.ok ? 'goed' : 'fout'} titel={f.naam} uitleg={f.uitleg} waarde={f.ok ? `${f.ms} ms` : 'onbereikbaar'} />)}
            </ul>
          )}
        </section>
        <section className="rounded-2xl border border-line bg-surface px-4 md:px-5 lg:col-span-2" aria-labelledby="push">
          <h2 id="push" className="pt-4 font-semibold">Pushmeldingen</h2>
          {!d ? <div className="py-4"><Laden regels={3} /></div> : (
            <ul className="divide-y divide-line">
              <Rij t={d.meldingen_wachtend ? 'let_op' : 'goed'} titel="Wachtrij" uitleg={d.meldingen_wachtend ? 'Meldingen die nog niet verstuurd zijn' : 'Niets blijft hangen'} waarde={String(d.meldingen_wachtend)} />
              <Rij t="goed" titel="Laatste 24 uur" uitleg={d.laatste_melding ? `Laatste melding ${relTijd(d.laatste_melding)}` : 'Nog geen meldingen'} waarde={`${d.meldingen_verstuurd_24u} van ${d.meldingen_24u} verstuurd`} />
              <Rij t={fouten ? 'let_op' : 'goed'} titel="Fouten (24 uur)" uitleg={d.laatste_fout ? `Laatste: ${d.laatste_fout.resultaat} (${relTijd(d.laatste_fout.wanneer)})` : 'Geen fouten'} waarde={String(fouten)} />
              <Rij t="goed" titel="Toestellen" uitleg="Toestellen met meldingen aan" waarde={String(d.push_abonnementen)} />
            </ul>
          )}
        </section>
      </div>
      <p className={cn('text-xs text-muted')}>Een toestel dat niet meer bereikbaar is (bv. app verwijderd), telt als fout en wordt vanzelf opgeruimd.</p>
    </div>
  )
}
