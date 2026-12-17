import { defaultActivities } from '../../features/challenges/defaults'
import type { AdminData, Challenge, DayRecord, Participant, Progress, Reflection, User } from '../../types/domain'
import { addDays, clockAt, dateKey, lifecycle } from '../../utils/dates'
import { activeActivities } from '../../utils/activities'
import { statistics } from '../../utils/progress'
import { ApiError, type Adapter } from './adapter'

const timezone = 'Africa/Cairo'
const startDate = addDays(dateKey(Date.now(), timezone), -11)
const challenge: Challenge = {
  id: 'demo-challenge', name: 'رحلة الثلاثين يومًا', description: 'ثلاثون يومًا من الخطوات الصغيرة، نعين فيها بعضنا على المداومة.',
  startDate, duration: 30, timezone, status: 'active', createdAt: new Date().toISOString(),
}
const user = (id: string, displayName: string, role: User['role'] = 'participant'): User => ({
  id, displayName, username: id, avatar: '', role, active: true, shareProgress: true, createdAt: challenge.createdAt,
})
const currentUser = user('omar', 'عمر خالد', 'admin')
const group = [user('youssef', 'يوسف أحمد'), user('mariam', 'مريم علي'), user('abdullah', 'عبد الله حسن')]
const key = 'zad-demo-v1'
interface DemoData extends AdminData {
  days: Record<string, Progress[]>
  reflections: Record<string, Reflection>
  requests: Record<string, Progress | Reflection>
}

function seed(): DemoData {
  const activities = defaultActivities(challenge.id, startDate)
  const days: Record<string, Progress[]> = {}
  for (let day = 0; day < 12; day++) {
    if (day === 5) continue
    const date = addDays(startDate, day)
    const limit = [26, 26, 18, 26, 15, 0, 26, 22, 26, 26, 26, 11][day]
    days[challenge.id + date] = activities.slice(0, limit).map(activity => ({
      id: crypto.randomUUID(), activityId: activity.id, activityVersion: activity.version, targetSnapshot: activity.target,
      challengeId: challenge.id, date, value: activity.target, status: 'recorded', version: 1,
    }))
  }
  const users = [currentUser, ...group]
  return { users, challenges: [challenge], activities, days, reflections: {}, requests: {}, invitations: [],
    memberships: users.map(person => ({ userId: person.id, challengeId: challenge.id, status: 'active' })) }
}

function read(): DemoData {
  const saved = localStorage.getItem(key)
  return saved ? JSON.parse(saved) as DemoData : seed()
}
function write(data: DemoData) { localStorage.setItem(key, JSON.stringify(data)) }
function records(data: DemoData, challenge: Challenge): DayRecord[] {
  const templates = data.activities.filter(item => item.challengeId === challenge.id)
  return Array.from({ length: challenge.duration }, (_, offset) => {
    const date = addDays(challenge.startDate, offset)
    const id = challenge.id + date
    return { date, activities: activeActivities(templates, date), progress: data.days[id] ?? [], reflection: data.reflections[id] }
  })
}
function resolve(data: DemoData, id: string) {
  const result = data.challenges.find(challenge => challenge.id === id)
  if (!result) throw new ApiError('NOT_FOUND', 'التحدي غير موجود.')
  return result
}
function checkDate(data: DemoData, id: string, date: string) {
  const challenge = resolve(data, id)
  if (!data.memberships.some(row => row.userId === currentUser.id && row.challengeId === id && row.status === 'active'))
    throw new ApiError('FORBIDDEN', 'لم تعد عضوًا في هذه الرحلة.')
  const today = dateKey(Date.now(), challenge.timezone)
  if (today !== date || lifecycle(challenge, today) !== 'active') throw new ApiError('DAY_LOCKED', 'أُغلق هذا اليوم. تعذّر حفظ التغيير.')
}
function checkVersion(actual: number, expected: number) {
  if (actual !== expected) throw new ApiError('CONFLICT', 'تغيّر السجل في جلسة أخرى. أعد المحاولة بعد تحديث الصفحة.')
}

