import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, BellOff, Share, X } from 'lucide-react'
import { useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import { eerstBeginscherm, pushMogelijk, SOORTEN, staatAan, testMelding, zetAan, zetUit } from '../lib/push'
import { cn } from '../lib/utils'
import { Kaart, Knop, useMeld } from './ui'

function useStatus() {
  const [aan, setAan] = useState<boolean | null>(null)
  const ververs = () => { staatAan().then(setAan).catch(() => setAan(false)) }
  useEffect(ververs, [])
  return [aan, ververs] as const
}

/** Uitleg om Krijt op het beginscherm van een iPhone/iPad te zetten. */
function Beginscherm() {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm">
      <li>Open Krijt in <b className="font-semibold">Safari</b>.</li>
      <li>Tik op <Share className="inline size-4 align-[-3px]" aria-label="Deel" /> <b className="font-semibold">Deel</b> en kies <b className="font-semibold">Zet op beginscherm</b>.</li>
      <li>Open Krijt voortaan via het icoon en zet hier de meldingen aan.</li>
    </ol>
  )
}

export function MeldingenKaart() {
  const { ik, rol } = useMij()
  const qc = useQueryClient()
  const meld = useMeld()
  const [aan, ververs] = useStatus()
  const [bezig, setBezig] = useState(false)
  const voorkeur = useQuery({
    queryKey: ['meldingvoorkeuren', ik.id],
    queryFn: async () => ((check(await supabase.from('meldingvoorkeuren').select('uit').eq('profiel_id', ik.id)) as { uit: string[] }[])[0]?.uit ?? []),
  })
  const uit = voorkeur.data ?? []
  const soorten = SOORTEN.filter((s) => s.rollen.includes(rol))

  const wissel = async (w: string) => {
    const nieuw = uit.includes(w) ? uit.filter((x) => x !== w) : [...uit, w]
    qc.setQueryData(['meldingvoorkeuren', ik.id], nieuw)
    const { error } = await supabase.from('meldingvoorkeuren').upsert({ profiel_id: ik.id, uit: nieuw })
    if (error) { meld(error.message, true); qc.invalidateQueries({ queryKey: ['meldingvoorkeuren', ik.id] }) }
  }
  const aanzetten = async () => {
    setBezig(true)
    try { await zetAan(); ververs(); meld('Meldingen staan aan op dit toestel') } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const uitzetten = async () => {
    setBezig(true)
    try { await zetUit(); ververs(); meld('Meldingen staan uit op dit toestel') } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const test = async () => {
    try { await testMelding(); meld('Testmelding verstuurd. Ze verschijnt binnen enkele seconden.') } catch (e) { meld((e as Error).message, true) }
  }

  return (
    <Kaart titel="Meldingen">
      {eerstBeginscherm() ? (
        <div className="space-y-3">
          <p className="text-sm">Op een iPhone of iPad krijg je meldingen als Krijt op je beginscherm staat:</p>
          <Beginscherm />
        </div>
      ) : !pushMogelijk() ? (
        <p className="text-sm text-muted">Deze browser ondersteunt geen meldingen. Probeer Chrome, Edge, Firefox of Safari.</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', aan ? 'bg-bord-soft text-bord' : 'bg-surface-2 text-muted')}>
              {aan ? <Bell className="size-5" aria-hidden /> : <BellOff className="size-5" aria-hidden />}
            </span>
            <p className="min-w-0 flex-1 text-sm">
              {aan === null ? 'Even kijken…' : aan ? <>Meldingen staan <b className="font-semibold">aan</b> op dit toestel.</> : Notification.permission === 'denied' ? 'Meldingen zijn geblokkeerd voor Krijt. Zet ze aan in de instellingen van je toestel of browser.' : 'Krijg een melding op dit toestel bij nieuwe berichten, resultaten, roosterwijzigingen…'}
            </p>
            {aan ? (
              <div className="flex gap-2">
                <Knop variant="rand" klein onClick={test}>Testmelding</Knop>
                <Knop variant="rand" klein bezig={bezig} onClick={uitzetten}>Uitzetten</Knop>
              </div>
            ) : aan === false && Notification.permission !== 'denied' && <Knop bezig={bezig} onClick={aanzetten}><Bell className="size-4" />Aanzetten</Knop>}
          </div>
          {soorten.length > 1 && (
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Waarvoor?</legend>
              <ul className="grid gap-1 sm:grid-cols-2">
                {soorten.map((s) => (
                  <li key={s.w}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-surface-2">
                      <input type="checkbox" className="size-5 accent-[var(--bord)]" checked={!uit.includes(s.w)} onChange={() => wissel(s.w)} />
                      <span className="text-sm">{s.label}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-muted">Geldt voor al je toestellen.</p>
            </fieldset>
          )}
        </div>
      )}
    </Kaart>
  )
}

/** Kleine uitnodiging op Vandaag om meldingen aan te zetten (één keer, wegklikbaar). */
export function MeldingenUitnodiging() {
  const { ik } = useMij()
  const meld = useMeld()
  const sleutel = `krijt-meldingen-gevraagd-${ik.id}`
  const [weg, setWeg] = useState(() => { try { return !!localStorage.getItem(sleutel) } catch { return true } })
  const [aan, ververs] = useStatus()
  const [bezig, setBezig] = useState(false)
  const sluit = () => { try { localStorage.setItem(sleutel, '1') } catch { /* */ } setWeg(true) }
  const ios = eerstBeginscherm()
  if (weg || aan !== false) return null
  if (!ios && (!pushMogelijk() || Notification.permission === 'denied')) return null
  return (
    <section aria-label="Meldingen" className="mb-4 flex items-start gap-3 rounded-2xl border border-line bg-surface p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-bord-soft text-bord"><Bell className="size-5" aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Meldingen op dit toestel</p>
        {ios ? <div className="mt-1"><p className="mb-1.5 text-sm text-muted">Krijg meteen een melding bij nieuwe berichten, resultaten en roosterwijzigingen. Zet Krijt daarvoor op je beginscherm:</p><Beginscherm /></div>
          : <p className="text-sm text-muted">Krijg meteen een melding bij nieuwe berichten, resultaten, roosterwijzigingen en meer.</p>}
        {!ios && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Knop klein bezig={bezig} onClick={async () => { setBezig(true); try { await zetAan(); ververs(); meld('Meldingen staan aan op dit toestel'); sluit() } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) } }}>Aanzetten</Knop>
            <Knop klein variant="rand" onClick={sluit}>Niet nu</Knop>
          </div>
        )}
      </div>
      <button type="button" onClick={sluit} className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label="Sluiten"><X className="size-4" /></button>
    </section>
  )
}
