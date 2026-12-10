import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { lkNaam, lkNamen, useMij } from '../lib/data'
import { check, supabase } from '../lib/supabase'
import { cn, DAGEN, LESUREN, UREN } from '../lib/utils'
import { LeerkrachtKiezer } from './Rooster'
import { Invoer, Keuze, Knop, Veld, Venster, useMeld } from './ui'

/* ───────── Eén vak van een klas volledig aanpassen ───────── */
type Uur = { id?: string; weekdag: number; lesuur: number; lokaal: string }
const DAG_KORT = ['', 'Ma', 'Di', 'Wo', 'Do', 'Vr']

export function VakBewerken({ lgId, sluit }: { lgId: string | null; sluit: () => void }) {
  const { basis, rol, ik } = useMij()
  const directie = rol === 'admin'
  const qc = useQueryClient()
  const meld = useMeld()
  const lg = lgId ? basis.lesgroep.get(lgId) : undefined
  const vak = lg ? basis.vak.get(lg.vak_id) : undefined
  const klas = lg ? basis.klas.get(lg.klas_id) : undefined
  const [f, setF] = useState({ naam: '', kort: '', kleur: '#2563eb' })
  const [lks, setLks] = useState<string[]>([])
  const [uren, setUren] = useState<Uur[]>([])
  const [alleLokaal, setAlleLokaal] = useState('')
  const [bezig, setBezig] = useState(false)
  const [wis, setWis] = useState(false)
  const [geopend, setGeopend] = useState<string | null>(null)
  if (lgId !== geopend) {
    setGeopend(lgId)
    if (lgId && lg && vak) {
      setF({ naam: vak.naam, kort: vak.kort, kleur: vak.kleur })
      setLks(basis.lesgroepLk.get(lgId) ?? [])
      const u = basis.rooster.filter((s) => s.lesgroep_id === lgId).sort((a, b) => a.weekdag - b.weekdag || a.lesuur - b.lesuur)
        .map((s) => ({ id: s.id, weekdag: s.weekdag, lesuur: s.lesuur, lokaal: s.lokaal ?? '' }))
      setUren(u)
      const lok = [...new Set(u.map((x) => x.lokaal).filter(Boolean))]
      setAlleLokaal(lok.length === 1 ? lok[0] : '')
      setWis(false)
    }
  }
  if (!lgId || !lg || !vak) return null

  const lesuren = UREN()
  const andereKlassen = basis.lesgroepen.filter((x) => x.vak_id === vak.id && x.id !== lg.id).length
  const vanKlas = (s: { lesgroep_id: string }) => basis.lesgroep.get(s.lesgroep_id)?.klas_id === lg.klas_id
  const waarschuwing = (u: Uur, i: number) => {
    if (uren.some((x, j) => j !== i && x.weekdag === u.weekdag && x.lesuur === u.lesuur)) return { fout: true, tekst: 'Dit uur staat er twee keer.' }
    const zelfdeKlas = basis.rooster.find((s) => s.lesgroep_id !== lg.id && vanKlas(s) && s.weekdag === u.weekdag && s.lesuur === u.lesuur)
    if (zelfdeKlas) return directie
      ? { fout: false, tekst: `${klas?.naam} heeft dan ${basis.vakVan(zelfdeKlas.lesgroep_id)?.naam}; dat lesuur wordt vervangen.` }
      : { fout: true, tekst: `${klas?.naam} heeft dan al ${basis.vakVan(zelfdeKlas.lesgroep_id)?.naam}. Kies een ander uur.` }
    for (const s of basis.rooster) {
      if (s.lesgroep_id === lg.id || vanKlas(s) || s.weekdag !== u.weekdag || s.lesuur !== u.lesuur) continue
      const bezet = basis.lkVanSlot(s).find((k) => lks.includes(k.id))
      if (bezet) return { fout: false, tekst: `${lkNaam(bezet)} geeft dan al ${basis.vakVan(s.lesgroep_id)?.naam} in ${basis.klas.get(basis.lesgroep.get(s.lesgroep_id)?.klas_id ?? '')?.naam}.` }
    }
    return null
  }
  const zetUur = (i: number, k: Partial<Uur>) => setUren(uren.map((u, j) => (j === i ? { ...u, ...k } : u)))
  const voegUurToe = () => {
    const bezet = (wd: number, u: number) => uren.some((x) => x.weekdag === wd && x.lesuur === u) || basis.rooster.some((s) => vanKlas(s) && s.weekdag === wd && s.lesuur === u)
    let vrij: { weekdag: number; lesuur: number } | null = null
    for (let wd = 1; wd <= 5 && !vrij; wd++) for (const u of lesuren) if (!bezet(wd, u)) { vrij = { weekdag: wd, lesuur: u }; break }
    setUren([...uren, { ...(vrij ?? { weekdag: 1, lesuur: lesuren[0] ?? 1 }), lokaal: alleLokaal.trim() }])
  }

  const bewaar = async () => {
    if (!f.naam.trim()) return meld('Geef het vak een naam.', true)
    const fout = uren.map((u, i) => waarschuwing(u, i)).find((w) => w?.fout)
    if (fout) return meld(fout.tekst, true)
    setBezig(true)
    try {
      const kort = (f.kort.trim() || f.naam.trim().slice(0, 3)).toUpperCase().slice(0, 4)
      if (f.naam.trim() !== vak.naam || kort !== vak.kort || f.kleur !== vak.kleur)
        check(await supabase.rpc('wijzig_vak', { p_lesgroep: lg.id, p_naam: f.naam.trim(), p_kort: kort, p_kleur: f.kleur }))
      const oudLk = basis.lesgroepLk.get(lg.id) ?? []
      const wegLk = oudLk.filter((x) => !lks.includes(x)), bijLk = lks.filter((x) => !oudLk.includes(x))
      if (wegLk.length) check(await supabase.from('lesgroep_leerkrachten').delete().eq('lesgroep_id', lg.id).in('leerkracht_id', wegLk))
      if (bijLk.length) check(await supabase.from('lesgroep_leerkrachten').insert(bijLk.map((k) => ({ lesgroep_id: lg.id, leerkracht_id: k }))))
      const oud = basis.rooster.filter((s) => s.lesgroep_id === lg.id)
      const wegUren = oud.filter((o) => !uren.some((u) => u.id === o.id)).map((o) => o.id)
      const verdrongen = directie ? basis.rooster.filter((s) => s.lesgroep_id !== lg.id && vanKlas(s) && uren.some((u) => u.weekdag === s.weekdag && u.lesuur === s.lesuur)).map((s) => s.id) : []
      if (wegUren.length + verdrongen.length) check(await supabase.from('rooster').delete().in('id', [...wegUren, ...verdrongen]))
      for (const u of uren.filter((x) => x.id)) {
        const o = oud.find((x) => x.id === u.id)!
        if (o.weekdag !== u.weekdag || o.lesuur !== u.lesuur || (o.lokaal ?? '') !== u.lokaal.trim())
          check(await supabase.from('rooster').update({ weekdag: u.weekdag, lesuur: u.lesuur, lokaal: u.lokaal.trim() || null }).eq('id', u.id!))
      }
      const nieuw = uren.filter((x) => !x.id)
      if (nieuw.length) check(await supabase.from('rooster').insert(nieuw.map((u) => ({ lesgroep_id: lg.id, weekdag: u.weekdag, lesuur: u.lesuur, lokaal: u.lokaal.trim() || null }))))
      await qc.invalidateQueries({ queryKey: ['basis'] })
      meld(`${f.naam.trim()} opgeslagen`)
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false) }
  }
  const haalWeg = async () => {
    setBezig(true)
    try {
      const mat = check(await supabase.from('materialen').select('pad').eq('lesgroep_id', lg.id)) as { pad: string | null }[]
      const paden = mat.map((m) => m.pad).filter(Boolean) as string[]
      if (paden.length) await supabase.storage.from('materialen').remove(paden)
      check(await supabase.from('lesgroepen').delete().eq('id', lg.id))
      await qc.invalidateQueries({ queryKey: ['basis'] })
      meld(`${vak.naam} gehaald uit ${klas?.naam}`)
      sluit()
    } catch (e) { meld((e as Error).message, true) } finally { setBezig(false); setWis(false) }
  }

  const sectie = 'border-t border-line pt-4'
  return (
    <>
      <Venster open={!wis} sluit={sluit} titel={`${vak.naam} in ${klas?.naam ?? ''}`} breed
        voet={<>
          {directie && <Knop variant="kaal" className="mr-auto px-3 text-rood" onClick={() => setWis(true)} aria-label={`${vak.naam} uit ${klas?.naam} halen`}><Trash2 className="size-4" /><span className="hidden sm:inline">Uit de klas halen</span></Knop>}
          <Knop variant="rand" onClick={sluit}>Annuleren</Knop>
          <Knop onClick={bewaar} bezig={bezig}>Opslaan</Knop>
        </>}>
        <div className="space-y-5">
          <section>
            <div className="grid grid-cols-[minmax(0,1fr)_84px_64px] gap-3">
              <Veld label="Naam" verplicht><Invoer value={f.naam} onChange={(e) => setF({ ...f, naam: e.target.value })} maxLength={80} /></Veld>
              <Veld label="Afkorting"><Invoer value={f.kort} maxLength={4} onChange={(e) => setF({ ...f, kort: e.target.value.toUpperCase() })} /></Veld>
              <Veld label="Kleur"><Invoer type="color" value={f.kleur} onChange={(e) => setF({ ...f, kleur: e.target.value })} className="p-1" /></Veld>
            </div>
            {andereKlassen > 0 && <p className="mt-1.5 text-xs text-muted">Naam, afkorting en kleur veranderen voor dit vak bij {lkNamen(basis.lkVanLesgroep(lg.id), 'deze klas')}{basis.lkVanLesgroep(lg.id).length ? ', in al hun klassen' : ''}. Hetzelfde vak bij een andere leerkracht blijft ongewijzigd.</p>}
          </section>

          <section className={sectie}>
            <h3 className="mb-2 text-sm font-semibold">Leerkrachten</h3>
            <LeerkrachtKiezer gekozen={lks} zet={setLks} label="Leerkracht toevoegen" />
            {!directie && !basis.leerkrachten.some((k) => k.profiel_id === ik.id && lks.includes(k.id)) && <p className="mt-2 text-xs text-oranje">Je staat er zelf niet meer bij. Na het opslaan kan je dit vak niet meer beheren.</p>}
          </section>

          <section className={sectie}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Lesuren en lokaal <span className="font-normal text-muted">· {uren.length} per week</span></h3>
              <Knop variant="rand" klein onClick={voegUurToe}><Plus className="size-4" />Lesuur</Knop>
            </div>
            <div className="mb-3 flex items-end gap-2">
              <Veld label="Lokaal voor alle uren" className="min-w-0 flex-1"><Invoer value={alleLokaal} onChange={(e) => setAlleLokaal(e.target.value)} placeholder="Bv. TE220" /></Veld>
              <Knop variant="rand" className="shrink-0" disabled={!uren.length} onClick={() => setUren(uren.map((u) => ({ ...u, lokaal: alleLokaal.trim() })))}>Toepassen</Knop>
            </div>
            {!uren.length && <p className="rounded-xl bg-surface-2/70 px-3 py-3 text-sm text-muted">Dit vak staat nog nergens in het rooster. Voeg een lesuur toe.</p>}
            <ul className="space-y-2">
              {uren.map((u, i) => {
                const w = waarschuwing(u, i)
                return (
                  <li key={u.id ?? `nieuw-${i}`}>
                    <div className="grid grid-cols-2 items-center gap-2 rounded-xl border border-line p-2 sm:grid-cols-[128px_minmax(0,1fr)_minmax(0,1fr)_44px] sm:border-0 sm:p-0">
                      <Keuze value={u.weekdag} onChange={(e) => zetUur(i, { weekdag: Number(e.target.value) })} aria-label={`Dag van lesuur ${i + 1}`}>
                        {[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{DAGEN[d][0].toUpperCase() + DAGEN[d].slice(1)}</option>)}
                      </Keuze>
                      <Keuze value={u.lesuur} onChange={(e) => zetUur(i, { lesuur: Number(e.target.value) })} aria-label={`Lesuur ${i + 1}`}>
                        {lesuren.map((x) => <option key={x} value={x}>{x}e · {LESUREN[x]?.[0]}</option>)}
                      </Keuze>
                      <div className="col-span-2 flex gap-2 sm:contents">
                      <Invoer value={u.lokaal} onChange={(e) => zetUur(i, { lokaal: e.target.value })} placeholder="Lokaal" aria-label={`Lokaal van lesuur ${i + 1}`} />
                      <button type="button" onClick={() => setUren(uren.filter((_, j) => j !== i))} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-rood-soft hover:text-rood" aria-label={`${DAG_KORT[u.weekdag]} ${u.lesuur}e uur weghalen`}><Trash2 className="size-4" /></button>
                      </div>
                    </div>
                    {w && <p className={cn('mt-1 text-xs', w.fout ? 'text-rood' : 'text-oranje')}>{w.tekst}</p>}
                  </li>
                )
              })}
            </ul>
            <p className="mt-2 text-xs text-muted">{directie ? 'Voor één lesuur andere leerkrachten kiezen of een wijziging voor één dag doe je bij Lessenrooster.' : 'Een wijziging voor één dag (bv. afwezig) vraag je aan de directie.'}</p>
          </section>
        </div>
      </Venster>
      <Venster open={wis} sluit={() => setWis(false)} titel={`${vak.naam} uit ${klas?.naam} halen?`}
        voet={<><Knop variant="rand" onClick={() => setWis(false)}>Annuleren</Knop><Knop variant="gevaar" onClick={haalWeg} bezig={bezig}>Uit de klas halen</Knop></>}>
        <p>{vak.naam} verdwijnt uit {klas?.naam}: de lesuren in het rooster, en ook de taken, toetsen, punten, mappen en bestanden van dit vak in deze klas. Dit kan niet ongedaan worden.</p>
        {andereKlassen > 0 && <p className="mt-2 text-sm text-muted">In de andere klassen blijft {vak.naam} gewoon bestaan.</p>}
      </Venster>
    </>
  )
}

