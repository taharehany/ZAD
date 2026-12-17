import type { Progress, ProgressUpdate } from '../../types/domain'
import { ApiError } from '../storage/adapter'

export type Receipt = { success: true; data: Progress } | { success: false; errorCode: string; error: string }
type Pending = { change: ProgressUpdate; resolve: (saved: Progress) => void; reject: (error: unknown) => void }

// A short window after per-record debouncing combines adjacent changes and offline replays.
// Every slot still owns its version, request ID, retry policy and acknowledgement.
export function batchProgress(
  single: (change: ProgressUpdate) => Promise<Progress>,
  batch: (changes: ProgressUpdate[]) => Promise<Receipt[]>,
) {
  const pending: Pending[] = []
  async function flush() {
    const entries = pending.splice(0, 20)
    if (pending.length) setTimeout(flush, 60)
    try {
      if (entries.length === 1) {
        entries[0].resolve(await single(entries[0].change))
        return
      }
      const results = await batch(entries.map(entry => entry.change))
      if (!Array.isArray(results) || results.length !== entries.length) throw new ApiError('NETWORK', 'تعذّر تأكيد الحفظ.')
      results.forEach((result, index) => {
        if (result.success) entries[index].resolve(result.data)
        else entries[index].reject(new ApiError(result.errorCode, result.error))
      })
    } catch (error) {
      for (const entry of entries) entry.reject(error)
    }
  }
  return (change: ProgressUpdate) => new Promise<Progress>((resolve, reject) => {
    if (pending.length === 0) setTimeout(flush, 60)
    pending.push({ change, resolve, reject })
  })
}
