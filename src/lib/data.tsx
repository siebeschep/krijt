import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { check, supabase } from './supabase'
import { klasVolgorde, volleNaam, zetLesuren, zetPauzes } from './utils'
import type {
  AgendaItem, Evaluatie, InboxRij, ItemStatus, Klas, Leerkracht, Lesgroep, Lesuur, Materiaal, Prikbordpost, Profiel, Rol, RoosterSlot,
  Lesonderwerp, Roosterwijziging, Studiesessie, Vak, Map as MapT, Activiteit, Examenperiode, Vakantie } from './types'

/* ───────── Sessie ───────── */
const SessieCtx = createContext<Session | null | undefined>(undefined)
export function SessieProvider({ children }: { children: ReactNode }) {
  const [sessie, setSessie] = useState<Session | null | undefined>(undefined)
  const qc = useQueryClient()
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessie(data.session))
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      setSessie(s)
      if (e === 'SIGNED_OUT') qc.clear()
    })
    return () => data.subscription.unsubscribe()
  }, [qc])
  return <SessieCtx.Provider value={sessie}>{children}</SessieCtx.Provider>
}
export const useSessie = () => useContext(SessieCtx)

/* ───────── Basisdata: klassen, vakken, lesgroepen, rooster, mensen ───────── */
export interface Basis {
  klassen: Klas[]
  vakken: Vak[]
  lesgroepen: Lesgroep[]
  rooster: RoosterSlot[]
  lesuren: Lesuur[]
  pauzes: { na_lesuur: number; naam: string }[]
  profielen: Profiel[]
  klas: Map<string, Klas>
  vak: Map<string, Vak>
  lesgroep: Map<string, Lesgroep>
  profiel: Map<string, Profiel>
  /** vak van een lesgroep */
  vakVan: (lesgroepId: string) => Vak | undefined
  leerkrachten: Leerkracht[]
  leerkracht: Map<string, Leerkracht>
  /** leerkracht-ids per lesgroep (geldt voor alle uren van dat vak) */
  lesgroepLk: Map<string, string[]>
  /** afwijkende leerkracht-ids per lesuur van het weekrooster */
  slotLk: Map<string, string[]>
  lkVanLesgroep: (lesgroepId: string) => Leerkracht[]
  /** leerkrachten van één lesuur: afwijkend als ingesteld, anders die van het vak */
  lkVanSlot: (slot: RoosterSlot) => Leerkracht[]
  /** geeft dit account les in deze lesgroep (per vak of voor minstens één lesuur)? */
  geeftLes: (lesgroepId: string, profielId: string) => boolean
  mijnLk: (profielId: string) => Leerkracht | undefined
  /** klastitularissen (leerkracht-ids) per klas */
  titularissen: Map<string, string[]>
  /** vakanties en vrije dagen */
  vakanties: Vakantie[]
  /** naam van de vakantie als er die hele dag geen les is (of undefined) */
  vakantieOp: (datum: string) => string | undefined
  /** vakantie of vrije dag die op deze dag pas vanaf een lesuur begint (enkel de eerste dag) */
  vakantieVanaf: (datum: string) => { naam: string; lesuur: number } | undefined
  /** naam (met 'vanaf 5e uur' als de dag maar deels vrij is) om in de agenda te tonen */
  vakantieLabel: (datum: string) => string | undefined
  /** activiteiten voor een deel van de school (wat deze gebruiker mag zien) */
  activiteiten: Activiteit[]
  /** examenperiodes (leerlingen en ouders zien enkel de gepubliceerde) */
  examenperiodes: Examenperiode[]
  /** examenperiode met verborgen lessen op die dag (leerlingen en ouders zien enkel bekendgemaakte) */
  examenOp: (datum: string) => Examenperiode | undefined
}

