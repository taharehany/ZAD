import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { adapter, clearSession, hasSession } from '../services/api'
import { ApiError } from '../services/storage/adapter'
import { SyncQueue, type SyncState } from '../services/sync/queue'
import type { Activity, DayRecord, Progress, ProgressUpdate, ReflectionUpdate, Workspace } from '../types/domain'
import { statistics } from '../utils/progress'

const recordKey = (challenge: string, date: string, activity = '') => [challenge, date, activity].join('|')

export const useWorkspace = defineStore('workspace', () => {
  const workspace = shallowRef<Workspace | null>(null)
  const loading = ref(false)
  const error = ref('')
  const saveError = ref('')
  const online = ref(navigator.onLine)
  const states = ref<Record<string, SyncState>>({})
  const progress = ref<Record<string, Progress>>({})
  const reflection = ref<Record<string, { text: string; version: number }>>({})
  const optimistic = ref<Record<string, Partial<Progress>>>({})
  const drafts = ref<Record<string, string>>({})
  const serverOffset = ref(0)
  const tick = ref(performance.now())
  let loadVersion = 0
  let lastClockRefresh = -Infinity
  const versions = new Map<string, number>()

  const user = computed(() => workspace.value?.user)
  const challenge = computed(() => workspace.value?.challenge)
  const today = computed(() => workspace.value?.clock?.date ?? '')
  const millisecondsLeft = computed(() => {
    const closes = workspace.value?.clock?.closesAt
    return closes ? Math.max(0, Date.parse(closes) - serverOffset.value - tick.value) : 0
  })
  const days = computed<DayRecord[]>(() => {
    const data = workspace.value
    if (!data?.challenge) return []
    const id = data.challenge.id
    return data.days.map(day => {
      const entries = new Map(day.progress.map(entry => [entry.activityId, entry]))
      for (const activity of day.activities) {
        const key = recordKey(id, day.date, activity.id)
        const local = progress.value[key]
        const previous = entries.get(activity.id)
        const saved = local && local.version > (previous?.version ?? 0) ? local : previous
        const overlay = optimistic.value[key]
        if (saved || overlay) entries.set(activity.id, {
          id: '', challengeId: id, date: day.date, activityId: activity.id, activityVersion: activity.version,
          targetSnapshot: activity.target, status: 'recorded', value: 0, version: 0, ...saved, ...overlay,
        })
      }
      const key = recordKey(id, day.date)
      const local = reflection.value[key]
      const saved = local && local.version > (day.reflection?.version ?? 0) ? local : day.reflection
      const text = drafts.value[key]
      return { ...day, progress: [...entries.values()], reflection: text === undefined ? saved : { text, version: saved?.version ?? 0 } }
    })
  })
  const stats = computed(() => statistics(days.value, today.value))
  const currentDay = computed(() => days.value.find(day => day.date === today.value))
  const syncState = computed(() => {
    const prefix = recordKey(challenge.value?.id ?? '', today.value)
    const values = Object.entries(states.value).filter(([key]) => key.startsWith(prefix)).map(([, value]) => value)
    return (['error', 'offline', 'saving', 'saved'] as const).find(state => values.includes(state)) ?? 'idle'
  })
  const state = (key: string, value: SyncState) => {
    states.value[key] = value
    if (value === 'saved') { delete optimistic.value[key]; delete drafts.value[key] }
  }
  const fail = (key: string, error: unknown) => {
    delete optimistic.value[key]
    delete drafts.value[key]
    if (error instanceof ApiError && error.code === 'AUTH') { reset(); clearSession() }
    saveError.value = error instanceof Error ? error.message : 'تعذّر الحفظ، حاول مرة أخرى.'
  }
  const progressQueue = new SyncQueue({
    online: () => online.value,
    version: key => Math.max(progress.value[key]?.version ?? 0, versions.get(key) ?? 0),
    send: (change: ProgressUpdate) => adapter.saveProgress(change),
    confirm: (key, result) => { progress.value[key] = result },
    state, fail,
  })
  const reflectionQueue = new SyncQueue({
    online: () => online.value,
    version: key => Math.max(reflection.value[key]?.version ?? 0, versions.get(key) ?? 0),
    send: (change: ReflectionUpdate) => adapter.saveReflection(change),
    confirm: (key, result) => { reflection.value[key] = result },
    state, fail,
  })

  async function load(id = challenge.value?.id) {
    if (!hasSession()) return
    const version = ++loadVersion
    loading.value = true
    error.value = ''
    try {
      const data = await adapter.workspace(id)
      if (version !== loadVersion) return
      tick.value = performance.now()
      serverOffset.value = Date.parse(data.clock?.serverTime ?? new Date().toISOString()) - tick.value
      if (data.challenge) {
        for (const day of data.days) {
          for (const entry of day.progress) {
            const key = recordKey(data.challenge.id, day.date, entry.activityId)
            versions.set(key, Math.max(entry.version, versions.get(key) ?? 0))
          }
          if (day.reflection) {
            const key = recordKey(data.challenge.id, day.date)
            versions.set(key, Math.max(day.reflection.version, versions.get(key) ?? 0))
          }
        }
      }
      workspace.value = data
    } catch (problem) {
      if (version !== loadVersion) return
      if (problem instanceof ApiError && problem.code === 'AUTH') { reset(); clearSession(); return }
      error.value = problem instanceof Error ? problem.message : 'تعذّر تحميل التحدي.'
    } finally { if (version === loadVersion) loading.value = false }
  }

  function edit(activity: Activity, value: number, status: Progress['status'] = 'recorded') {
    if (!challenge.value || !currentDay.value || !millisecondsLeft.value) return
    const challengeId = challenge.value.id
    const date = today.value
    const key = recordKey(challengeId, date, activity.id)
    optimistic.value[key] = { value, status }
    saveError.value = ''
    progressQueue.enqueue(key, { challengeId, date, activityId: activity.id, value, status })
  }

  function reflect(text: string) {
    if (!challenge.value || !currentDay.value || !millisecondsLeft.value) return
    const challengeId = challenge.value.id
    const date = today.value
    const key = recordKey(challengeId, date)
    drafts.value[key] = text
    saveError.value = ''
    reflectionQueue.enqueue(key, { challengeId, date, text })
  }

  async function retry() {
    if (online.value) await load()
    progressQueue.resume(true)
    reflectionQueue.resume(true)
    saveError.value = ''
  }

  function reset() {
    loadVersion++
    workspace.value = null
    loading.value = false
    error.value = saveError.value = ''
    states.value = progress.value = reflection.value = optimistic.value = drafts.value = {}
    versions.clear()
    progressQueue.clear()
    reflectionQueue.clear()
  }

  function connectivity() {
    online.value = navigator.onLine
    progressQueue.resume()
    reflectionQueue.resume()
  }

  function refreshClock() {
    tick.value = performance.now()
    if (workspace.value?.clock && !millisecondsLeft.value && online.value && !loading.value && tick.value - lastClockRefresh > 15_000) {
      lastClockRefresh = tick.value
      void load()
    }
  }

  return {
    workspace, user, challenge, today, days, stats, currentDay, loading, error, online, saveError, syncState, millisecondsLeft,
    load, edit, reflect, retry, reset, connectivity, refreshClock,
  }
})
