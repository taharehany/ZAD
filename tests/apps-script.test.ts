import { createHmac, createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { beforeEach, expect, it } from 'vitest'
import { dateKey } from '../src/utils/dates'

type Row = Record<string, string | number | boolean>
interface Packet { operation: string; token?: string; payload?: unknown }
interface Reply { success: boolean; errorCode: string | null; data: unknown }
interface Cell { userEnteredValue: Record<string, string | number | boolean> }
interface Edit {
  appendCells?: { sheetId: number; rows: { values: Cell[] }[] }
  updateCells?: { start: { sheetId: number; rowIndex: number }; rows: { values: Cell[] }[] }
}

const script = ['Store', 'Domain', 'Auth', 'Admin', 'Api'].map(file => readFileSync(new URL('../apps-script/' + file + '.gs', import.meta.url), 'utf8')).join('\n')
const challengeId = 'test-challenge'
const owner = 'me'
const outsider = 'another'
const admin = 'admin'
const token = '1'.repeat(64)
const otherToken = '2'.repeat(64)
const adminToken = '3'.repeat(64)
const secret = 'a'.repeat(64)
const baseProperties: Record<string, string> = {
  SPREADSHEET_ID: 'id', OAUTH_CLIENT_ID: 'client-id', OAUTH_CLIENT_SECRET: 'client-secret',
  APP_SECRET: secret, FRONTEND_URL: 'https://example.com/zad/', WEB_APP_URL: 'https://script.google.com/macros/s/DEPLOYMENT/exec',
}
const hash = (value: string) => createHmac('sha256', secret).update(value).digest('hex')
const environment = () => {
  const properties = { ...baseProperties }
  let current = '2026-12-02T14:00:00Z'
  let locked = false
  let commits = 0
  class TestDate extends Date { static override now() { return Date.parse(current) } }
  const rows = new Map<string, Row[]>()
  const cache = new Map<string, string>()
  const oauthRedirects: string[] = []
  let tables: Record<string, string[]> = {}
  const rpc = runInNewContext(script + '\n;({ rpc, tables: SCHEMA, clock: clock_, oauthReturn: oauthReturn_ })', {
    Date: TestDate, console,
    UrlFetchApp: {
      fetch: (url: string, options: { payload?: { redirect_uri: string } }) => {
        const exchanging = url === 'https://oauth2.googleapis.com/token'
        if (exchanging) oauthRedirects.push(options.payload!.redirect_uri)
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify(exchanging
            ? { access_token: 'fake-access-token' }
            : { email_verified: true, sub: 'test-google-member', email: 'member@gmail.com', name: 'مشارك' }),
        }
      },
    },
    LockService: { getScriptLock: () => ({
      tryLock: () => !locked && (locked = true),
      releaseLock: () => { locked = false },
    }) },
    Utilities: {
      getUuid: randomUUID,
      formatDate: (date: Date, zone: string) => dateKey(date, zone),
      computeHmacSha256Signature: (message: string, key: string) => [...createHmac('sha256', key).update(message).digest()],
      computeDigest: (_algorithm: string, message: string) => [...createHash('sha256').update(message).digest()],
      DigestAlgorithm: { SHA_256: 'SHA-256' },
    },
    PropertiesService: { getScriptProperties: () => ({
      getProperties: () => properties,
      getProperty: (key: string) => properties[key],
    }) },
    CacheService: { getScriptCache: () => ({
      get: (key: string) => cache.get(key),
      put: (key: string, value: string) => cache.set(key, value),
      remove: (key: string) => cache.delete(key),
    }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: (name: string) => ({
      getSheetId: () => Object.keys(tables).indexOf(name),
      getLastRow: () => 1 + (rows.get(name)?.length ?? 0),
      getRange: () => ({ getValues: () => rows.get(name)?.map(row => tables[name].map(key => row[key] ?? '')) ?? [] }),
    }) }) },
    Sheets: { Spreadsheets: { batchUpdate: ({ requests }: { requests: Edit[] }) => {
      expect(locked).toBe(true)
      commits++
      for (const request of requests) {
        const edit = request.appendCells ?? request.updateCells
        if (!edit) throw new Error('unexpected edit')
        const sheet = Object.keys(tables)[request.appendCells?.sheetId ?? request.updateCells!.start.sheetId]
        const row = (edit.rows[0].values).map(cell => Object.values(cell.userEnteredValue)[0])
        const record = Object.fromEntries(tables[sheet].map((key, index) => [key, row[index]]))
        if (request.updateCells) rows.get(sheet)![request.updateCells.start.rowIndex - 1] = record
        else rows.get(sheet)!.push(record)
      }
    } } },
  }) as { rpc: (input: Packet) => Reply; tables: Record<string, string[]>; clock: (challenge: Row, now: number) => { date: string; closesAt: string };
    oauthReturn: (query: { code: string; state: string }, config: Record<string, string>) => string }
  tables = rpc.tables
  for (const name of Object.keys(tables)) rows.set(name, [])
  const challenge = { id: challengeId, name: 'رحلة', startDate: '2026-12-01', duration: 3, timezone: 'Africa/Cairo', createdAt: '2026-11-30' }
  rows.set('Challenges', [challenge])
  rows.set('ActivityTemplates', [
    { id: 'activity', challengeId, category: 'الأذكار', title: 'ذكر', type: 'counter', target: 10, unit: 'مرة',
      active: true, effectiveDate: '2026-12-01', version: 1, sortOrder: 0 },
  ])
  rows.set('Users', [owner, outsider, admin].map(id => ({ id, displayName: id, authProviderId: 'sub-' + id,
    username: id, avatar: '', role: id === admin ? 'admin' : 'participant', active: true, shareProgress: id === outsider, createdAt: '2026-11-30' })))
  rows.set('ChallengeParticipants', [owner, outsider].map(userId => ({ challengeId, userId, status: 'active' })))
  rows.set('Sessions', [[owner, token], [outsider, otherToken], [admin, adminToken]].map(([userId, key]) => ({
    id: userId, userId, tokenHash: hash('session-lookup|' + key), active: true, expiresAt: '2026-12-16T00:00:00Z',
  })))
  return { ...rpc, rows, challenge, cache, properties, oauthRedirects, now: (date: string) => { current = date }, commits: () => commits }
}
let env: ReturnType<typeof environment>
beforeEach(() => { env = environment() })