/** Waarom er op deze dag geen les is (weekend, vakantie of vrije dag, examens zonder lessen), of undefined als het een gewone lesdag is. */
export function geenLesdag(basis: Pick<Basis, 'vakantieOp' | 'vakantieVanaf' | 'examenOp'>, d: string, metExamens = true, lesuur?: number | null): string | undefined {
  if (!d) return 'Kies een dag.'
  const wd = new Date(d + 'T00:00').getDay()
  if (wd === 0 || wd === 6) return 'Dat is een weekend. Kies een schooldag.'
  const vrij = basis.vakantieOp(d)
  if (vrij) return `Dan is er geen les (${vrij}). Kies een andere dag.`
  const deels = basis.vakantieVanaf(d)
  if (deels && lesuur && lesuur >= deels.lesuur) return `Vanaf het ${deels.lesuur}e uur is er geen les (${deels.naam}). Kies een vroeger uur of een andere dag.`
  const ex = metExamens ? basis.examenOp(d) : undefined
  if (ex) return `Dan zijn er examens (${ex.naam}) en geen gewone lessen. Kies een andere dag.`
  return undefined
}
export const lkNaam = (k?: Leerkracht | null) => (k ? volleNaam(k.voornaam, k.achternaam) : '')
export const lkNamen = (l: Leerkracht[], leeg = 'Geen leerkracht') => (l.length ? l.map(lkNaam).join(', ') : leeg)

/** Heel donkere vakkleuren (bv. zwart voor Frans) worden lichter in donkere modus, zodat ze leesbaar blijven. */
function leesbareKleur(v: Vak): Vak {
  const echt = v.kleur
  const m = /^#?([0-9a-f]{6})$/i.exec(echt)
  if (!m) return { ...v, kleur_echt: echt }
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16))
  const lum = (c: number) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }
  const L = 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b)
  if (L >= 0.06) return { ...v, kleur_echt: echt }
  const licht = '#' + [r, g, b].map((c) => Math.round(c + (255 - c) * 0.58).toString(16).padStart(2, '0')).join('')
  const uit = { ...v, kleur_echt: echt }
  Object.defineProperty(uit, 'kleur', { enumerable: true, get: () => (typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? licht : echt) })
  return uit
}

