/* Krijt – service worker voor pushmeldingen (geen caching van de app: die blijft altijd up-to-date) */
const BASIS = self.registration.scope
const DOEL = BASIS + '__doel'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { titel: 'Krijt', tekst: e.data ? e.data.text() : '' } }
  const url = d.url || '/'
  e.waitUntil(self.registration.showNotification(d.titel || 'Krijt', {
    body: d.tekst || '',
    icon: BASIS + 'icon-192.png',
    badge: BASIS + 'icon-192.png',
    tag: (d.soort || 'krijt') + ':' + url,
    data: { url },
  }))
})

// Tik op een melding → open Krijt op die plaats
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const pad = (e.notification.data && e.notification.data.url) || '/'
  const doel = new URL(pad.replace(/^\//, ''), BASIS)
  doel.searchParams.set('open', '1')
  e.waitUntil((async () => {
    // Doel klaarleggen: de app kijkt hier bij het openen of terugkomen (werkt ook als iOS de app opnieuw start)
    try { const c = await caches.open('krijt-melding'); await c.put(DOEL, new Response(JSON.stringify({ pad, t: Date.now() }), { headers: { 'Content-Type': 'application/json' } })) } catch { /* */ }
    const vensters = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const venster = vensters.find((v) => v.url.startsWith(BASIS))
    if (venster) {
      try { await venster.focus() } catch { /* */ }
      // Op meerdere manieren laten weten (iOS levert niet altijd elk bericht af)
      venster.postMessage({ krijtNaar: pad })
      try { const k = new BroadcastChannel('krijt-melding'); k.postMessage({ krijtNaar: pad }); k.close() } catch { /* */ }
      return
    }
    await self.clients.openWindow(doel.href)
  })())
})
