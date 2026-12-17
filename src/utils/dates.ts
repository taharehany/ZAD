import type { Challenge, Lifecycle } from '../types/domain'

const dateFormats = new Map<string, Intl.DateTimeFormat>()

export function dateKey(value: Date | number, timezone: string) {
  let format = dateFormats.get(timezone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
    dateFormats.set(timezone, format)
  }
  const parts = Object.fromEntries(format.formatToParts(value).map(part => [part.type, part.value]))
  return [parts.year, parts.month, parts.day].join('-')
}

export function addDays(key: string, days: number) {
  const date = new Date(key + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function dayDifference(start: string, end: string) {
  return Math.round((Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86_400_000)
}

export function lifecycle(challenge: Pick<Challenge, 'startDate' | 'duration'>, today: string): Lifecycle {
  const offset = dayDifference(challenge.startDate, today)
  if (offset < 0) return 'upcoming'
  return offset >= challenge.duration ? 'completed' : 'active'
}

export function clockAt(now: number, timezone: string) {
  const date = dateKey(now, timezone)
  let left = now
  let right = now + 36 * 3_600_000
  while (left + 1 < right) {
    const middle = Math.floor((left + right) / 2)
    if (dateKey(middle, timezone) === date) left = middle
    else right = middle
  }
  return { date, closesAt: new Date(right).toISOString(), serverTime: new Date(now).toISOString() }
}

const numbers = new Intl.NumberFormat('ar-EG')
const arabicDates = new Map<string, Intl.DateTimeFormat>()
export const arNumber = (value: number) => numbers.format(value)
export function arDate(key: string, options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) {
  const id = JSON.stringify(options)
  let format = arabicDates.get(id)
  if (!format) {
    format = new Intl.DateTimeFormat('ar-EG', { ...options, timeZone: 'UTC' })
    arabicDates.set(id, format)
  }
  return format.format(new Date(key + 'T12:00:00Z'))
}
