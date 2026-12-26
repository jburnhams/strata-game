// Turns a run into something to watch. Every pose is worked out from the time alone, which is what makes rewind exact.
import { sequence, type Sequence, type SequenceClip } from '../../engine'
import type { SoundName } from './assets'
import { HEADINGS, type Heading, type Run, type Solid } from './rules'

export type Pose = {
  /** Column and row, between squares while moving. */
  readonly x: number
  readonly y: number
  /** Degrees; it can pass 360 so that a turn never spins the long way. */
  readonly turn: number
  readonly lift: number
  /** 1 is the usual height. */
  readonly squash: number
  /** 0 to 1: how far the door has opened, and how high the splash is. */
  readonly door: number
  readonly splash: number
  /** 0 to 1: how far the gates have opened. */
  readonly open: number
}

export const degrees = (heading: Heading) => HEADINGS.indexOf(heading) * 90

const cue = (at: number, name: SoundName) => ({ at, name })

const ease = (t: number) => t * t * (3 - 2 * t)
const arc = (t: number) => Math.sin(Math.PI * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** The clip a card plays is at the card's own index; the clip after them all is the ending. */
export function tell(run: Run): Sequence<Pose> {
  const clips: SequenceClip<Pose>[] = []
  let turn = degrees(run.start.heading)
  const calm = { lift: 0, squash: 1, door: 0, splash: 0 }
  for (const { card, from, to, what } of run.moves) {
    const before = turn
    const quarter = (degrees(to.heading) - degrees(from.heading) + 360) % 360
    turn += quarter > 180 ? quarter - 360 : quarter
    const after = turn
    const still = { ...calm, open: Number(from.open) }
    const hop = card === 'jump' ? 0.6 : 0.08
    const [towardsX, towardsY] = [Math.sin((after * Math.PI) / 180), -Math.cos((after * Math.PI) / 180)]
    clips.push({
      seconds: what === 'splash' ? 0.9 : 0.7,
      cues: [cue(0, 'whir'), ...(what === 'bump' ? [cue(0.7, 'bump')] : what === 'splash' ? [cue(0.7, 'splash')] : [])],
      pose: t => {
        const goes = from.x !== to.x || from.y !== to.y
        // Facing comes first, so a turn is seen to be finished before any step begins.
        const facing = before === after ? 0 : goes || what === 'bump' ? 0.4 : 0.8
        const spun = facing === 0 ? 1 : ease(Math.min(1, t / facing))
        const moved = facing === 0.8 ? 0 : Math.max(0, (t - facing) / (1 - facing))
        const pose = {
          ...still,
          turn: mix(before, after, spun),
          open: mix(Number(from.open), Number(to.open), Math.max(0, moved - 0.7) / 0.3),
        }
        if (what === 'bump') {
          const lean = 0.32 * arc(moved)
          return { ...pose, x: from.x + towardsX * lean, y: from.y + towardsY * lean, squash: 1 - 0.3 * arc(moved) }
        }
        const x = mix(from.x, to.x, ease(moved))
        const y = mix(from.y, to.y, ease(moved))
        if (what === 'splash') {
          const under = Math.max(0, moved - 0.5) * 2
          return { ...pose, x, y, lift: 0.35 * arc(Math.min(1, moved * 2)) - 0.45 * ease(under), splash: arc(under) }
        }
        return { ...pose, x, y, lift: goes ? hop * arc(moved) : 0 }
      },
    })
  }
  const end = { ...calm, open: Number(run.place.open), x: run.place.x, y: run.place.y, turn }
  clips.push({
    seconds: 1.3,
    cues: run.end === 'delivered' ? [cue(0, 'bell'), cue(0.35, 'cheer')] : run.end === 'splash' ? [] : [cue(0.1, 'puzzled')],
    pose: t => {
      if (run.end === 'delivered') return { ...end, door: ease(Math.min(1, t * 2)), lift: 0.3 * Math.abs(Math.sin(2 * Math.PI * t)) }
      if (run.end === 'splash') return { ...end, lift: -0.45 + 0.06 * Math.sin(4 * Math.PI * t) }
      return { ...end, turn: turn + 35 * Math.sin(2 * Math.PI * t) } // a puzzled look left and right
    },
  })
  return sequence(clips)
}

const BUMPED: Record<Solid, string> = {
  T: 'A tree was in the way.',
  H: 'A house was in the way.',
  L: 'A log was in the way.',
  X: 'The gate was shut.',
  edge: 'That is the edge of the island.',
}

/** What happened, and after a miss, what was in the way and where the parcel goes. */
export function ending({ end, moves }: Run): string {
  if (end === 'delivered') return 'Delivered!'
  if (end === 'stopped short') return 'The cards ran out, and she is not on the red doormat yet.'
  const what = end === 'splash' ? 'Splash! She went in the water.' : `Bump! ${BUMPED[moves.at(-1)!.hit!]}`
  return `${what} The parcel goes to the red doormat.`
}
