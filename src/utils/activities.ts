import type { Activity, Workspace } from '../types/domain'

export function activeActivities(templates: Activity[], date: string) {
  const latest = new Map<string, Activity>()
  for (const item of templates) {
    if (item.effectiveDate <= date && item.version > (latest.get(item.id)?.version ?? 0)) latest.set(item.id, item)
  }
  return [...latest.values()].filter(item => item.active).sort((a, b) => a.sortOrder - b.sortOrder)
}

// Old deployments still return fully expanded days. Compact workspaces send each version once.
type Compact = Omit<Workspace, 'days'> & { templates: Activity[]; days: Omit<Workspace['days'][number], 'activities'>[] }
export function expandWorkspace(data: Workspace | Compact): Workspace {
  if (!('templates' in data)) return data
  const { templates, ...workspace } = data
  const scoped = templates.filter(item => item.challengeId === data.challenge?.id)
  return { ...workspace, days: workspace.days.map(day => ({ ...day, activities: activeActivities(scoped, day.date) })) }
}
