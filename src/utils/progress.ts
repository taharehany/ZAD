import type { DayRecord, DaySummary } from '../types/domain'

export function summarize(day: DayRecord, today: string): DaySummary {
  const entries = new Map(day.progress.map(item => [item.activityId, item]))
  let eligible = 0
  let completed = 0
  let total = 0
  for (const activity of day.activities) {
    const item = entries.get(activity.id)
    if (item?.status === 'na') continue
    eligible++
    const fraction = Math.min(1, (item?.value ?? 0) / (item?.targetSnapshot ?? activity.target))
    total += fraction
    if (fraction === 1) completed++
  }
  const completion = eligible ? total / eligible : 0
  const state = day.date > today ? 'locked'
    : eligible > 0 && completed === eligible ? 'complete'
    : !eligible ? 'excused'
    : day.date === today ? 'current' : completion > 0 ? 'partial' : 'missed'
  return { date: day.date, eligible, completed, completion, state }
}

export function statistics(days: DayRecord[], today: string) {
  const summaries = days.map(day => summarize(day, today))
  const elapsed = summaries.filter(day => day.date <= today)
  const eligibleDays = elapsed.filter(day => day.eligible > 0)
  let longest = 0
  let run = 0
  for (const day of eligibleDays) {
    run = day.state === 'complete' ? run + 1 : 0
    longest = Math.max(longest, run)
  }
  const closedOrComplete = eligibleDays.filter(day => day.date < today || day.state === 'complete')
  let streak = 0
  for (const day of [...closedOrComplete].reverse()) {
    if (day.state !== 'complete') break
    streak++
  }
  const total = eligibleDays.reduce((sum, day) => sum + day.completion, 0)
  const categories = new Map<string, { earned: number; eligible: number }>()
  const totals = { pages: 0, verses: 0, dhikr: 0 }
  for (const day of days.filter(record => record.date <= today)) {
    const entries = new Map(day.progress.map(record => [record.activityId, record]))
    for (const activity of day.activities) {
      const entry = entries.get(activity.id)
      if (entry?.status === 'na') continue
      const value = entry?.value ?? 0
      const bucket = categories.get(activity.category) ?? { earned: 0, eligible: 0 }
      bucket.earned += Math.min(1, value / (entry?.targetSnapshot ?? activity.target))
      bucket.eligible++
      categories.set(activity.category, bucket)
      if (activity.type === 'pages') totals.pages += value
      if (activity.type === 'verses') totals.verses += value
      if (activity.category === 'الأذكار' && activity.type === 'counter') totals.dhikr += value
    }
  }
  return {
    summaries, elapsed, eligibleDays, streak, longest, totals, categories,
    elapsedRate: eligibleDays.length ? total / eligibleDays.length : 0,
    fullRate: total / (summaries.filter(day => day.eligible > 0).length || 1),
    completed: elapsed.filter(day => day.state === 'complete').length,
    partial: elapsed.filter(day => day.completion > 0 && day.state !== 'complete').length,
    missed: elapsed.filter(day => day.state === 'missed').length,
  }
}

export const percentage = (value: number) => value >= 1 ? 100 : value <= 0 ? 0 : Math.min(99, Math.max(1, Math.round(value * 100)))

export function averageCompletion(days: DaySummary[]) {
  const eligible = days.filter(day => day.eligible && day.state !== 'locked')
  return eligible.length ? eligible.reduce((total, day) => total + day.completion, 0) / eligible.length : null
}