export function useBasis(enabled = true) {
  return useQuery({
    queryKey: ['basis'],
    enabled,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<Basis> => {
      const [k, v, l, r, p, u, lk, lglk, rlk, pz, kt, vk, ac, ep] = await Promise.all([
        supabase.from('klassen').select('*').order('naam'),
        supabase.from('vakken').select('*').order('naam'),
        supabase.from('lesgroepen').select('*'),
        supabase.from('rooster').select('*'),
        supabase.from('profielen').select('id,voornaam,achternaam,rol,klas_id,kleur,studie_voorkeur').order('achternaam').order('voornaam'),
        supabase.from('lesuren').select('*').order('nummer'),
        supabase.from('leerkrachten').select('id,voornaam,achternaam,profiel_id').order('achternaam').order('voornaam'),
        supabase.from('lesgroep_leerkrachten').select('lesgroep_id,leerkracht_id'),
        supabase.from('rooster_leerkrachten').select('rooster_id,leerkracht_id'),
        supabase.from('pauzes').select('na_lesuur,naam').order('na_lesuur'),
        supabase.from('klastitularissen').select('klas_id,leerkracht_id'),
        supabase.from('vakanties').select('id,naam,van,tot,vanaf_lesuur').order('van'),
        supabase.from('activiteiten').select('*').order('van'),
        supabase.from('examenperiodes').select('*').order('van'),
      ])
      const examenperiodes = (ep.error ? [] : ep.data) as Examenperiode[]
      const activiteiten = (ac.error ? [] : ac.data) as Activiteit[]
      const vakanties = (vk.error ? [] : vk.data) as Vakantie[]
      const deels = (x: Vakantie, d: string) => d === x.van && (x.vanaf_lesuur ?? 1) > 1
      const vakantieOp = (d: string) => vakanties.find((x) => x.van <= d && d <= x.tot && !deels(x, d))?.naam
      const vakantieVanaf = (d: string) => { const x = vakanties.find((v) => deels(v, d)); return x ? { naam: x.naam, lesuur: x.vanaf_lesuur! } : undefined }
      const titularissen = new Map<string, string[]>()
      for (const x of (kt.error ? [] : kt.data) as { klas_id: string; leerkracht_id: string }[]) titularissen.set(x.klas_id, [...(titularissen.get(x.klas_id) ?? []), x.leerkracht_id])
      const leerkrachten = (lk.error ? [] : lk.data) as Leerkracht[]
      const leerkracht = new Map(leerkrachten.map((x) => [x.id, x]))
      const lesgroepLk = new Map<string, string[]>()
      for (const x of (lglk.error ? [] : lglk.data) as { lesgroep_id: string; leerkracht_id: string }[]) lesgroepLk.set(x.lesgroep_id, [...(lesgroepLk.get(x.lesgroep_id) ?? []), x.leerkracht_id])
      const slotLk = new Map<string, string[]>()
      for (const x of (rlk.error ? [] : rlk.data) as { rooster_id: string; leerkracht_id: string }[]) slotLk.set(x.rooster_id, [...(slotLk.get(x.rooster_id) ?? []), x.leerkracht_id])
      const naarLk = (ids: string[] = []) => ids.map((i) => leerkracht.get(i)).filter(Boolean).sort((a, b) => lkNaam(a).localeCompare(lkNaam(b))) as Leerkracht[]
      const lesuren = ((u.error ? [] : u.data) as Lesuur[]).map((x) => ({ ...x, begin: x.begin.slice(0, 5), einde: x.einde.slice(0, 5) }))
      zetLesuren(lesuren)
      const pauzes = (pz.error ? null : pz.data) as { na_lesuur: number; naam: string }[] | null
      zetPauzes(pauzes)
      const klassen = (check(k) as Klas[]).sort((a, b) => klasVolgorde(a.naam, b.naam))
      const vakken = (check(v) as Vak[]).map(leesbareKleur)
      const lesgroepen = check(l) as Lesgroep[]
      const rooster = check(r) as RoosterSlot[]
      const profielen = check(p) as Profiel[]
      const vak = new Map(vakken.map((x) => [x.id, x]))
      const lesgroep = new Map(lesgroepen.map((x) => [x.id, x]))
      return {
        klassen, vakken, lesgroepen, rooster, lesuren, pauzes: pauzes ?? [], profielen, vak, lesgroep,
        klas: new Map(klassen.map((x) => [x.id, x])),
        profiel: new Map(profielen.map((x) => [x.id, x])),
        vakVan: (id) => vak.get(lesgroep.get(id)?.vak_id ?? ''),
        leerkrachten, leerkracht, lesgroepLk, slotLk,
        lkVanLesgroep: (id) => naarLk(lesgroepLk.get(id)),
        lkVanSlot: (s) => naarLk(slotLk.get(s.id)?.length ? slotLk.get(s.id) : lesgroepLk.get(s.lesgroep_id)),
        geeftLes: (lg, pid) => {
          const mijn = leerkrachten.find((x) => x.profiel_id === pid)
          if (!mijn) return false
          if (lesgroepLk.get(lg)?.includes(mijn.id)) return true
          return rooster.some((s) => s.lesgroep_id === lg && slotLk.get(s.id)?.includes(mijn.id))
        },
        mijnLk: (pid) => leerkrachten.find((x) => x.profiel_id === pid),
        titularissen,
        vakanties,
        vakantieOp, vakantieVanaf,
        vakantieLabel: (d) => vakantieOp(d) ?? (vakantieVanaf(d) ? `${vakantieVanaf(d)!.naam} · vanaf ${vakantieVanaf(d)!.lesuur}e uur` : undefined),
        activiteiten,
        examenperiodes,
        examenOp: (d) => examenperiodes.find((x) => x.lessen_verbergen && x.van <= d && d <= x.tot),
      }
    },
  })
}

/* ───────── Wie ben ik, en wiens gegevens tonen we? ───────── */
export interface Mij {
  ik: Profiel
  rol: Rol
  basis: Basis
  /** Leerling wiens agenda/punten getoond worden: de leerling zelf of het gekozen kind. */
  doel: Profiel | null
  kinderen: Profiel[]
  kiesKind: (id: string) => void
  /** Lesgroepen die voor deze gebruiker relevant zijn. */
  lesgroepIds: string[]
  /** Mag lesinhoud beheren (leerkracht of directie). */
  beheert: boolean
}
const MijCtx = createContext<Mij | null>(null)
export const useMij = () => {
  const m = useContext(MijCtx)
  if (!m) throw new Error('useMij buiten MijProvider')
  return m
}

