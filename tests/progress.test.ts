import { describe, expect, it } from 'vitest'
import { defaultActivities } from '../src/features/challenges/defaults'
import type { DayRecord } from '../src/types/domain'
import { clockAt, lifecycle } from '../src/utils/dates'
import { statistics, summarize } from '../src/utils/progress'

const activity = defaultActivities('journey', '2026-12-01')[0]
const day = (date: string, value?: number, status: 'recorded' | 'na' = 'recorded'): DayRecord => ({
  date, activities: [activity],
  progress: value === undefined ? [] : [{
    id: date, date, challengeId: 'journey', activityId: activity.id, activityVersion: 1, value,
    targetSnapshot: 1, status, version: 1,
  }],
})

describe('calendar and completion', () => {
  it('finds Cairo local midnight across its 23-hour DST start day', () => {
    const clock = clockAt(Date.parse('2026-04-23T22:10:00Z'), 'Africa/Cairo')
    expect(clock.date).toBe('2026-04-24')
    expect(clock.closesAt).toBe('2026-04-24T21:00:00.000Z')
    expect(clockAt(Date.parse('2026-04-24T21:00:00.000Z'), 'Africa/Cairo').date).toBe('2026-04-25')
  })
  it('finds the actual closing boundary of a 25-hour local day', () => {
    const clock = clockAt(Date.parse('2026-10-29T00:00:00Z'), 'Africa/Cairo')
    expect(clock.date).toBe('2026-10-29')
    expect(clock.closesAt).toBe('2026-10-29T22:00:00.000Z')
  })
  it('handles challenge boundaries inclusively', () => {
    const item = { startDate: '2026-12-01', duration: 2 }
    expect(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'].map(date => lifecycle(item, date)))
      .toEqual(['upcoming', 'active', 'active', 'completed'])
  })
  it('caps contribution and keeps actual values', () => {
    const record = day('2026-12-01', 17)
    record.activities = [{ ...activity, type: 'pages', target: 10 }]
    record.progress[0].targetSnapshot = 10
    expect(summarize(record, record.date).completion).toBe(1)
    expect(statistics([record], record.date).totals.pages).toBe(17)
    record.progress[0].value = 5
    expect(summarize(record, record.date).completion).toBe(0.5)
  })
  it('skips neutral days in rates and streaks, and keeps future days locked', () => {
    const results = statistics([
      day('2026-12-01', 1), day('2026-12-02', 0, 'na'), day('2026-12-03', 1), day('2026-12-04'), day('2026-12-05'),
    ], '2026-12-04')
    expect(results.summaries.map(item => item.state)).toEqual(['complete', 'excused', 'complete', 'current', 'locked'])
    expect(results).toMatchObject({ completed: 2, missed: 0, streak: 2, longest: 2, elapsedRate: 2 / 3, fullRate: 2 / 4 })
  })
})
