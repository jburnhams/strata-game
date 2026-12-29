// Pure timeline builder turning a planned day into a rewindable `Sequence<DayFrame>`.

import { type Sequence, sequence, type SequenceClip } from '../../engine'
import { type BakeryMode, type Mood, placeForJob, type TownBeat, type TownDocument } from '../../town'
import { type Day, HALF, late, resolveBellTime } from './rules'

export type OutcomeKind = 'right' | 'late' | 'early' | 'wrong_half' | 'clash'

export type BellOutcome = {
  readonly index: number
  readonly job: string
  readonly rung: number
  readonly offBy: number
  readonly kind: OutcomeKind
  readonly placeId: string
  readonly note: string
}

export type DayFrame = {
  readonly activeIndex: number | null
  readonly headline: string
  readonly outcomes: readonly BellOutcome[]
  readonly beat: TownBeat
}

const BADGE_COLOUR: Readonly<Record<OutcomeKind, string>> = {
  right: '#34a853',
  late: '#e08d22',
  early: '#5d86c4',
  wrong_half: '#7a58b8',
  clash: '#d64040',
}

/** Classify every bell's outcome as pure data (right, late, early, wrong half, or clashing with another bell). */
export function planOutcome(day: Day, plan: readonly number[], town: TownDocument): BellOutcome[] {
  const sorted = plan.map((rung, index) => ({ index, rung }))
  const clashing = new Set<number>()
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const a = sorted[i]!
      const b = sorted[j]!
      const diff = day.halves
        ? Math.abs(a.rung - b.rung)
        : Math.min(Math.abs(a.rung - b.rung) % HALF, HALF - (Math.abs(a.rung - b.rung) % HALF))
      if (diff <= 10) {
        clashing.add(a.index)
        clashing.add(b.index)
      }
    }
  }

  return day.bells.map((bell, index) => {
    const rung = resolveBellTime(day, bell, plan[index]!)
    const offBy = late(day, bell, rung)
    const place = placeForJob(town, bell.job)
    let kind: OutcomeKind = 'right'
    if (clashing.has(index) && offBy !== 0) kind = 'clash'
    else if (day.halves && Math.abs(offBy) >= 360) kind = 'wrong_half'
    else if (offBy > 0) kind = 'late'
    else if (offBy < 0) kind = 'early'
    return { index, job: bell.job, rung, offBy, kind, placeId: place.id, note: place.bell_note }
  })
}

const moodOf = (kind: OutcomeKind): Mood => {
  if (kind === 'right') return 'pleased'
  if (kind === 'early') return 'yawn'
  if (kind === 'clash' || kind === 'wrong_half') return 'startled'
  return 'grumpy'
}

const bakeryModeOf = (o: BellOutcome): BakeryMode => {
  if (o.kind === 'right') return 'on_time'
  if (o.offBy < 0) return 'too_early'
  return 'too_late'
}

const lineFor = (o: BellOutcome): string => {
  if (o.placeId === 'bakery') {
    if (o.kind === 'right') return 'The bakery opens: warm bread for everyone!'
    if (o.offBy < 0) return 'The bakery opens: too dark and empty — the baker is cross!'
    return 'The bakery opens: hungry customers queuing outside — it’s still shut!'
  }
  if (o.kind === 'right') return `${o.job}: right on time!`
  if (o.kind === 'late') return `${o.job}: running late!`
  if (o.kind === 'early') return `${o.job}: way too early!`
  if (o.kind === 'wrong_half') return `${o.job}: wrong half of the day!`
  return `${o.job}: everything at once!`
}

/** Build a pure, rewindable sequence running the town through every bell in chronological order. */
export function tellDay(day: Day, plan: readonly number[], town: TownDocument, free = false): Sequence<DayFrame> {
  const outcomes: BellOutcome[] = free
    ? day.bells.map((bell, index) => {
        const place = placeForJob(town, bell.job)
        return {
          index,
          job: bell.job,
          rung: resolveBellTime(day, bell, plan[index]!),
          offBy: 0,
          kind: 'right',
          placeId: place.id,
          note: place.bell_note,
        }
      })
    : planOutcome(day, plan, town)
  const order = [...outcomes].sort((a, b) => a.rung - b.rung)
  const clips: SequenceClip<DayFrame>[] = []
  let prevNode = 'sq_center'
  let prevMinutes = day.start

  for (const item of order) {
    const place = town.places[item.placeId]!
    const isBakery = place.id === 'bakery'
    const startMin = prevMinutes
    const endMin = item.rung
    const fromNode = prevNode
    clips.push({
      seconds: isBakery ? 4.8 : 2.2,
      cues: [{ at: 0.45, name: item.kind === 'right' ? `bell:${item.note}` : 'miss' }],
      pose: progress => ({
        activeIndex: item.index,
        headline: isBakery ? lineFor(item) : free ? `${item.job}: ding dong!` : lineFor(item),
        outcomes,
        beat: {
          minutes: startMin + (endMin - startMin) * Math.min(1, progress * (isBakery ? 2.2 : 1.4)),
          focus: place.id,
          ...(isBakery
            ? { bakery: { mode: bakeryModeOf(item), progress } }
            : {
                walker: {
                  fromNode,
                  toNode: place.approach_node_id,
                  progress: Math.min(1, progress * 1.5),
                  mood: progress > 0.65 ? moodOf(item.kind) : 'walk',
                },
                badge: { placeId: place.id, colour: BADGE_COLOUR[item.kind] },
              }),
        },
      }),
    })
    prevNode = place.approach_node_id
    prevMinutes = endMin
  }

  const allRight = outcomes.every(o => o.kind === 'right')
  clips.push({
    seconds: 1.4,
    cues: [{ at: 0.1, name: allRight ? 'cheer' : 'retry' }],
    pose: () => ({
      activeIndex: null,
      headline: free ? 'What a lovely day!' : allRight ? 'Every bell rang right on time!' : 'Fix the loose bells and pull again.',
      outcomes,
      beat: {
        minutes: prevMinutes,
        focus: 'overview',
        walker: {
          fromNode: prevNode,
          toNode: prevNode,
          progress: 1,
          mood: allRight ? 'pleased' : 'grumpy',
        },
      },
    }),
  })
  return sequence(clips)
}