export function MijProvider({ uid, children, laden, geenProfiel, alsBeheer }: {
  uid: string; children: ReactNode; laden: ReactNode; geenProfiel: ReactNode
  /** In de beheer-app: alles tonen zoals voor de directie (wat je mag aanpassen, bepaalt de databank) */
  alsBeheer?: boolean
}) {
  const basis = useBasis()
  const qc = useQueryClient()
  const ik = basis.data?.profiel.get(uid)
  const kids = useQuery({
    queryKey: ['kinderen', uid],
    enabled: ik?.rol === 'ouder',
    queryFn: async () => check(await supabase.from('ouder_kind').select('kind_id').eq('ouder_id', uid)).map((r) => r.kind_id as string),
  })
  const [kindId, setKindId] = useState<string | null>(() => {
    try { return localStorage.getItem('krijt-kind') } catch { return null }
  })

  // Live: nieuwe berichten
  useEffect(() => {
    const ch = supabase
      .channel('inbox-' + uid)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ontvangers', filter: `ontvanger_id=eq.${uid}` }, () => {
        qc.invalidateQueries({ queryKey: ['inbox'] })
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [uid, qc])

  const waarde = useMemo<Mij | null>(() => {
    const b = basis.data
    if (!b || !ik) return null
    const kinderen = (kids.data ?? []).map((id) => b.profiel.get(id)).filter(Boolean) as Profiel[]
    let doel: Profiel | null = null
    if (ik.rol === 'leerling') doel = ik
    if (ik.rol === 'ouder') doel = kinderen.find((k) => k.id === kindId) ?? kinderen[0] ?? null
    let lesgroepIds: string[] = []
    if (alsBeheer) return {
      ik, rol: 'admin' as Rol, basis: b, doel: null, kinderen: [], lesgroepIds: b.lesgroepen.map((l) => l.id), beheert: true, kiesKind: () => {},
    }
    if (doel) lesgroepIds = b.lesgroepen.filter((l) => l.klas_id === doel!.klas_id).map((l) => l.id)
    else if (ik.rol === 'leerkracht') lesgroepIds = b.lesgroepen.filter((l) => b.geeftLes(l.id, ik.id)).map((l) => l.id)
    else if (ik.rol === 'admin') lesgroepIds = b.lesgroepen.map((l) => l.id)
    return {
      ik, rol: ik.rol, basis: b, doel, kinderen, lesgroepIds,
      beheert: ik.rol === 'leerkracht' || ik.rol === 'admin',
      kiesKind: (id) => {
        setKindId(id)
        try { localStorage.setItem('krijt-kind', id) } catch { /* geen opslag */ }
      },
    }
  }, [basis.data, ik, kids.data, kindId, alsBeheer])

  if (basis.isError) return <>{geenProfiel}</>
  if (basis.isLoading || (ik?.rol === 'ouder' && kids.isLoading)) return <>{laden}</>
  if (!waarde) return <>{geenProfiel}</>
  return <MijCtx.Provider value={waarde}>{children}</MijCtx.Provider>
}

/* ───────── Roosterwijzigingen ───────── */
export function useWijzigingen(van: string, tot: string) {
  return useQuery({
    queryKey: ['wijzigingen', van, tot],
    queryFn: async () => check(await supabase.from('roosterwijzigingen').select('*').gte('datum', van).lte('datum', tot).order('datum').order('lesuur')) as Roosterwijziging[],
  })
}

/* ───────── Lesonderwerpen ───────── */
export const onderwerpSleutel = (lg: string, datum: string, uur: number) => `${lg}|${datum}|${uur}`
export function useLesonderwerpen(van: string, tot: string) {
  return useQuery({
    queryKey: ['lesonderwerpen', van, tot],
    queryFn: async () => {
      // In stukken van 1000 rijen (zo blijft een overzicht over meerdere weken volledig)
      const alle: Lesonderwerp[] = []
      for (let i = 0; ; i += 1000) {
        const rijen = check(await supabase.from('lesonderwerpen').select('id,lesgroep_id,datum,lesuur,onderwerp').gte('datum', van).lte('datum', tot).order('id').range(i, i + 999)) as Lesonderwerp[]
        alle.push(...rijen)
        if (rijen.length < 1000) break
      }
      return new Map(alle.map((o) => [onderwerpSleutel(o.lesgroep_id, o.datum, o.lesuur), o.onderwerp]))
    },
  })
}
/** Bewaart (of wist, bij lege tekst) het onderwerp van één of meer lessen. */
export async function bewaarOnderwerp(lessen: { lesgroep_id: string; datum: string; lesuur: number }[], tekst: string) {
  const t = tekst.trim()
  for (const l of lessen) {
    if (t) check(await supabase.from('lesonderwerpen').upsert({ ...l, onderwerp: t, updated_at: new Date().toISOString() }, { onConflict: 'lesgroep_id,datum,lesuur' }))
    else check(await supabase.from('lesonderwerpen').delete().eq('lesgroep_id', l.lesgroep_id).eq('datum', l.datum).eq('lesuur', l.lesuur))
  }
}

/* ───────── Agenda ───────── */
export function useItems(van: string, tot: string, lesgroepIds: string[]) {
  const basis = useBasis()
  const examenOp = basis.data?.examenOp
  return useQuery({
    queryKey: ['items', van, tot, lesgroepIds.length, lesgroepIds[0]],
    enabled: lesgroepIds.length > 0,
    queryFn: async () =>
      check(
        await supabase.from('agenda_items').select('*').in('lesgroep_id', lesgroepIds)
          .gte('datum', van).lte('datum', tot).order('datum').order('lesuur', { nullsFirst: true }),
      ) as AgendaItem[],
    // Tijdens de examens zijn er geen taken of toetsen in de agenda (de examens komen in de plaats)
    select: (lijst) => (examenOp ? lijst.filter((i) => !examenOp(i.datum)) : lijst),
  })
}

export function useStatus(leerlingId?: string | null) {
  return useQuery({
    queryKey: ['status', leerlingId],
    enabled: !!leerlingId,
    queryFn: async () => {
      const rows = check(await supabase.from('item_status').select('item_id,leerling_id,klaar').eq('leerling_id', leerlingId!)) as ItemStatus[]
      return new Set(rows.filter((r) => r.klaar).map((r) => r.item_id))
    },
  })
}

export function useZetKlaar(leerlingId?: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ itemId, klaar }: { itemId: string; klaar: boolean }) => {
      if (klaar) check(await supabase.from('item_status').upsert({ item_id: itemId, leerling_id: leerlingId, klaar: true }))
      else check(await supabase.from('item_status').delete().eq('item_id', itemId).eq('leerling_id', leerlingId!))
    },
    onMutate: async ({ itemId, klaar }) => {
      await qc.cancelQueries({ queryKey: ['status', leerlingId] })
      const vorig = qc.getQueryData<Set<string>>(['status', leerlingId])
      const nieuw = new Set(vorig)
      if (klaar) nieuw.add(itemId)
      else nieuw.delete(itemId)
      qc.setQueryData(['status', leerlingId], nieuw)
      return { vorig }
    },
    onError: (_e, _v, ctx) => qc.setQueryData(['status', leerlingId], ctx?.vorig),
    onSettled: () => qc.invalidateQueries({ queryKey: ['status', leerlingId] }),
  })
}

