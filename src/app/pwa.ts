export async function registerUpdates(notify: (apply: () => void) => void) {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return
  try {
    const root = new URL('./', location.href)
    const registration = await navigator.serviceWorker.register(new URL('sw.js', root))
    const offer = () => notify(() => {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
      registration.waiting?.postMessage('ACTIVATE')
    })
    if (registration.waiting && navigator.serviceWorker.controller) offer()
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', () => {
        if (registration.waiting && navigator.serviceWorker.controller) offer()
      })
    })
  } catch (error) {
    console.warn('ZAD service worker registration failed', error)
  }
}
