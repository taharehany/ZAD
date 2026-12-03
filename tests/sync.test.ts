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
