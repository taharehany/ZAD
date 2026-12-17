import { batchProgress } from '../src/services/sync/batch'
import { afterEach, expect, it, vi } from 'vitest'
import { SyncQueue } from '../src/services/sync/queue'
import { ApiError } from '../src/services/storage/adapter'
import type { ProgressUpdate } from '../src/types/domain'

const draft = { challengeId: 'c', date: '2026-12-03', activityId: 'a', value: 1, status: 'recorded' as const }

afterEach(() => vi.useRealTimers())

it('resumes offline drafts and retries an ambiguous response using the same request ID', async () => {
  vi.useFakeTimers()
  let online = false
  const confirmed = vi.fn()
  const state = vi.fn()
  const send = vi.fn<(change: ProgressUpdate) => Promise<number>>()
    .mockRejectedValueOnce(new ApiError('NETWORK', 'offline request'))
    .mockResolvedValueOnce(1)
  const queue = new SyncQueue({ online: () => online, version: () => 0, send, confirm: confirmed, fail: vi.fn(), state })
  queue.enqueue('one', draft)
  expect(state).toHaveBeenCalledWith('one', 'offline')
  expect(send).not.toHaveBeenCalled()
  online = true
  queue.resume()
  await vi.advanceTimersByTimeAsync(501)
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[0][0].requestId).toEqual(send.mock.calls[1][0].requestId)
  expect(confirmed).toHaveBeenCalledWith('one', 1)
  expect(state).toHaveBeenLastCalledWith('one', 'saved')
})

it('reports a locked offline draft instead of retrying it as a new day', async () => {
  vi.useFakeTimers()
  const failure = new ApiError('DAY_LOCKED', 'closed')
  const fail = vi.fn()
  const send = vi.fn<(change: ProgressUpdate) => Promise<number>>().mockRejectedValue(failure)
  const queue = new SyncQueue({ online: () => true, version: () => 0, send, confirm: vi.fn(), fail, state: vi.fn() })
  queue.enqueue('one', draft)
  await vi.advanceTimersByTimeAsync(420)
  queue.resume(true)
  await vi.advanceTimersByTimeAsync(8000)
  expect(fail).toHaveBeenCalledWith('one', failure, expect.objectContaining({ date: draft.date }))
  expect(send).toHaveBeenCalledTimes(1)
})

it('sends a second edit only after the first succeeds and updates the expected version', async () => {
  vi.useFakeTimers()
  let version = 0
  let resolveFirst: (version: number) => void = () => {}
  const send = vi.fn<(change: ProgressUpdate) => Promise<number>>()
    .mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve }))
    .mockResolvedValueOnce(2)
  const queue = new SyncQueue({ online: () => true, version: () => version, send, confirm: (_, result) => { version = result }, fail: vi.fn(), state: vi.fn() })
  queue.enqueue('one', draft)
  await vi.advanceTimersByTimeAsync(420)
  queue.enqueue('one', { ...draft, value: 2 })
  expect(send).toHaveBeenCalledTimes(1)
  resolveFirst(1)
  await vi.advanceTimersByTimeAsync(1)
  expect(send.mock.calls[1][0]).toMatchObject({ value: 2, expectedVersion: 1 })
})

it('binds a queued change to the version seen at edit time and awaits explicit conflict resolution', async () => {
  vi.useFakeTimers()
  let version = 1
  const send = vi.fn<(change: ProgressUpdate) => Promise<number>>()
    .mockRejectedValueOnce(new ApiError('CONFLICT', 'concurrent'))
    .mockResolvedValueOnce(3)
  const queue = new SyncQueue({ online: () => true, version: () => version, send, confirm: vi.fn(), fail: vi.fn(), state: vi.fn() })
  queue.enqueue('entry', draft)
  version = 2
  await vi.advanceTimersByTimeAsync(421)
  expect(send.mock.calls[0][0].expectedVersion).toBe(1)
  queue.enqueue('entry', { ...draft, value: 7 })
  queue.resume()
  await vi.advanceTimersByTimeAsync(1000)
  expect(send).toHaveBeenCalledTimes(1)
  queue.resume(true, 'entry')
  await vi.advanceTimersByTimeAsync(1)
  expect(send.mock.calls[1][0]).toMatchObject({ value: 7, expectedVersion: 2 })
})

it('retains the exact request across authentication and ignores responses from a discarded slot', async () => {
  vi.useFakeTimers()
  const confirm = vi.fn()
  let release!: (value: number) => void
  const send = vi.fn<(change: ProgressUpdate) => Promise<number>>()
    .mockRejectedValueOnce(new ApiError('AUTH', 'expired'))
    .mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
  const queue = new SyncQueue({ online: () => true, version: () => 1, send, confirm, fail: vi.fn(), state: vi.fn() })
  queue.enqueue('entry', draft)
  await vi.advanceTimersByTimeAsync(421)
  queue.resume()
  await vi.advanceTimersByTimeAsync(1)
  expect(send.mock.calls[0]).toEqual(send.mock.calls[1])
  queue.discard('entry')
  release(2)
  await vi.advanceTimersByTimeAsync(100)
  expect(confirm).not.toHaveBeenCalled()
})

it('coalesces adjacent progress changes and routes individual acknowledgements or conflicts', async () => {
  vi.useFakeTimers()
  const first = { ...draft, requestId: crypto.randomUUID(), expectedVersion: 0 }
  const second = { ...first, activityId: 'b', requestId: crypto.randomUUID() }
  const receipt = { ...draft, version: 1, activityVersion: 1, targetSnapshot: 1, id: 'one' }
  const batch = vi.fn().mockResolvedValue([{ success: true, data: receipt }, { success: false, errorCode: 'CONFLICT', error: 'changed' }])
  const single = vi.fn()
  const send = batchProgress(single, batch)
  const responses = Promise.allSettled([send(first), send(second)])
  await vi.advanceTimersByTimeAsync(61)
  expect(batch).toHaveBeenCalledWith([first, second])
  expect(single).not.toHaveBeenCalled()
  expect(await responses).toMatchObject([{ status: 'fulfilled', value: receipt }, { status: 'rejected', reason: { code: 'CONFLICT' } }])
})