const update = () => ({ challengeId, date: '2026-12-02', activityId: 'activity', value: 17, status: 'recorded', expectedVersion: 0, requestId: randomUUID() })
const save = (payload: unknown, session = token) => env.rpc({ operation: 'progress.upsert', token: session, payload })

it('enforces active sessions, admin role, challenge membership, and ownership on the server', () => {
  expect(env.rpc({ operation: 'workspace' }).errorCode).toBe('AUTH')
  expect(env.rpc({ operation: 'admin.list', token }).errorCode).toBe('FORBIDDEN')
  expect(env.rpc({ operation: 'admin.list', token: adminToken }).success).toBe(true)
  expect(save(update(), adminToken).errorCode).toBe('FORBIDDEN')
  expect(save({ ...update(), userId: outsider }).success).toBe(true)
  expect(env.rows.get('DailyProgress')?.[0].userId).toBe(owner)
  env.rows.get('Users')![0].active = false
  expect(save(update()).errorCode).toBe('AUTH')
})

it('rejects new writes before, after, and outside the current challenge-local date', () => {
  for (const [utc, date] of [
    ['2026-11-30T20:00:00Z', '2026-12-01'],
    ['2026-12-01T22:00:00Z', '2026-12-01'],
    ['2026-12-01T21:59:59Z', '2026-12-02'],
    ['2026-12-03T22:00:00Z', '2026-12-03'],
  ]) {
    env.now(utc)
    expect(save({ ...update(), date }).errorCode).toBe('DAY_LOCKED')
  }
  env.now('2026-12-01T22:00:00Z')
  expect(save(update()).success).toBe(true)
  env.now('2026-12-02T22:00:00Z')
  expect(save({ ...update(), date: '2026-12-03' }).success).toBe(true)
  expect(env.clock(env.challenge, Date.parse('2026-04-23T22:10:00Z')).closesAt).toBe('2026-04-24T21:00:00.000Z')
})