/* ───────── Punten ───────── */
export function useEvaluaties(lesgroepIds: string[], sleutel = 'alle') {
  return useQuery({
    queryKey: ['evaluaties', sleutel, lesgroepIds.length, lesgroepIds[0]],
    enabled: lesgroepIds.length > 0,
    queryFn: async () =>
      check(
        await supabase.from('evaluaties').select('*, scores(evaluatie_id,leerling_id,score,opmerking)')
          .in('lesgroep_id', lesgroepIds).order('datum', { ascending: false }),
      ) as Evaluatie[],
  })
}

/* ───────── Berichten ───────── */
export function useInbox() {
  const { ik } = useMij()
  return useQuery({
    queryKey: ['inbox', ik.id],
    queryFn: async () =>
      check(
        await supabase.from('ontvangers')
          .select('bericht_id,gelezen_op,gearchiveerd,bericht:berichten(*)')
          .eq('ontvanger_id', ik.id),
      ) as unknown as InboxRij[],
    select: (rows) => [...rows].filter((r) => r.bericht).sort((a, b) => b.bericht.created_at.localeCompare(a.bericht.created_at)),
    refetchInterval: 60_000,
  })
}
export function useOngelezen() {
  const inbox = useInbox()
  return (inbox.data ?? []).filter((r) => !r.gelezen_op && !r.gearchiveerd).length
}

