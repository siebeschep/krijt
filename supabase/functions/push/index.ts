// Krijt – pushmeldingen versturen (Web Push met VAPID).
// Wordt gewekt door de databank (pg_net, met gedeeld geheim) of door de app ('sleutel', 'test').
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

type Config = { geheim: string; publiek: string | null; prive: string | null }
let cache: Config | null = null
async function config(): Promise<Config> {
  if (cache?.publiek) return cache
  const { data, error } = await db.rpc('push_config')
  if (error || !data) throw new Error('Geen pushinstellingen')
  let c = data as Config
  if (!c.publiek || !c.prive) {
    // Eerste keer: sleutels maken en bewaren (de geheime sleutel verlaat de server nooit)
    const k = webpush.generateVAPIDKeys()
    await db.rpc('push_zet_sleutels', { p_publiek: k.publicKey, p_prive: k.privateKey })
    c = (await db.rpc('push_config')).data as Config
  }
  webpush.setVapidDetails('https://siebeschep.github.io/krijt/', c.publiek!, c.prive!)
  cache = c
  return c
}

type Abonnement = { id: string; endpoint: string; p256dh: string; auth: string }
async function stuur(subs: Abonnement[], bericht: { titel: string; tekst?: string | null; url?: string | null; soort: string }) {
  let ok = 0, weg = 0, fout = 0
  let reden = ''
  await Promise.all(subs.map(async (s) => {
    try {
      // Geen 'topic' (vervangt eerdere meldingen) en gewone urgentie: zo aanvaardt elke pushdienst het (ook Apple)
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ titel: bericht.titel, tekst: bericht.tekst ?? '', url: bericht.url ?? '/', soort: bericht.soort }),
        { TTL: 60 * 60 * 24 })
      ok++
    } catch (e) {
      const f = e as { statusCode?: number; body?: string; message?: string }
      if (f.statusCode === 404 || f.statusCode === 410) { await db.from('push_abonnementen').delete().eq('id', s.id); weg++ }
      else { fout++; reden ||= `${f.statusCode ?? ''} ${(f.body ?? f.message ?? '').slice(0, 120)}`.trim() }
    }
  }))
  return { ok, weg, fout, reden }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ fout: 'Enkel POST' }, 405)
  try {
    const body = await req.json().catch(() => ({})) as { actie?: string; id?: number }
    const cfg = await config()

    if (body.actie === 'sleutel') return json({ publiek: cfg.publiek })

    if (body.actie === 'test') {
      const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
      const { data: { user } } = await db.auth.getUser(token)
      if (!user) return json({ fout: 'Niet aangemeld' }, 401)
      const { data: subs } = await db.from('push_abonnementen').select('id,endpoint,p256dh,auth').eq('profiel_id', user.id)
      if (!subs?.length) return json({ fout: 'Geen toestel aangemeld' }, 404)
      return json(await stuur(subs, { titel: 'Krijt', tekst: 'Meldingen staan aan. Zo zie je ze voortaan.', url: '/', soort: 'test' }))
    }

    // Vanuit de databank
    if (req.headers.get('x-krijt-geheim') !== cfg.geheim || typeof body.id !== 'number') return json({ fout: 'Geen toegang' }, 401)
    const { data: rij } = await db.from('meldingen_wachtrij').update({ verstuurd_op: new Date().toISOString() })
      .eq('id', body.id).is('verstuurd_op', null).select('*').maybeSingle()
    if (!rij) return json({ ok: 0, reden: 'al verstuurd of niet gevonden' })
    const { data: subs } = await db.from('push_abonnementen').select('id,endpoint,p256dh,auth').in('profiel_id', rij.ontvangers)
    const uit = await stuur(subs ?? [], rij)
    await db.from('meldingen_wachtrij').update({ resultaat: `${uit.ok} ok, ${uit.weg} weg, ${uit.fout} fout${uit.reden ? ` (${uit.reden})` : ''}` }).eq('id', rij.id)
    // Oude wachtrij opruimen
    await db.from('meldingen_wachtrij').delete().lt('created_at', new Date(Date.now() - 14 * 864e5).toISOString())
    return json(uit)
  } catch (e) {
    return json({ fout: (e as Error).message }, 500)
  }
})