it('serializes writes, deduplicates retries after midnight, and rejects concurrent stale versions', () => {
  const first = update()
  const saved = save(first)
  expect(saved).toMatchObject({ success: true, data: { version: 1, value: 17, targetSnapshot: 10 } })
  expect(save(first).data).toEqual(saved.data)
  expect(save({ ...first, value: 9 }).errorCode).toBe('CONFLICT')
  expect(save(update()).errorCode).toBe('CONFLICT')
  expect(save({ ...update(), expectedVersion: 1, value: 20 }).success).toBe(true)
  env.now('2026-12-02T22:00:00Z')
  expect(save(first).data).toEqual(saved.data)
  expect(save({ ...update(), expectedVersion: 2 }).errorCode).toBe('DAY_LOCKED')
  expect(env.commits()).toBe(2)
  expect(env.rows.get('DailyProgress')).toHaveLength(1)
})

it('revalidates date locking on reflections and stores spreadsheet input as literal text', () => {
  const reflection = { challengeId, date: '2026-12-02', expectedVersion: 0, requestId: randomUUID(), text: '=123' }
  const packet = { operation: 'reflection.upsert', token, payload: reflection }
  expect(env.rpc(packet)).toMatchObject({ success: true, data: { text: '=123' } })
  expect(env.rows.get('DailyReflections')?.[0].text).toBe('=123')
  expect(env.rpc(packet).data).toEqual({ text: '=123', version: 1 })
  env.now('2026-12-02T22:00:00Z')
  expect(env.rpc({ ...packet, payload: { ...reflection, requestId: randomUUID() } }).errorCode).toBe('DAY_LOCKED')
})

it('shares only consented aggregates and preserves historical targets after template edits', () => {
  expect(save(update()).success).toBe(true)
  expect(save({ ...update(), status: 'na' }, otherToken).success).toBe(true)
  const session = { operation: 'workspace', token }
  const first = env.rpc(session).data
  expect(first).toMatchObject({ participants: [{ id: outsider, completion: 0, heatmap: [0, 0, -1] }] })
  expect(JSON.stringify(first)).not.toMatch(/"status":"na"|authProviderId|tokenHash/)
  expect(env.rpc({ operation: 'admin.mutate', token: adminToken, payload: {
    kind: 'activity', activity: { ...env.rows.get('ActivityTemplates')?.[0], target: 20 },
  } }).success).toBe(true)
  const workspace = env.rpc(session).data as { days: { activities: { target: number }[] }[] }
  expect(workspace.days.map(day => day.activities[0].target)).toEqual([10, 10, 20])
})

it('binds a verified login ticket to the browser and consumes an invite at most once', () => {
  const inviteHash = hash('invite|invitation')
  const verifier = '7'.repeat(64)
  const ticket = 'd'.repeat(64)
  env.rows.set('Invitations', [{ id: 'invite', codeHash: inviteHash, challengeId, active: true,
    usageCount: 0, maxUses: 1, expiresAt: '2026-12-03T10:00:00Z' }])
  env.cache.set('ticket-' + ticket, JSON.stringify({ invite: inviteHash, proof: createHash('sha256').update(verifier).digest('hex'),
    identity: { sub: 'new-google-sub', name: 'مشارك جديد', avatar: '', email: 'example@gmail.com' } }))
  const signIn = (value: string) => env.rpc({ operation: 'login.finish', payload: { ticket, verifier: value } })
  expect(signIn('8'.repeat(64)).errorCode).toBe('AUTH')
  const first = signIn(verifier)
  expect(first.success).toBe(true)
  expect(signIn(verifier).data).toEqual(first.data)
  expect(env.rows.get('Invitations')?.[0].usageCount).toBe(1)
  expect(env.rows.get('Users')!.filter(row => row.authProviderId === 'new-google-sub')).toHaveLength(1)
  expect(JSON.stringify(env.rows.get('Sessions'))).not.toContain((first.data as { token: string }).token)
})

