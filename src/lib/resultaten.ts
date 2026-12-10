import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { check, supabase } from './supabase'
import type { Afwezigheid, Evaluatie, Rapportperiode } from './types'
import { ISO_WEEKDAG, plusDagen, vandaag } from './utils'

/* ───────── Rapportperiodes ───────── */
export function useRapportperiodes() {
  return useQuery({
    queryKey: ['rapportperiodes'],
    staleTime: 5 * 60_000,
    queryFn: async () => check(await supabase.from('rapportperiodes').select('*').order('schooljaar').order('volgorde').order('van')) as Rapportperiode[],
  })
}
export function useRapportOpen() {
  return useQuery({
    queryKey: ['rapport_open'],
    queryFn: async () => check(await supabase.from('rapport_open').select('periode_id,klas_id,geopend_op')) as { periode_id: string; klas_id: string; geopend_op: string }[],
  })
}
/** De periode waar we nu in zitten (bij overlap: de ruimste, bv. "Semester 1" i.p.v. "tussentijds" als dat voorbij is). */
export function huidigePeriode(periodes: Rapportperiode[]) {
  const nu = vandaag()
  const lopend = periodes.filter((p) => p.van <= nu && nu <= p.tot)
  return lopend.sort((a, b) => a.tot.localeCompare(b.tot))[0] ?? [...periodes].filter((p) => p.van <= nu).sort((a, b) => b.tot.localeCompare(a.tot))[0] ?? periodes[0]
}
export const inPeriode = (datum: string, p?: Rapportperiode | null) => !p || (p.van <= datum && datum <= p.tot)

/* ───────── Berekeningen ───────── */
/** Percentage over een reeks evaluaties: som van de scores / som van de maxima. */
function pctVan(evals: Evaluatie[], leerlingId: string) {
  let s = 0, m = 0
  for (const e of evals) {
    const x = e.scores.find((y) => y.leerling_id === leerlingId)?.score
    if (x != null) { s += x; m += e.max_score }
  }
  return m ? (s / m) * 100 : null
}
/** DW telt mee voor dw_gewicht (standaard 40%), PW voor de rest (60%). Is er maar één van beide, dan telt die volledig. */
export function combineer(dw: number | null, pw: number | null, dwGewicht = 40) {
  if (dw == null) return pw
  if (pw == null) return dw
  return (dw * dwGewicht + pw * (100 - dwGewicht)) / 100
}
export interface VakResultaat { dw: number | null; pw: number | null; totaal: number | null; aantal: number }
/** Resultaat van één leerling voor één vak in een periode (of over alles als er geen periode is). */
export function vakResultaat(evals: Evaluatie[], leerlingId: string, periode?: Rapportperiode | null): VakResultaat {
  const hier = evals.filter((e) => inPeriode(e.datum, periode))
  const dw = pctVan(hier.filter((e) => (e.soort ?? 'DW') === 'DW'), leerlingId)
  const pw = pctVan(hier.filter((e) => e.soort === 'PW'), leerlingId)
  const metPw = periode ? periode.met_pw : pw != null
  return { dw, pw: metPw ? pw : null, totaal: metPw ? combineer(dw, pw, periode?.dw_gewicht ?? 40) : dw, aantal: hier.filter((e) => e.scores.some((s) => s.leerling_id === leerlingId && s.score != null)).length }
}
/** Jaartotaal: gemiddelde van de semestertotalen (periodes met PW) van hetzelfde schooljaar tot en met deze periode. */
export function jaarResultaat(evals: Evaluatie[], leerlingId: string, periode: Rapportperiode, periodes: Rapportperiode[]) {
  const semesters = periodes.filter((p) => p.schooljaar === periode.schooljaar && p.met_pw && p.volgorde <= periode.volgorde)
  const t = semesters.map((p) => vakResultaat(evals, leerlingId, p).totaal).filter((x): x is number => x != null)
  return t.length ? t.reduce((a, b) => a + b, 0) / t.length : null
}
/** Percentages tonen we als natuurlijk getal. */
export const procent = (p: number | null | undefined) => (p == null ? '–' : String(Math.round(p)))

