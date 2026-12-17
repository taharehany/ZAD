import { BookOpen, HeartHandshake, ListChecks, MoonStar, Sparkles, Sun } from 'lucide-vue-next'
import type { Activity, DayRecord, Progress } from '../../types/domain'

const appearance = new Map([
  ['الصلوات المفروضة', { icon: Sun, tone: 'gold' }],
  ['السنن والنوافل', { icon: MoonStar, tone: 'blue' }],
  ['الأذكار', { icon: Sparkles, tone: 'gold' }],
  ['القرآن الكريم', { icon: BookOpen, tone: '' }],
  ['الأعمال الصالحة', { icon: HeartHandshake, tone: 'rose' }],
])
export interface ActivityItem {
  activity: Activity
  entry?: Progress
  done: boolean
  skipped: boolean
}
export function groupActivities(day?: DayRecord) {
  const entries = new Map(day?.progress.map(entry => [entry.activityId, entry]))
  const groups = new Map<string, ActivityItem[]>()
  for (const activity of day?.activities ?? []) {
    const entry = entries.get(activity.id)
    const skipped = entry?.status === 'na'
    const done = !skipped && (entry?.value ?? 0) >= (entry?.targetSnapshot ?? activity.target)
    const items = groups.get(activity.category) ?? []
    items.push({ activity, entry, done, skipped })
    groups.set(activity.category, items)
  }
  return [...groups].map(([name, items], index) => {
    const eligible = items.filter(item => !item.skipped)
    const remaining = eligible.filter(item => !item.done)
    return {
      index, name, items, remaining, eligible: eligible.length, completed: eligible.length - remaining.length,
      ...appearance.get(name) ?? { icon: ListChecks, tone: '' },
    }
  })
}
