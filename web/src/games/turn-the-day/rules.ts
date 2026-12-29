// Turn the Day rules mirroring `src/strata_game/turn_the_day.py` (parity checked against `mocks/turn-the-day-runs.json`).

export const DAY = 1440
export const HALF = 720

export type AskKind = 'at' | 'after' | 'before'

export type SlipKind =
  | 'other half of the day'
  | 'follows a wrong one'
  | 'did not count on'
  | 'went the wrong way'
  | 'hands swapped'
  | 'wrong hour'
  | 'past and to'

export type Bell = {
  readonly job: string
  readonly says: string
  readonly answer: number
  readonly ask: AskKind
  readonly ticket: string
  readonly to: number | null
  readonly gap: number
}

export type Day = {
  readonly id: string
  readonly name: string
  readonly bells: readonly Bell[]
  readonly step: number
  readonly halves: boolean
  readonly start: number
  readonly steps: number
}

const HOURS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'] as const
const PAST: Readonly<Record<number, string>> = { 5: 'five', 10: 'ten', 15: 'quarter', 20: 'twenty', 25: 'twenty-five', 30: 'half' }

const wrap = (minutes: number, span: number) => ((minutes % span) + span) % span

/** How many minutes late a bell is (0 is right, negative is early). */
export function late(day: Day, bell: Bell, rung: number): number {
  if (day.halves) return rung - bell.answer
  const roundFace = wrap(rung - bell.answer, HALF)
  return roundFace > HALF / 2 ? roundFace - HALF : roundFace
}

/** Resolve a bell time into the intended half of the day when the dial hides AM/PM. */
export function resolveBellTime(day: Day, bell: Bell, rung: number): number {
  return day.halves ? rung : wrap(bell.answer + late(day, bell, rung), DAY)
}

export function judge(day: Day, plan: readonly number[]): number[] {
  return day.bells.map((bell, i) => late(day, bell, plan[i]!))
}

function swapped(time: number): number | null {
  const mod = wrap(time, HALF)
  const hour = Math.floor(mod / 60)
  const minute = mod % 60
  return minute !== hour * 5 ? (Math.floor(minute / 5) % 12) * 60 + hour * 5 : null
}

/** Recognise a characteristic clock-reading slip for bell `which`, matching Python's `slip()`. */
export function slip(day: Day, which: number, plan: readonly number[]): SlipKind | null {
  const bell = day.bells[which]!
  const rung = plan[which]!
  if (late(day, bell, rung) === 0) return null

  const same = (time: number | null) => time !== null && wrap(time, HALF) === wrap(rung, HALF)

  if (day.halves && same(bell.answer)) return 'other half of the day'
  if (bell.to !== null) {
    const base = plan[bell.to]!
    const target = bell.ask === 'after' ? bell.gap : -bell.gap
    if (late(day, day.bells[bell.to]!, base) !== 0 && same(base + target)) return 'follows a wrong one'
    if (same(day.bells[bell.to]!.answer)) return 'did not count on'
    if (same(day.bells[bell.to]!.answer - target)) return 'went the wrong way'
  }
  if (same(swapped(bell.answer))) return 'hands swapped'
  const past = wrap(bell.answer, 60)
  if (past !== 0 && same(bell.answer + (past <= 30 ? 60 : -60))) return 'wrong hour'
  if (past !== 0 && past !== 30 && same(bell.answer + (past > 30 ? 60 - 2 * past : -2 * past))) return 'past and to'
  return null
}

/** Indices of bells that swing loose after a miss: right bells stay, and a bell only following a wrong parent stays. */
export function looseBells(day: Day, plan: readonly number[]): number[] {
  const misses = judge(day, plan)
  return day.bells.map((_bell, i) => i).filter(i => misses[i]! !== 0 && slip(day, i, plan) !== 'follows a wrong one')
}

export function stepTime(current: number, deltaSteps: number, step: number): number {
  return wrap(current + deltaSteps * step, DAY)
}

export function jumpHour(current: number, deltaHours: number): number {
  return wrap(current + deltaHours * 60, DAY)
}

export function toggleHalf(current: number): number {
  return wrap(current + HALF, DAY)
}

export function formatClock(minutes: number, halves: boolean): string {
  const mod = wrap(minutes, DAY)
  const hour24 = Math.floor(mod / 60)
  const hour12 = hour24 % 12 || 12
  const min = String(mod % 60).padStart(2, '0')
  return halves ? `${hour12}:${min} ${mod < HALF ? 'am' : 'pm'}` : `${hour12}:${min}`
}

export function spokenTime(minutes: number): string {
  const mod = wrap(minutes, HALF)
  const hour = Math.floor(mod / 60)
  const minute = mod % 60
  if (minute === 0) return `${HOURS[hour]} o'clock`
  if (minute <= 30) return `${PAST[minute] ?? `${minute} minutes`} past ${HOURS[hour]}`
  return `${PAST[60 - minute] ?? `${60 - minute} minutes`} to ${HOURS[(hour + 1) % 12]}`
}
