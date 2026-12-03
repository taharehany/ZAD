export type Role = 'admin' | 'participant'
export type ActivityType = 'boolean' | 'counter' | 'pages' | 'verses' | 'minutes' | 'custom'
export type DayState = 'complete' | 'partial' | 'missed' | 'current' | 'locked' | 'excused'
export type Lifecycle = 'upcoming' | 'active' | 'completed'
export type ProgressStatus = 'recorded' | 'na'

export interface User {
  id: string
  displayName: string
  username: string
  avatar: string
  role: Role
  active: boolean
  shareProgress: boolean
  createdAt: string
}

export interface Challenge {
  id: string
  name: string
  description: string
  startDate: string
  duration: number
  timezone: string
  status: Lifecycle
  createdAt: string
}

export interface Activity {
  id: string
  challengeId: string
  category: string
  title: string
  type: ActivityType
  target: number
  unit: string
  sortOrder: number
  version: number
  active: boolean
  effectiveDate: string
}

export interface Progress {
  id: string
  challengeId: string
  date: string
  activityId: string
  activityVersion: number
  targetSnapshot: number
  value: number
  status: ProgressStatus
  version: number
}

export interface Reflection { text: string; version: number }
export interface DayRecord { date: string; activities: Activity[]; progress: Progress[]; reflection?: Reflection | null }
export interface ServerClock { date: string; closesAt: string; serverTime: string }
export interface Workspace {
  user: User
  challenges: Challenge[]
  challenge: Challenge | null
  clock: ServerClock | null
  days: DayRecord[]
  participants: Participant[]
}
export interface DaySummary {
  date: string
  state: DayState
  completion: number
  completed: number
  eligible: number
}
export interface Participant {
  id: string
  displayName: string
  avatar: string
  completion: number
  streak: number
  completedDays: number
  heatmap: number[]
}
export interface UpdateBase { challengeId: string; date: string; expectedVersion: number; requestId: string }
export interface ProgressUpdate extends UpdateBase { activityId: string; status: ProgressStatus; value: number }
export interface ReflectionUpdate extends UpdateBase { text: string }
export interface Invitation { id: string; challengeId: string; expiresAt: string; maxUses: number; usageCount: number; active: boolean }
export interface AdminData {
  users: User[]
  challenges: Challenge[]
  activities: Activity[]
  invitations: Invitation[]
  memberships: { challengeId: string; userId: string; status: string }[]
}
export type AdminAction =
  | { kind: 'challenge'; challenge: Omit<Challenge, 'status' | 'createdAt'>; seedDefaults: boolean }
  | { kind: 'activity'; activity: Omit<Activity, 'version' | 'effectiveDate'> }
  | { kind: 'user'; userId: string; active: boolean }
  | { kind: 'membership'; challengeId: string; userId: string; active: boolean }
  | { kind: 'invite'; challengeId: string; expiresAt: string; maxUses: number }
  | { kind: 'revoke'; invitationId: string }