function loginWithoutInvite(sub: string, email: string) {
  const ticket = randomBytes(32).toString('hex')
  const verifier = randomBytes(32).toString('hex')
  env.cache.set('ticket-' + ticket, JSON.stringify({
    invite: '', proof: createHash('sha256').update(verifier).digest('hex'),
    identity: { sub, email, name: 'مشارك جديد', avatar: '' },
  }))
  return env.rpc({ operation: 'login.finish', payload: { ticket, verifier } })
}

it('allows temporary signup without granting membership, admin access, or progress sharing', () => {
  const identity = ['open-signup-user', 'participant@gmail.com'] as const
  expect(env.rpc({ operation: 'registration.status' }).data).toBe(false)
  expect(loginWithoutInvite(...identity).errorCode).toBe('INVITE_REQUIRED')

  env.properties.OPEN_SIGNUP = 'true'
  expect(env.rpc({ operation: 'registration.status' }).data).toBe(true)
  const result = loginWithoutInvite(...identity)
  expect(result.success).toBe(true)
  const participantToken = (result.data as { token: string }).token
  expect(env.rpc({ operation: 'workspace', token: participantToken }).data).toMatchObject({
    user: { role: 'participant', shareProgress: false }, challenges: [],
  })
  expect(env.rpc({ operation: 'admin.list', token: participantToken }).errorCode).toBe('FORBIDDEN')
  expect(save(update(), participantToken).errorCode).toBe('FORBIDDEN')

  env.properties.OPEN_SIGNUP = 'false'
  expect(env.rpc({ operation: 'registration.status' }).data).toBe(false)
  expect(loginWithoutInvite('another-new-user', 'other@gmail.com').errorCode).toBe('INVITE_REQUIRED')
  expect(loginWithoutInvite(...identity).success).toBe(true)
})

it('keeps open signup closed until the first administrator is initialized', () => {
  env.rows.set('Users', [])
  env.properties.OPEN_SIGNUP = 'true'
  env.properties.BOOTSTRAP_ADMIN_EMAIL = 'first-admin@gmail.com'
  expect(env.rpc({ operation: 'registration.status' }).data).toBe(false)
  expect(loginWithoutInvite('new-user', 'participant@gmail.com').errorCode).toBe('INVITE_REQUIRED')
  expect(loginWithoutInvite('first-admin', 'first-admin@gmail.com').success).toBe(true)
  expect(env.rows.get('Users')?.[0].role).toBe('admin')
  expect(env.rpc({ operation: 'registration.status' }).data).toBe(true)
})

it('binds the Pages OAuth code exchange to the same browser and keeps the Apps Script callback as the default', () => {
  const verifier = randomBytes(32).toString('hex')
  const proof = createHash('sha256').update(verifier).digest('hex')
  const begin = () => {
    const response = env.rpc({ operation: 'login.begin', payload: { proof } })
    expect(response.success).toBe(true)
    return new URL((response.data as { url: string }).url)
  }
  const exchange = (state: string, verifier: string) =>
    env.rpc({ operation: 'login.exchange', payload: { code: 'test-google-code', state, verifier } })

  const legacy = begin()
  expect(legacy.searchParams.get('redirect_uri')).toBe(env.properties.WEB_APP_URL)
  const legacyState = legacy.searchParams.get('state')!
  expect(exchange(legacyState, verifier).errorCode).toBe('AUTH')
  expect(env.oauthReturn({ code: 'legacy-code', state: legacyState }, env.properties)).toContain('#/auth-return?ticket=')

  env.properties.OAUTH_RETURN_TO_FRONTEND = 'true'
  env.properties.OPEN_SIGNUP = 'true'
  const pages = begin()
  const state = pages.searchParams.get('state')!
  expect(pages.searchParams.get('redirect_uri')).toBe(env.properties.FRONTEND_URL)
  expect(exchange(state, randomBytes(32).toString('hex')).errorCode).toBe('AUTH')
  expect(env.oauthRedirects).toEqual([env.properties.WEB_APP_URL])
  const exchanged = exchange(state, verifier)
  expect(exchanged.success).toBe(true)
  expect(env.oauthRedirects).toEqual([env.properties.WEB_APP_URL, env.properties.FRONTEND_URL])
  expect(exchange(state, verifier).errorCode).toBe('AUTH')
  const { ticket } = exchanged.data as { ticket: string }
  expect(env.rpc({ operation: 'login.finish', payload: { ticket, verifier } }).success).toBe(true)
  expect(env.rows.get('Users')?.find(person => person.authProviderId === 'test-google-member')).toMatchObject({ role: 'participant', shareProgress: false })
})

