import { ApiError, type Adapter } from '../storage/adapter'
import { demoAdapter } from '../storage/demo'
import { Bridge } from './bridge'

const endpoint = import.meta.env.VITE_APPS_SCRIPT_URL as string | undefined
const demo = import.meta.env.VITE_MODE === 'demo' || (import.meta.env.DEV && import.meta.env.VITE_MODE !== 'production' && !endpoint)
const bridge = new Bridge(endpoint ?? 'https://invalid.invalid')
const tokenKey = 'zad-session'
const verifierKey = 'zad-oauth-verifier'
const call = <T>(operation: string, payload: unknown = {}) => bridge.call<T>(operation, payload, sessionStorage.getItem(tokenKey))

const production: Adapter = {
  demo: false,
  workspace: challengeId => call('workspace', challengeId ? { challengeId } : {}),
  saveProgress: change => call('progress.upsert', change),
  saveReflection: change => call('reflection.upsert', change),
  updateProfile: profile => call('profile.update', profile),
  admin: () => call('admin.list'),
  administer: action => call('admin.mutate', action),
  aggregate: challengeId => call('aggregate', { challengeId }),
  registrationOpen: () => bridge.call<boolean>('registration.status', {}, null),
  async beginLogin(invite) {
    const verifier = Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2, '0')).join('')
    sessionStorage.setItem(verifierKey, verifier)
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
    const proof = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('')
    const result = await call<{ url: string }>('login.begin', { invite, proof })
    location.assign(result.url)
  },
  async finishLogin(ticket) {
    const verifier = sessionStorage.getItem(verifierKey)
    try {
      let result
      try { result = await call<{ token: string }>('login.finish', { ticket, verifier }) }
      catch (error) {
        if (!(error instanceof ApiError) || !['NETWORK', 'BUSY'].includes(error.code)) throw error
        result = await call<{ token: string }>('login.finish', { ticket, verifier })
      }
      sessionStorage.setItem(tokenKey, result.token)
    } finally { sessionStorage.removeItem(verifierKey) }
  },
  async logout() {
    try { if (sessionStorage.getItem(tokenKey)) await call('logout') }
    finally { sessionStorage.removeItem(tokenKey); sessionStorage.removeItem(verifierKey) }
  },
}

export const adapter = demo ? demoAdapter : production
export const hasSession = () => demo || Boolean(sessionStorage.getItem(tokenKey))
export const clearSession = () => sessionStorage.removeItem(tokenKey)
