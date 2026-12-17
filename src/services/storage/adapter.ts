import type { AdminAction, AdminData, Participant, Progress, ProgressUpdate, Reflection, ReflectionUpdate, User, Workspace } from '../../types/domain'

export class ApiError extends Error {
  constructor(public code: string, message: string) { super(message) }
}

export interface Adapter {
  readonly demo: boolean
  workspace(challengeId?: string): Promise<Workspace>
  saveProgress(change: ProgressUpdate): Promise<Progress>
  saveReflection(change: ReflectionUpdate): Promise<Reflection>
  updateProfile(profile: Pick<User, 'displayName' | 'shareProgress'> & { expectedShareProgress?: boolean }): Promise<User>
  admin(): Promise<AdminData>
  administer(action: AdminAction): Promise<{ code?: string }>
  aggregate(challengeId: string): Promise<Participant[]>
  registrationOpen(): Promise<boolean>
  beginLogin(invite: string, redirect?: (url: string) => void): Promise<void>
  finishLogin(ticket: string): Promise<void>
  logout(): Promise<void>
}
