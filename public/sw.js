/* Krijt – service worker voor pushmeldingen (geen caching: de app blijft altijd up-to-date) */
const BASIS = self.registration.scope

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

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const pad = (e.notification.data && e.notification.data.url) || '/'
  const doel = new URL(pad.replace(/^\//, ''), BASIS)
  doel.searchParams.set('open', '1') // de app opent dan meteen deze pagina (niet Vandaag)
  e.waitUntil((async () => {
    const vensters = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const v of vensters) {
      if (v.url.startsWith(BASIS)) {
        await v.focus()
        try { await v.navigate(doel.href) } catch { /* oudere browsers */ }
        return
      }
    }
    await self.clients.openWindow(doel.href)
  })())
})
