import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { adapter, clearSession, hasSession } from '../services/api'
import { ApiError } from '../services/storage/adapter'
import { SyncQueue, type SyncState } from '../services/sync/queue'
import type { Activity, DayRecord, Progress, ProgressUpdate, Reflection, ReflectionUpdate, Workspace } from '../types/domain'
import { statistics } from '../utils/progress'
import { arNumber } from '../utils/dates'

const recordKey = (challenge: string, date: string, activity = '') => [challenge, date, activity].join('|')
const selectedKey = 'zad-challenge'
interface Failure { code: string; message: string; date: string; title: string; remote?: string }

function storedSelection() {
  try { return sessionStorage.getItem(selectedKey) ?? undefined } catch { return undefined }
}

export const useWorkspace = defineStore('workspace', () => {
  const workspace = shallowRef<Workspace | null>(null)
  const loading = ref(false)
  const error = ref('')
  const sessionMessage = ref('')
  const online = ref(navigator.onLine)
  const states = ref<Record<string, SyncState>>({})
  const failures = ref<Record<string, Failure>>({})
  const progress = ref<Record<string, Progress>>({})
  const reflection = ref<Record<string, Reflection>>({})
  const optimistic = ref<Record<string, Pick<Progress, 'value' | 'status'>>>({})
  const drafts = ref<Record<string, string>>({})
  const millisecondsLeft = ref(0)
  let deadline = 0
  let loadVersion = 0
  let lastClockRefresh = -Infinity
  let lastLoad = -Infinity
  let draftOwner = ''
  const versions = new Map<string, number>()
  const labels = new Map<string, string>()

  const user = computed(() => workspace.value?.user)
  const challenge = computed(() => workspace.value?.challenge)
  const today = computed(() => workspace.value?.clock?.date ?? '')
  const hasPending = computed(() => Object.values(states.value).some(value => ['error', 'saving', 'offline'].includes(value)))
  const syncState = computed(() => {
    const prefix = recordKey(challenge.value?.id ?? '', today.value)
    const values = Object.entries(states.value).filter(([key]) => key.startsWith(prefix)).map(([, value]) => value)
    return (['error', 'offline', 'saving', 'saved'] as const).find(state => values.includes(state)) ?? 'idle'
  })
  const trackedDays = computed(() => {
    const data = workspace.value
    if (!data?.challenge) return []
    const id = data.challenge.id
    const touched = new Set([...Object.keys(progress.value), ...Object.keys(optimistic.value)].map(key => key.split('|')[1]))
    return data.days.map(day => {
      if (!touched.has(day.date)) return day
      const entries = new Map(day.progress.map(entry => [entry.activityId, entry]))
      for (const activity of day.activities) {
        const key = recordKey(id, day.date, activity.id)
        const local = progress.value[key]
        const previous = entries.get(activity.id)
        const saved = local && local.version > (previous?.version ?? 0) ? local : previous
        const overlay = day.date === today.value ? optimistic.value[key] : undefined
        if (saved || overlay) entries.set(activity.id, {
          id: '', challengeId: id, date: day.date, activityId: activity.id, activityVersion: activity.version,
          targetSnapshot: activity.target, status: 'recorded', value: 0, version: 0, ...saved, ...overlay,
        })
      }
      return { ...day, progress: [...entries.values()] }
    })
  })
  const days = computed<DayRecord[]>(() => trackedDays.value.map(day => {
    const key = recordKey(challenge.value?.id ?? '', day.date)
    const local = reflection.value[key]
    const saved = local && local.version > (day.reflection?.version ?? 0) ? local : day.reflection
    const text = day.date === today.value ? drafts.value[key] : undefined
    return { ...day, reflection: text === undefined ? saved : { text, version: saved?.version ?? 0 } }
  }))
  const stats = computed(() => statistics(trackedDays.value, today.value))
  const currentDay = computed(() => days.value.find(day => day.date === today.value))
  const participants = computed(() => (workspace.value?.participants ?? []).filter(person => person.id !== user.value?.id || user.value?.shareProgress).map(person => {
    if (person.id !== user.value?.id || hasPending.value) return person
    return { ...person, completion: stats.value.elapsedRate, streak: stats.value.streak, completedDays: stats.value.completed,
      heatmap: stats.value.summaries.map(day => day.state === 'locked' ? -1 : day.eligible ? day.completion : -2) }
  }))
  function describe(entry?: Pick<Progress, 'value' | 'status'>) {
    return entry?.status === 'na' ? 'لا ينطبق' : arNumber(entry?.value ?? 0)
  }
  const unsaved = computed(() => Object.entries(failures.value).map(([key, failure]) => ({
    ...failure, key, local: drafts.value[key] ?? describe(optimistic.value[key]),
  })))

  function clearDraft(key: string) {
    delete optimistic.value[key]
    delete drafts.value[key]
    delete failures.value[key]
    labels.delete(key)
  }
  function state(key: string, value: SyncState) {
    states.value[key] = value
    if (value === 'saved') clearDraft(key)
    else if (value === 'saving') delete failures.value[key]
  }
  function handleAuth(problem: unknown) {
    if (!(problem instanceof ApiError) || problem.code !== 'AUTH') return false
    expire()
    return true
  }
  function expire() {
    if (!user.value && !hasSession()) return
    draftOwner = hasPending.value ? user.value?.id ?? draftOwner : ''
    loadVersion++
    loading.value = false
    error.value = ''
    workspace.value = null
    sessionMessage.value = 'انتهت جلسة الدخول. سجّل الدخول مجددًا للمتابعة.'
    clearSession()
    if (!draftOwner) reset()
  }
  function fail(key: string, problem: unknown) {
    const code = problem instanceof ApiError ? problem.code : 'NETWORK'
    failures.value[key] = {
      code, date: key.split('|')[1], title: labels.get(key) ?? 'تأمّل اليوم',
      message: problem instanceof ApiError ? problem.message : 'تعذّر تأكيد الحفظ. تحقّق من الاتصال وأعد المحاولة.',
    }
    if (code === 'AUTH') expire()
    else if (code === 'CONFLICT') void load()
  }
  const connected = () => online.value && !!user.value && hasSession()
  const progressQueue = new SyncQueue({
    online: connected,
    version: key => Math.max(progress.value[key]?.version ?? 0, versions.get(key) ?? 0),
    send: (change: ProgressUpdate) => adapter.saveProgress(change),
    confirm: (key, result) => { progress.value[key] = result },
    state, fail,
  })
  const reflectionQueue = new SyncQueue({
    online: connected,
    version: key => Math.max(reflection.value[key]?.version ?? 0, versions.get(key) ?? 0),
    send: (change: ReflectionUpdate) => adapter.saveReflection(change),
    confirm: (key, result) => { reflection.value[key] = result },
    state, fail,
  })

  function reconcile(data: Workspace) {
    if (!data.challenge) return
    const id = data.challenge.id
    for (const day of data.days) {
      for (const entry of day.progress) {
        const key = recordKey(id, day.date, entry.activityId)
        versions.set(key, Math.max(entry.version, versions.get(key) ?? 0))
        if (entry.version >= (progress.value[key]?.version ?? Infinity)) delete progress.value[key]
      }
      if (day.reflection) {
        const key = recordKey(id, day.date)
        versions.set(key, Math.max(day.reflection.version, versions.get(key) ?? 0))
        if (day.reflection.version >= (reflection.value[key]?.version ?? Infinity)) delete reflection.value[key]
      }
    }
    for (const [key, issue] of Object.entries(failures.value)) {
      if (issue.code !== 'CONFLICT') continue
      const [challengeId, date, activity] = key.split('|')
      const day = data.days.find(item => item.date === date)
      if (!day || challengeId !== id) continue
      issue.remote = activity ? describe(day.progress.find(item => item.activityId === activity)) : day.reflection?.text ?? ''
    }
  }
  async function load(id = challenge.value?.id ?? storedSelection()) {
    if (!hasSession()) return
    const version = ++loadVersion
    loading.value = true
    error.value = ''
    try {
      const data = await adapter.workspace(id)
      if (version !== loadVersion) return
      if (draftOwner && data.user.id !== draftOwner) {
        clearSession()
        sessionMessage.value = 'التغييرات مرتبطة بحساب آخر. سجّل الدخول بالحساب السابق لاستعادتها.'
        return
      }
      lastLoad = performance.now()
      deadline = data.clock ? lastLoad + Date.parse(data.clock.closesAt) - Date.parse(data.clock.serverTime) : 0
      millisecondsLeft.value = Math.max(0, deadline - lastLoad)
      reconcile(data)
      workspace.value = data
      try {
        if (data.challenge) sessionStorage.setItem(selectedKey, data.challenge.id)
        else sessionStorage.removeItem(selectedKey)
      } catch { /* A selection need not persist if storage is unavailable. */ }
      sessionMessage.value = ''
      if (draftOwner) {
        draftOwner = ''
        connectivity()
      }
    } catch (problem) {
      if (version !== loadVersion) return
      if (handleAuth(problem)) return
      error.value = problem instanceof ApiError ? problem.message : 'تعذّر تحميل الرحلة. تحقّق من الاتصال وأعد المحاولة.'
    } finally { if (version === loadVersion) loading.value = false }
  }

  function edit(activity: Activity, value: number, status: Progress['status'] = 'recorded') {
    if (!challenge.value || !currentDay.value?.activities.some(item => item.id === activity.id) || performance.now() >= deadline) return
    const challengeId = challenge.value.id
    const date = today.value
    const key = recordKey(challengeId, date, activity.id)
    labels.set(key, activity.title)
    optimistic.value[key] = { value, status }
    progressQueue.enqueue(key, { challengeId, date, activityId: activity.id, value, status })
  }

  function reflect(text: string) {
    if (!challenge.value || !currentDay.value || performance.now() >= deadline) return
    const challengeId = challenge.value.id
    const date = today.value
    const key = recordKey(challengeId, date)
    drafts.value[key] = text
    reflectionQueue.enqueue(key, { challengeId, date, text })
  }

  function retry(key: string) {
    if (!connected() || loading.value) return
    if (failures.value[key]?.code === 'CONFLICT' && failures.value[key].remote === undefined) {
      void load()
      return
    }
    progressQueue.resume(true, key)
    reflectionQueue.resume(true, key)
  }
  function discard(key: string) {
    progressQueue.discard(key)
    reflectionQueue.discard(key)
    clearDraft(key)
    delete states.value[key]
    void load()
  }
  function reset() {
    loadVersion++
    workspace.value = null
    loading.value = false
    error.value = draftOwner = ''
    states.value = {}
    progress.value = {}
    reflection.value = {}
    optimistic.value = {}
    drafts.value = {}
    failures.value = {}
    labels.clear()
    deadline = 0
    millisecondsLeft.value = 0
    lastClockRefresh = lastLoad = -Infinity
    versions.clear()
    progressQueue.clear()
    reflectionQueue.clear()
    try { sessionStorage.removeItem(selectedKey) } catch { /* Already unavailable. */ }
  }
  function connectivity() {
    online.value = navigator.onLine
    progressQueue.resume()
    reflectionQueue.resume()
    if (online.value && !loading.value && (!workspace.value || performance.now() >= deadline)) void load()
  }
  function refreshClock(visible = false) {
    const now = performance.now()
    millisecondsLeft.value = Math.max(0, deadline - now)
    const rollover = workspace.value?.clock && !millisecondsLeft.value && now - lastClockRefresh > 15_000
    if (online.value && !loading.value && (rollover || (visible && now - lastLoad > 15_000))) {
      lastClockRefresh = now
      void load()
    }
  }
  return {
    workspace, user, challenge, today, days, stats, currentDay, participants, loading, error, online, sessionMessage,
    hasPending, unsaved, syncState, millisecondsLeft, load, edit, reflect, retry, discard, reset, handleAuth, connectivity, refreshClock,
  }
})
