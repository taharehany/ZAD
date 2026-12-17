import { ApiError } from '../storage/adapter'
import type { UpdateBase } from '../../types/domain'

export type SyncState = 'idle' | 'saving' | 'saved' | 'offline' | 'error'
type Draft<T> = Omit<T, 'expectedVersion' | 'requestId'>
interface Slot<T> {
  baseVersion: number
  draft?: Draft<T>
  attempted?: T
  timer?: ReturnType<typeof setTimeout>
  running: boolean
  attempts: number
  rejected?: Draft<T>
}

export class SyncQueue<T extends UpdateBase, R> {
  private slots = new Map<string, Slot<T>>()
  private generation = 0

  constructor(private hooks: {
    online: () => boolean
    version: (key: string) => number
    send: (change: T) => Promise<R>
    confirm: (key: string, result: R) => void
    fail: (key: string, error: unknown, draft: Draft<T>) => void
    state: (key: string, state: SyncState) => void
  }) {}

  enqueue(key: string, draft: Draft<T>) {
    // Bind a draft to the version the user saw, even across a refresh or offline interval.
    const slot = this.slots.get(key) ?? { running: false, attempts: 0, baseVersion: this.hooks.version(key) }
    if (slot.rejected) {
      slot.rejected = draft
      return
    }
    slot.draft = draft
    slot.rejected = undefined
    this.slots.set(key, slot)
    this.schedule(key, slot, 420)
  }

  private schedule(key: string, slot: Slot<T>, wait: number) {
    clearTimeout(slot.timer)
    if (slot.running) return
    if (!this.hooks.online()) { this.hooks.state(key, 'offline'); return }
    this.hooks.state(key, 'saving')
    slot.timer = setTimeout(() => void this.flush(key, slot), wait)
  }

  private async flush(key: string, slot: Slot<T>) {
    if (!this.hooks.online()) { this.hooks.state(key, 'offline'); return }
    if (!slot.attempted && slot.draft) {
      slot.attempted = { ...slot.draft, requestId: crypto.randomUUID(), expectedVersion: slot.baseVersion } as T
      slot.draft = undefined
    }
    const change = slot.attempted
    if (!change) return
    const generation = this.generation
    slot.running = true
    try {
      const result = await this.hooks.send(change)
      if (generation !== this.generation || this.slots.get(key) !== slot) return
      this.hooks.confirm(key, result)
      slot.baseVersion = change.expectedVersion + 1
      slot.attempted = undefined
      slot.attempts = 0
      slot.running = false
      if (slot.draft) this.schedule(key, slot, 0)
      else {
        this.slots.delete(key)
        this.hooks.state(key, 'saved')
      }
    } catch (error) {
      if (generation !== this.generation || this.slots.get(key) !== slot) return
      slot.running = false
      if (!(error instanceof ApiError) || ['NETWORK', 'BUSY'].includes(error.code)) {
        if (!this.hooks.online()) { this.hooks.state(key, 'offline'); return }
        if (++slot.attempts <= 4) { this.schedule(key, slot, 500 * 2 ** (slot.attempts - 1)); return }
        this.hooks.state(key, 'error')
        this.hooks.fail(key, error, slot.draft ?? change)
        return
      }
      if (error.code === 'AUTH') {
        // Keep the exact attempted request, including its precondition, until re-authentication.
        this.hooks.state(key, 'error')
        this.hooks.fail(key, error, slot.draft ?? change)
        return
      }
      const draft = slot.draft ?? change
      slot.draft = slot.attempted = undefined
      if (error.code === 'CONFLICT') slot.rejected = draft
      else this.slots.delete(key)
      this.hooks.state(key, 'error')
      this.hooks.fail(key, error, draft)
    }
  }

  discard(key: string) {
    clearTimeout(this.slots.get(key)?.timer)
    this.slots.delete(key)
  }

  resume(retry = false, onlyKey?: string) {
    for (const [key, slot] of this.slots) {
      if (onlyKey !== undefined && onlyKey !== key) continue
      if (retry && slot.rejected) {
        slot.baseVersion = this.hooks.version(key)
        slot.draft = slot.rejected
        slot.rejected = undefined
      }
      if (slot.draft || slot.attempted) {
        slot.attempts = 0
        this.schedule(key, slot, 0)
      }
    }
  }

  clear() {
    this.generation++
    for (const slot of this.slots.values()) clearTimeout(slot.timer)
    this.slots.clear()
  }
}
