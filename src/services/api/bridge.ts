import { ApiError } from '../storage/adapter'

export interface Envelope<T> { success: boolean; data: T; error: string | null; errorCode: string | null; serverTime: string }
const googleOrigin = /^https:\/\/(?:[a-z0-9-]+\.)?(?:googleusercontent\.com|script\.google\.com)$/

export function appsScriptEndpoint(endpoint: string) {
  const url = new URL(endpoint)
  if (url.origin !== 'https://script.google.com' || !/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)) {
    throw new ApiError('CONFIG', 'رابط خدمة زَاد غير صالح.')
  }
  return url
}

export class Bridge {
  private channel?: Promise<{ source: Window; origin: string; nonce: string }>

  constructor(private readonly endpoint: string) {}

  private connect() {
    if (this.channel) return this.channel
    this.channel = new Promise((resolve, reject) => {
      const url = appsScriptEndpoint(this.endpoint)
      const nonce = crypto.randomUUID()
      url.searchParams.set('bridge', nonce)
      url.searchParams.set('origin', location.origin)
      const iframe = document.createElement('iframe')
      iframe.hidden = true
      iframe.title = 'زَاد API'
      const timeout = window.setTimeout(() => {
        window.removeEventListener('message', ready)
        iframe.remove()
        reject(new ApiError('NETWORK', 'تعذّر الاتصال بخدمة زَاد.'))
      }, 15_000)
      function ready(event: MessageEvent) {
        if (!googleOrigin.test(event.origin) || event.data?.zad !== 'ready' || event.data?.nonce !== nonce || !event.source) return
        clearTimeout(timeout)
        window.removeEventListener('message', ready)
        resolve({ source: event.source as Window, origin: event.origin, nonce })
      }
      window.addEventListener('message', ready)
      iframe.src = url.href
      document.body.append(iframe)
    })
    void this.channel.catch(() => { this.channel = undefined })
    return this.channel
  }

  async call<T>(operation: string, payload: unknown, token: string | null): Promise<T> {
    // Admin forms can contain nested Vue proxies. The RPC payload is JSON data.
    const wirePayload: unknown = JSON.parse(JSON.stringify(payload ?? {}))
    const channel = await this.connect()
    const id = crypto.randomUUID()
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        window.removeEventListener('message', receive)
        reject(new ApiError('NETWORK', 'انتهت مهلة الاتصال.'))
      }, 15_000)
      function receive(event: MessageEvent) {
        if (event.source !== channel.source || event.origin !== channel.origin || event.data?.nonce !== channel.nonce || event.data?.id !== id) return
        clearTimeout(timeout)
        window.removeEventListener('message', receive)
        const envelope = event.data.envelope as Envelope<T>
        if (envelope?.success) resolve(envelope.data)
        else reject(new ApiError(envelope?.errorCode ?? 'NETWORK', envelope?.error ?? 'تعذّر الاتصال بخدمة زَاد.'))
      }
      window.addEventListener('message', receive)
      channel.source.postMessage({ zad: 'request', nonce: channel.nonce, id, operation, payload: wirePayload, token }, channel.origin)
    })
  }
}