/* ───────── Prikbord, materiaal, planner ───────── */
export function usePrikbord() {
  return useQuery({
    queryKey: ['prikbord'],
    queryFn: async () =>
      check(await supabase.from('prikbord').select('*').order('vastgepind', { ascending: false }).order('created_at', { ascending: false })) as Prikbordpost[],
  })
}

/** Mappen en materiaal van een vak in één klas, inclusief mappen die een leerkracht vanuit een andere klas deelde. */
export type VakMap = MapT & { gedeeld?: boolean; deelMet?: string[] }
async function laadVakMateriaal(lg: string) {
  const eigen = check(await supabase.from('mappen').select('*').eq('lesgroep_id', lg).order('volgorde', { nullsFirst: false }).order('naam')) as MapT[]
  const delen = await supabase.from('map_delen').select('map_id,lesgroep_id').eq('lesgroep_id', lg)
  const inn = (delen.error ? [] : delen.data) as { map_id: string; lesgroep_id: string }[]
  const uit = eigen.length ? await supabase.from('map_delen').select('map_id,lesgroep_id').in('map_id', eigen.map((m) => m.id)) : { data: [], error: null }
  const deelMet = new Map<string, string[]>()
  for (const d of (uit.error ? [] : uit.data) as { map_id: string; lesgroep_id: string }[]) deelMet.set(d.map_id, [...(deelMet.get(d.map_id) ?? []), d.lesgroep_id])
  let gedeeld: VakMap[] = []
  if (inn.length) {
    const wortels = check(await supabase.from('mappen').select('*').in('id', inn.map((d) => d.map_id))) as MapT[]
    const bron = [...new Set(wortels.map((w) => w.lesgroep_id))].filter((x) => x !== lg)
    const alle = bron.length ? check(await supabase.from('mappen').select('*').in('lesgroep_id', bron).order('volgorde', { nullsFirst: false }).order('naam')) as MapT[] : []
    const zicht = new Set(wortels.filter((w) => w.lesgroep_id !== lg).map((w) => w.id))
    for (let veranderd = true; veranderd;) {
      veranderd = false
      for (const m of alle) if (m.ouder_id && zicht.has(m.ouder_id) && !zicht.has(m.id)) { zicht.add(m.id); veranderd = true }
    }
    const wortelIds = new Set(inn.map((d) => d.map_id))
    gedeeld = alle.filter((m) => zicht.has(m.id)).map((m) => (wortelIds.has(m.id) && !(m.ouder_id && zicht.has(m.ouder_id)) ? { ...m, ouder_id: null, gedeeld: true } : m))
  }
  const mappen: VakMap[] = [...eigen.map((m) => ({ ...m, deelMet: deelMet.get(m.id) })), ...gedeeld]
  const eigenMat = check(await supabase.from('materialen').select('*').eq('lesgroep_id', lg).order('volgorde', { nullsFirst: false }).order('titel')) as Materiaal[]
  const gedeeldeIds = gedeeld.map((m) => m.id)
  const andereMat = gedeeldeIds.length ? check(await supabase.from('materialen').select('*').in('map_id', gedeeldeIds).order('volgorde', { nullsFirst: false }).order('titel')) as Materiaal[] : []
  return { mappen, materialen: [...eigenMat, ...andereMat] }
}
export function useMaterialen(lesgroepId?: string) {
  return useQuery({ queryKey: ['vakmateriaal', lesgroepId], enabled: !!lesgroepId, queryFn: () => laadVakMateriaal(lesgroepId!), select: (d) => d.materialen })
}
export function useMappen(lesgroepId?: string) {
  return useQuery({ queryKey: ['vakmateriaal', lesgroepId], enabled: !!lesgroepId, queryFn: () => laadVakMateriaal(lesgroepId!), select: (d) => d.mappen })
}

export function useSessies(leerlingId?: string | null) {
  return useQuery({
    queryKey: ['sessies', leerlingId],
    enabled: !!leerlingId,
    queryFn: async () =>
      // Leermomenten voor een examen krijgen item_id 'ex-<examen>' (zoals de examens in de studieplanner)
      (check(await supabase.from('studiesessies').select('*').eq('leerling_id', leerlingId!).order('datum')) as (Studiesessie & { examen_id?: string | null })[])
        .map((s) => (s.item_id || !s.examen_id ? s : { ...s, item_id: `ex-${s.examen_id}` })),
  })
}
