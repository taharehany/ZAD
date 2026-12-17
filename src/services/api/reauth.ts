import { adapter, finishGoogleLogin } from './index'
import { ApiError } from '../storage/adapter'

const relayKey = 'zad-login-relay'
type Callback = { ticket: string } | { code: string | null; state: string }

// The verifier and private drafts stay in the initiating tab. Only the one-use
// callback crosses a fresh same-origin channel. Do not relay a session token.
export function relayCallback(callback: Callback) {
  const name = sessionStorage.getItem(relayKey)
  if (!name) return false
  sessionStorage.removeItem(relayKey)
  const channel = new BroadcastChannel(name)
  channel.postMessage(callback)
  channel.close()
  return true
}

export async function renewSession() {
  if (!('BroadcastChannel' in window)) throw new ApiError('AUTH', 'هذا المتصفح لا يدعم استعادة الجلسة في تبويب آخر.')
  const popup = window.open('about:blank', '_blank')
  if (!popup) throw new ApiError('AUTH', 'اسمح بفتح نافذة تسجيل الدخول، ثم أعد المحاولة.')
  const channel = new BroadcastChannel(crypto.randomUUID())
  let timeout: number | undefined
  let check: number | undefined
  try {
    popup.opener = null
    popup.sessionStorage.setItem(relayKey, channel.name)
    await adapter.beginLogin('', url => popup.location.replace(url))
    const callback = await new Promise<Callback>((resolve, reject) => {
      const stop = () => reject(new ApiError('AUTH', 'لم يكتمل تسجيل الدخول. أعد المحاولة من هنا.'))
      timeout = window.setTimeout(stop, 5 * 60_000)
      check = window.setInterval(() => { if (popup.closed) stop() }, 1000)
      channel.onmessage = event => resolve(event.data)
    })
    if ('ticket' in callback) await adapter.finishLogin(callback.ticket)
    else await finishGoogleLogin(callback.code, callback.state)
  } finally {
    channel.close()
    window.clearTimeout(timeout)
    window.clearInterval(check)
    popup.close()
  }
}