export const demoAdapter: Adapter = {
  demo: true,
  async workspace(challengeId) {
    const data = read()
    const memberIds = new Set(data.memberships.filter(row => row.userId === currentUser.id && row.status === 'active').map(row => row.challengeId))
    const challenges = data.challenges.filter(item => memberIds.has(item.id))
      .map(item => ({ ...item, status: lifecycle(item, dateKey(Date.now(), item.timezone)) }))
    const selected = challenges.find(item => item.id === challengeId) ?? challenges.find(item => item.status === 'active') ?? challenges[0]
    const clock = selected ? clockAt(Date.now(), selected.timezone) : null
    return { user: data.users[0], challenges, challenge: selected ?? null, clock,
      days: selected ? records(data, selected) : [], participants: selected ? await this.aggregate(selected.id) : [] }
  },
  async aggregate(challengeId) {
    const data = read()
    const selected = resolve(data, challengeId)
    const today = dateKey(Date.now(), selected.timezone)
    const days = records(data, selected)
    const stats = statistics(days, today)
    return data.users.filter(person => person.active && person.shareProgress && data.memberships.some(
      row => row.userId === person.id && row.challengeId === challengeId && row.status === 'active',
    )).map((person, index): Participant => {
      const mine = person.id === currentUser.id
      const sample = index % 3
      const heatmap = stats.summaries.map((day, offset) => {
        if (day.state === 'locked') return -1
        if (!day.eligible && (mine || !days[offset].activities.length)) return -2
        if (mine) return day.completion
        if (challengeId !== challenge.id) return 0
        return (offset + sample) % (4 + sample) === 0 ? 0.55 : offset === 5 ? 0 : 1
      })
      let streak = 0
      for (const value of heatmap.filter((value, i) => value >= 0 && (days[i].date < today || value === 1)).reverse()) {
        if (value < 1) break
        streak++
      }
      return { id: person.id, displayName: person.displayName, avatar: '', heatmap,
        completion: mine ? stats.elapsedRate : heatmap.reduce((sum, value) => sum + Math.max(0, value), 0) / (heatmap.filter(value => value >= 0).length || 1),
        streak: mine ? stats.streak : streak, completedDays: heatmap.filter(value => value === 1).length }
    })
  },
  async saveProgress(change) {
    const data = read()
    if (data.requests[change.requestId]) return data.requests[change.requestId] as Progress
    checkDate(data, change.challengeId, change.date)
    const activity = activeActivities(data.activities.filter(item => item.challengeId === change.challengeId), change.date).find(item => item.id === change.activityId)
    if (!activity) throw new ApiError('INVALID', 'هذا النشاط غير متاح.')
    if (!Number.isInteger(change.value) || change.value < 0 || change.value > (activity.type === 'boolean' ? 1 : 1_000_000))
      throw new ApiError('INVALID', 'أدخل عددًا صحيحًا ضمن النطاق المسموح.')
    const key = change.challengeId + change.date
    const entries = data.days[key] ?? []
    const old = entries.find(item => item.activityId === change.activityId)
    checkVersion(old?.version ?? 0, change.expectedVersion)
    const result: Progress = {
      id: old?.id ?? crypto.randomUUID(), challengeId: change.challengeId, date: change.date, activityId: activity.id,
      activityVersion: activity.version, targetSnapshot: old?.targetSnapshot ?? activity.target,
      value: change.status === 'na' ? 0 : change.value, status: change.status, version: (old?.version ?? 0) + 1,
    }
    data.days[key] = [...entries.filter(item => item.activityId !== activity.id), result]
    data.requests[change.requestId] = result
    write(data)
    return result
  },
  async saveReflection(change) {
    const data = read()
    if (data.requests[change.requestId]) return data.requests[change.requestId] as Reflection
    checkDate(data, change.challengeId, change.date)
    const key = change.challengeId + change.date
    checkVersion(data.reflections[key]?.version ?? 0, change.expectedVersion)
    const result = { text: change.text, version: change.expectedVersion + 1 }
    data.reflections[key] = result
    data.requests[change.requestId] = result
    write(data)
    return result
  },
  async updateProfile(profile) {
    const data = read()
    if (profile.expectedShareProgress !== undefined && profile.expectedShareProgress !== data.users[0].shareProgress)
      throw new ApiError('CONFLICT', 'تغيّر إعداد المشاركة في جلسة أخرى. راجع اختيارك قبل الحفظ.')
    Object.assign(data.users[0], { displayName: profile.displayName, shareProgress: profile.shareProgress })
    write(data)
    return data.users[0]
  },
  async admin() {
    const { users, activities, memberships, challenges, invitations } = read()
    return { users, activities, memberships, invitations, challenges: challenges.map(item => ({
      ...item, status: lifecycle(item, dateKey(Date.now(), item.timezone)),
    })) }
  },
  async administer(action) {
    const data = read()
    let code: string | undefined
    switch (action.kind) {
      case 'challenge': {
        const existing = data.challenges.find(item => item.id === action.challenge.id)
        const result = { ...action.challenge, id: existing?.id ?? crypto.randomUUID(), status: 'upcoming' as const,
          createdAt: existing?.createdAt ?? new Date().toISOString() }
        let today
        try { today = dateKey(Date.now(), result.timezone) }
        catch { throw new ApiError('INVALID', 'أدخل منطقة زمنية صالحة.') }
        if (existing && lifecycle(existing, dateKey(Date.now(), existing.timezone)) !== 'upcoming' &&
          (existing.startDate !== result.startDate || existing.timezone !== result.timezone || existing.duration !== result.duration)) {
          throw new ApiError('INVALID', 'لا يمكن تغيير تواريخ التحدي بعد انطلاقه.')
        }
        if ((!existing || lifecycle(existing, dateKey(Date.now(), existing.timezone)) === 'upcoming') && result.startDate < today) {
          throw new ApiError('INVALID', 'ابدأ التحدي اليوم أو اختر تاريخًا قادمًا.')
        }
        if (existing && existing.startDate !== result.startDate) {
          data.activities = data.activities.map(item => item.challengeId === result.id ? { ...item, effectiveDate: result.startDate } : item)
        }
        data.challenges = [result, ...data.challenges.filter(item => item.id !== result.id)]
        if (!existing) {
          data.memberships.push({ challengeId: result.id, userId: currentUser.id, status: 'active' })
          if (action.seedDefaults) data.activities.push(...defaultActivities(result.id, result.startDate))
        }
        break
      }
      case 'activity': {
        const item = action.activity
        const selected = resolve(data, item.challengeId)
        const old = data.activities.filter(activity => activity.id === item.id && activity.challengeId === selected.id).at(-1)
        if (item.id && !old) throw new ApiError('NOT_FOUND', 'النشاط غير موجود في هذه الرحلة.')
        const today = dateKey(Date.now(), selected.timezone)
        const effectiveDate = today >= selected.startDate ? addDays(today, 1) : selected.startDate
        if (lifecycle(selected, effectiveDate) === 'completed') throw new ApiError('DAY_LOCKED', 'لا توجد أيام قادمة لتطبيق هذا التعديل.')
        data.activities.push({ ...item, id: old?.id ?? crypto.randomUUID(), version: (old?.version ?? 0) + 1,
          effectiveDate, target: item.type === 'boolean' ? 1 : item.target, unit: item.type === 'boolean' ? '' : item.unit })
        break
      }
      case 'user': {
        const person = data.users.find(item => item.id === action.userId)
        if (person && person.id !== currentUser.id) person.active = action.active
        break
      }
      case 'membership': {
        data.memberships = data.memberships.filter(row => row.challengeId !== action.challengeId || row.userId !== action.userId)
        data.memberships.push({ challengeId: action.challengeId, userId: action.userId, status: action.active ? 'active' : 'inactive' })
        break
      }
      case 'invite':
        code = crypto.randomUUID()
        data.invitations.push({ id: crypto.randomUUID(), challengeId: action.challengeId, expiresAt: action.expiresAt,
          maxUses: action.maxUses, usageCount: 0, active: true })
        break
      case 'revoke': {
        const invite = data.invitations.find(row => row.id === action.invitationId)
        if (invite) invite.active = false
        break
      }
    }
    write(data)
    return { code }
  },
  async registrationOpen() { return false },
  async beginLogin() {},
  async finishLogin() {},
  async logout() {},
}