/* ───────── Afwezigheden ───────── */
export function useAfwezigheden(van: string, tot: string, leerlingIds?: string[]) {
  return useQuery({
    queryKey: ['afwezigheden', van, tot, leerlingIds?.length ?? 'alle', leerlingIds?.[0]],
    enabled: !leerlingIds || leerlingIds.length > 0,
    queryFn: async () => {
      let q = supabase.from('afwezigheden').select('*').gte('datum', van).lte('datum', tot).order('datum').order('lesuur', { nullsFirst: true })
      if (leerlingIds) q = q.in('leerling_id', leerlingIds)
      return check(await q) as Afwezigheid[]
    },
  })
}
export const REDEN: Record<string, string> = { ziek: 'Ziek', doktersattest: 'Doktersattest', familiaal: 'Familiale reden', andere: 'Andere reden' }
export const STATUS_AFW: Record<string, string> = { gemeld: 'Nog te wettigen', gewettigd: 'Gewettigd', ongewettigd: 'Ongewettigd' }

/** Halve dagen: lesuur 1–4 is voormiddag, de rest namiddag; woensdag enkel voormiddag.
 *  Per halve dag telt de sterkste status: doktersattest > gewettigd > ongewettigd > nog te wettigen. */
const half = (uur: number) => (uur <= 4 ? 'vm' : 'nm')
const RANG = { doktersattest: 4, gewettigd: 3, ongewettigd: 2, teWettigen: 1 } as const
type Soort = keyof typeof RANG
const soortVan = (a: Afwezigheid): Soort => (a.reden === 'doktersattest' && a.status !== 'ongewettigd' ? 'doktersattest' : a.status === 'gewettigd' ? 'gewettigd' : a.status === 'ongewettigd' ? 'ongewettigd' : 'teWettigen')
export function telAfwezig(lijst: Afwezigheid[], leerlingId: string, van: string, tot: string) {
  const mijn = lijst.filter((a) => a.leerling_id === leerlingId && a.datum >= van && a.datum <= tot)
  const dagen = new Map<string, Soort>()
  const zet = (k: string, s: Soort) => { const o = dagen.get(k); if (!o || RANG[s] > RANG[o]) dagen.set(k, s) }
  for (const a of mijn.filter((x) => x.soort === 'afwezig')) {
    const s = soortVan(a)
    if (a.lesuur == null) { zet(`${a.datum}vm`, s); if (ISO_WEEKDAG(a.datum) !== 3) zet(`${a.datum}nm`, s) }
    else zet(a.datum + half(a.lesuur), s)
  }
  const tel = (s: Soort) => [...dagen.values()].filter((x) => x === s).length
  return { doktersattest: tel('doktersattest'), gewettigd: tel('gewettigd'), ongewettigd: tel('ongewettigd'), teWettigen: tel('teWettigen'), teLaat: mijn.filter((a) => a.soort === 'te_laat').length }
}
/** Schooldagen (ma–vr) tussen twee data. */
export function schooldagen(van: string, tot: string) {
  const uit: string[] = []
  for (let d = van; d <= tot && uit.length < 60; d = plusDagen(d, 1)) if (ISO_WEEKDAG(d) <= 5) uit.push(d)
  return uit
}

/* ───────── Live ───────── */
let teller = 0
/** Ververst de gegeven queries zodra er in een van de tabellen iets verandert (RLS blijft gelden). */
export function useLive(tabellen: string[], sleutels: string[]) {
  const qc = useQueryClient()
  const t = tabellen.join(','), k = sleutels.join(',')
  useEffect(() => {
    let wacht: ReturnType<typeof setTimeout> | undefined
    const ververs = () => {
      clearTimeout(wacht)
      wacht = setTimeout(() => k.split(',').forEach((s) => qc.invalidateQueries({ queryKey: [s] })), 400)
    }
    let ch = supabase.channel(`live-${t}-${++teller}`)
    for (const tabel of t.split(',')) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: tabel }, ververs)
    ch.subscribe()
    return () => { clearTimeout(wacht); supabase.removeChannel(ch) }
  }, [t, k, qc])
}
