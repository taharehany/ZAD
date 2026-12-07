const PREFIX = 'zad-shell:' + self.registration.scope + ':'
const CACHE = PREFIX + /* __CACHE__ */ ''
const FILES = /* __FILES__ */ []
const allowed = new Set(FILES.map(path => new URL(path, self.registration.scope).href))
const index = new URL('index.html', self.registration.scope).href

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...allowed])))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})
self.addEventListener('message', event => {
  if (event.data === 'ACTIVATE') void self.skipWaiting()
})

async function loadShell() {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)
  let response
  try {
    response = await fetch(index, { cache: 'no-cache', signal: controller.signal })
    if (response.ok) return response
  } catch {
    // An installed build can still start when the connection is unavailable.
  } finally { clearTimeout(timeout) }
  const cache = await caches.open(CACHE)
  return await cache.match(index) ?? response ?? Response.error()
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  const scope = new URL(self.registration.scope)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  if (request.mode === 'navigate' && [scope.pathname, new URL(index).pathname].includes(url.pathname)) {
    event.respondWith(loadShell())
  } else if (allowed.has(url.href)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(request)).then(response => response ?? fetch(request)))
  }
})
