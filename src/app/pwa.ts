export async function registerUpdates(notify: (apply: () => void) => void) {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return
  const listeners = new AbortController()
  const { signal } = listeners
  try {
    const root = new URL('./', location.href)
    const registration = await navigator.serviceWorker.register(new URL('sw.js', root), { updateViaCache: 'none' })
    const offer = () => {
      if (!registration.waiting || !navigator.serviceWorker.controller) return
      notify(() => {
        if (!registration.waiting) { location.reload(); return }
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { signal, once: true })
        registration.waiting.postMessage('ACTIVATE')
      })
    }
    const watchInstall = () => registration.installing?.addEventListener('statechange', offer, { signal })
    offer()
    watchInstall()
    registration.addEventListener('updatefound', watchInstall, { signal })
    return () => listeners.abort()
  } catch {
    listeners.abort()
    console.warn('تعذّر تجهيز زَاد للعمل دون اتصال.')
  }
}