it('batches unique activities under one lock and preserves independent versions, ownership and receipts', () => {
  env.rows.get('ActivityTemplates')!.push({ ...env.rows.get('ActivityTemplates')![0], id: 'second' })
  const items = [{ ...update(), userId: outsider }, { ...update(), activityId: 'second' }]
  const batch = (changes: unknown[], session = token) => env.rpc({ operation: 'progress.batch', token: session, payload: { changes } })
  expect(batch([items[0], items[0]]).errorCode).toBe('INVALID')
  expect(batch(items, adminToken).data).toMatchObject([{ errorCode: 'FORBIDDEN' }, { errorCode: 'FORBIDDEN' }])
  expect(env.commits()).toBe(0)
  const first = batch(items)
  expect(first.data).toMatchObject([{ success: true, data: { version: 1 } }, { success: true, data: { version: 1 } }])
  expect(env.commits()).toBe(1)
  expect(env.rows.get('DailyProgress')?.map(row => row.userId)).toEqual([owner, owner])
  expect(batch([update(), { ...update(), activityId: 'second', expectedVersion: 1 }]).data)
    .toMatchObject([{ errorCode: 'CONFLICT' }, { success: true, data: { version: 2 } }])
  env.now('2026-12-02T22:00:00Z')
  expect(batch(items).data).toMatchObject([{ success: true, data: { version: 1 } }, { success: true, data: { version: 1 } }])
  expect(batch([update()]).data).toMatchObject([{ errorCode: 'DAY_LOCKED' }])
  expect(env.commits()).toBe(2)
})

it('keeps reflections and activity details out of other members’ compact workspaces and reports', () => {
  const privateNote = 'private text should stay with its owner'
  env.rpc({ operation: 'reflection.upsert', token: otherToken, payload: { ...update(), text: privateNote } })
  expect(save(update(), otherToken).success).toBe(true)
  const compact = env.rpc({ operation: 'workspace', token, payload: { compact: true, userId: outsider } })
  expect(compact.data).toMatchObject({ templates: [{ id: 'activity' }], days: [{ progress: [] }, { progress: [] }, { progress: [] }] })
  expect(JSON.stringify(compact.data)).not.toMatch(/"activities"|private text|authProviderId|receipts/)
  expect(env.rpc({ operation: 'day', token, payload: { ...update(), userId: outsider } }).data).toMatchObject({ reflection: null, progress: [] })
  expect(JSON.stringify(env.rpc({ operation: 'aggregate', token: adminToken, payload: { challengeId } }))).not.toContain(privateNote)
  expect(JSON.stringify(env.rpc({ operation: 'admin.list', token: adminToken }))).not.toContain(privateNote)
  expect(env.rpc({ operation: 'workspace', token: otherToken }).data).toMatchObject({ user: { id: outsider } })
})

it('refuses to overwrite duplicate rows or accept invalid counters', () => {
  for (const value of [-1, 0.2, 1000001]) expect(save({ ...update(), value }).errorCode).toBe('INVALID')
  expect(save(update()).success).toBe(true)
  const rows = env.rows.get('DailyProgress')!
  rows.push({ ...rows[0] })
  expect(save({ ...update(), expectedVersion: 1 }).errorCode).toBe('DUPLICATE')
  expect(env.commits()).toBe(1)
})

it('a stale profile save cannot silently re-enable sharing after an opt-out', () => {
  const profile = (shareProgress: boolean) => env.rpc({ operation: 'profile.update', token: otherToken,
    payload: { displayName: 'رفيق', shareProgress, expectedShareProgress: true } })
  expect(profile(false).success).toBe(true)
  expect(profile(true).errorCode).toBe('CONFLICT')
  expect(env.rpc({ operation: 'aggregate', token, payload: { challengeId } }).data).toEqual([])
})
