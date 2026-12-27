// Turns a run into something to watch. Every pose is worked out from the time alone, which is what makes rewind exact.
import { sequence, type Sequence, type SequenceClip } from '../../engine'
import type { SoundName } from './assets'
import { type End, HEADINGS, type Heading, type Run } from './rules'

export type Pose = {
  /** Column and row, between squares while moving. */
  readonly x: number
  readonly y: number
  /** Degrees; it can pass 360 so that a turn never spins the long way. */
  readonly turn: number
  readonly lift: number
  /** 1 is the usual height. */
  readonly squash: number
  /** The doormats that have their parcel, and the one whose door is opening: 0 to 1. */
  readonly given: string
  readonly at: string
  readonly door: number
  /** 0 to 1: how high the splash is. */
  readonly splash: number
  /** 0 to 1: how far the gates have opened. */
  readonly open: number
  /** Degrees she leans forwards about her middle, or backwards below 0: -90 is flat on her back. */
  readonly tilt: number
  /** Degrees she rolls about her own upright line, which on her back is from side to side. */
  readonly rock: number
  /** Degrees each arm is raised. */
  readonly left: number
  readonly right: number
}

/** Standing still. */
export const CALM = { lift: 0, squash: 1, given: '', at: '', door: 0, splash: 0, open: 0, tilt: 0, rock: 0, left: 0, right: 0 }

export const degrees = (heading: Heading) => HEADINGS.indexOf(heading) * 90

const cue = (at: number, name: SoundName) => ({ at, name })

const ease = (t: number) => t * t * (3 - 2 * t)
const arc = (t: number) => Math.sin(Math.PI * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

const wave = (t: number, times: number) => Math.sin(2 * Math.PI * times * t)
/** How far `t` is through the stretch from `a` to `b`, 0 before it and 1 after. */
const part = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)))
/** 0 at both ends and 1 between, so a wobble starts and stops still. */
const fade = (t: number, edge = 0.12) => Math.min(1, t / edge, (1 - t) / edge)

/** How far short of a whole step the edge of the island is. */
const BRINK = 0.5

/** How far down the sea is, where falling off ends. */
export const SEA = -2.2

/** What is seen at the end. `end` is where she stands, and `ahead` a step in squares the way she faces. */
type Ending = (end: Pose, ahead: readonly [x: number, y: number]) => SequenceClip<Pose>

const along = (end: Pose, [dx, dy]: readonly [number, number], by: number) => ({ x: end.x + dx * by, y: end.y + dy * by })

/** The short way round from where she faces to facing the player, in degrees. */
const toPlayer = (end: Pose) => ((((180 - end.turn) % 360) + 540) % 360) - 180

/** Flat on her back, waggling like a tortoise. */
const tortoise: Ending = end => ({
  seconds: 2.8,
  cues: [cue(0.14, 'bump'), cue(0.22, 'stuck')],
  pose: t => {
    const down = part(t, 0, 0.14)
    const waggle = fade(part(t, 0.16, 1))
    return {
      ...end,
      tilt: -92 * down * down + 10 * arc(part(t, 0.14, 0.24)) + 7 * waggle * wave(t, 5),
      lift: -0.06 * down + 0.12 * arc(part(t, 0.14, 0.24)),
      rock: 26 * waggle * wave(t, 4),
      turn: end.turn + 40 * ease(part(t, 0.2, 1)),
      left: 70 * down + 60 * waggle * wave(t, 9),
      right: 70 * down - 60 * waggle * wave(t, 9),
    }
  },
})

/** Tries the same thing twice more, harder, then has to be cross about it. */
const again: Ending = (end, ahead) => ({
  seconds: 2.7,
  cues: [cue(0.2, 'bump'), cue(0.46, 'bump'), cue(0.62, 'huff')],
  pose: t => {
    const knock = arc(part(t, 0.1, 0.3)) + 1.15 * arc(part(t, 0.36, 0.56))
    const cross = part(t, 0.62, 1)
    return {
      ...end,
      ...along(end, ahead, 0.3 * knock - 0.12 * arc(cross)),
      squash: 1 - 0.3 * knock + 0.06 * fade(cross) * wave(cross, 4),
      tilt: 14 * knock,
      turn: end.turn + toPlayer(end) * ease(part(cross, 0, 0.35)) + 24 * fade(cross) * wave(cross, 3), // complains to the player
      left: 35 * fade(cross),
      right: 35 * fade(cross),
    }
  },
})

/** Stamps up and down with both arms in the air. */
const tantrum: Ending = end => ({
  seconds: 2.4,
  cues: [cue(0.05, 'grumble')],
  pose: t => {
    const rage = fade(t)
    const stamp = Math.abs(wave(t, 3.5))
    return {
      ...end,
      lift: 0.16 * rage * stamp,
      squash: 1 - 0.16 * rage * (1 - stamp),
      turn: end.turn + toPlayer(end) * ease(part(t, 0, 0.25)),
      rock: 12 * rage * wave(t, 7),
      left: rage * (110 + 35 * wave(t, 7)),
      right: rage * (110 - 35 * wave(t, 7)),
    }
  },
})

/** Down from the edge, `from` a share of the clip on, into the sea at 0.9 and on under it. */
const drop = (t: number, from: number) => {
  const fall = Math.max(0, (t - from) / (0.9 - from))
  return { lift: SEA * fall * fall, splash: arc(part(t, 0.9, 1)) }
}

/** Teeters with her arms going round, tips over, and tumbles into the sea. */
const topple: Ending = (end, ahead) => ({
  seconds: 3.4,
  cues: [cue(0.02, 'puzzled'), cue(0.36, 'scream'), cue(0.9, 'splash')],
  pose: t => {
    const teeter = fade(part(t, 0, 0.36), 0.2)
    const over = part(t, 0.34, 0.5)
    return {
      ...end,
      ...along(end, ahead, 0.75 * ease(over)),
      ...drop(t, 0.42),
      tilt: 16 * teeter * wave(t, 6) + 500 * over * part(t, 0.34, 0.95),
      left: 90 * part(t, 0, 0.08) + 80 * wave(t, 8) * part(t, 0, 0.08),
      right: 90 * part(t, 0, 0.08) - 80 * wave(t, 8) * part(t, 0, 0.08),
    }
  },
})

/** Walks on over nothing, stops, looks down, looks at the player, and only then falls. */
const lookDown: Ending = (end, ahead) => ({
  seconds: 3.6,
  cues: [cue(0, 'whir'), cue(0.32, 'puzzled'), cue(0.54, 'scream'), cue(0.9, 'splash')],
  pose: t => {
    return {
      ...end,
      ...along(end, ahead, 0.8 * ease(part(t, 0, 0.2))),
      ...drop(t, 0.54),
      tilt: 32 * arc(part(t, 0.22, 0.36)),
      turn: end.turn + toPlayer(end) * ease(part(t, 0.36, 0.48)),
      left: 150 * ease(part(t, 0.5, 0.58)),
      right: 150 * ease(part(t, 0.5, 0.58)),
    }
  },
})

/** Sits in the pond, slapping the water. */
const soaked: Ending = end => ({
  seconds: 2.2,
  cues: [cue(0.15, 'grumble')],
  pose: t => ({
    ...end,
    lift: -0.45 + 0.06 * wave(t, 2),
    left: fade(t) * (45 + 45 * wave(t, 5)),
    right: fade(t) * (45 - 45 * wave(t, 5)),
  }),
})

/** Comes up floating on her back, going slowly round. */
const afloat: Ending = end => ({
  seconds: 2.6,
  cues: [cue(0.2, 'stuck')],
  pose: t => {
    const up = ease(part(t, 0, 0.3))
    return {
      ...end,
      lift: -0.45 + 0.04 * wave(t, 2),
      tilt: -90 * up,
      turn: end.turn + 100 * ease(t),
      left: up * (60 + 50 * wave(t, 4)),
      right: up * (60 - 50 * wave(t, 4)),
    }
  },
})

/** A puzzled look left and right. */
const puzzled: Ending = end => ({
  seconds: 1.3,
  cues: [cue(0.1, 'puzzled')],
  pose: t => ({ ...end, turn: end.turn + 35 * wave(t, 1) }),
})

/** Both arms out: where is it, then? */
const shrug: Ending = end => ({
  seconds: 1.9,
  cues: [cue(0.15, 'huff')],
  pose: t => ({
    ...end,
    lift: 0.05 * arc(part(t, 0.1, 0.5)),
    tilt: -14 * fade(t, 0.25),
    turn: end.turn + 20 * wave(t, 1),
    left: 85 * fade(t, 0.2),
    right: 85 * fade(t, 0.2),
  }),
})

/** Every dance opens the door first. */
const dance =
  (seconds: number, name: SoundName, steps: (t: number, end: Pose) => Partial<Pose>): Ending =>
  end => ({
    seconds,
    cues: [cue(0, 'bell'), cue(0.2, name)],
    pose: t => ({ ...end, door: ease(Math.min(1, t * 3)), ...steps(part(t, 0.15, 1), end) }),
  })

const twirl = dance(2.6, 'cheer', (t, end) => ({
  lift: 0.3 * Math.abs(wave(t, 1.5)),
  turn: end.turn + 720 * ease(t),
  left: 150 * fade(t),
  right: 150 * fade(t),
}))

const disco = dance(3, 'dance', (t, end) => ({
  lift: 0.1 * fade(t) * Math.abs(wave(t, 4)),
  squash: 1 - 0.1 * fade(t) * Math.abs(wave(t, 4)),
  turn: end.turn + toPlayer(end) * ease(part(t, 0, 0.2)) + 38 * fade(t) * wave(t, 2),
  tilt: 8 * fade(t) * wave(t, 4),
  left: fade(t) * (80 + 75 * wave(t, 2)),
  right: fade(t) * (80 - 75 * wave(t, 2)),
}))

const backflip = dance(2.6, 'cheer', t => ({
  lift: 0.9 * arc(part(t, 0.15, 0.6)) + 0.18 * arc(part(t, 0.62, 0.8)),
  squash: 1 - 0.25 * arc(part(t, 0, 0.15)) - 0.2 * arc(part(t, 0.58, 0.7)),
  tilt: -360 * ease(part(t, 0.18, 0.58)),
  left: 150 * fade(t),
  right: 150 * fade(t),
}))

/** The ways each end can be told, taken in turn. */
export const ENDINGS = {
  delivered: [twirl, disco, backflip],
  'stopped short': [puzzled, shrug],
  'too soon': [shrug, puzzled],
  bump: [tortoise, again, tantrum],
  edge: [topple, lookDown],
  splash: [soaked, afloat],
} as const satisfies Record<End | 'edge', readonly Ending[]>

/** She gets there, the door opens for a parcel, and she hops. */
function giving(clip: SequenceClip<Pose>, at: string): SequenceClip<Pose> {
  const there = clip.seconds / (clip.seconds + 0.7)
  return {
    seconds: clip.seconds + 0.7,
    cues: [...clip.cues!.map(({ at, name }) => ({ at: at * there, name })), cue(there, 'bell')],
    pose: t => {
      const after = part(t, there, 1)
      const pose = clip.pose(part(t, 0, there))
      return { ...pose, at, door: ease(after), lift: pose.lift + 0.18 * arc(after), left: 120 * arc(after), right: 120 * arc(after) }
    },
  }
}

/** The clip a card plays is at the card's own index; the clip after them all is the ending, a different one for each `go`. */
export function tell(run: Run, go = 0): Sequence<Pose> {
  const clips: SequenceClip<Pose>[] = []
  let turn = degrees(run.start.heading)
  for (const [at, { card, from, to, what, hit, reach = 1 }] of run.moves.entries()) {
    const before = turn
    const quarter = (degrees(to.heading) - degrees(from.heading) + 360) % 360
    turn += quarter > 180 ? quarter - 360 : quarter
    const after = turn
    const still = { ...CALM, open: Number(from.open), given: from.got }
    // A parcel given on the way is a moment of its own; the last one is the ending.
    const gives = to.got !== from.got && !(run.end === 'delivered' && at === run.moves.length - 1)
    const hop = card === 'jump' ? 0.6 : 0.08
    const [towardsX, towardsY] = [Math.sin((after * Math.PI) / 180), -Math.cos((after * Math.PI) / 180)]
    const clip: SequenceClip<Pose> = {
      seconds: what === 'splash' ? 0.9 : 0.7,
      cues: [cue(0, 'whir'), ...(what === 'bump' && hit !== 'edge' ? [cue(0.7, 'bump')] : what === 'splash' ? [cue(0.7, 'splash')] : [])],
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
        if (hit === 'edge') {
          const to = (reach - BRINK) * ease(moved)
          return { ...pose, x: from.x + towardsX * to, y: from.y + towardsY * to, lift: hop * arc(moved) }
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
    }
    clips.push(
      gives
        ? giving(
            clip,
            to.got.split('').find(mark => !from.got.includes(mark))!,
          )
        : clip,
    )
  }
  const last = run.moves.at(-1)
  const off = last?.hit === 'edge'
  const ahead = [Math.sin((turn * Math.PI) / 180), -Math.cos((turn * Math.PI) / 180)] as const
  // The parcel that the last card gives is still to come: the ending opens that door.
  const gave = last && last.from.got !== last.to.got
  const { got } = run.place
  const given = run.end === 'delivered' && gave ? got.replace(run.mat, '') : got
  const end = { ...CALM, given, at: run.mat, open: Number(run.place.open), x: run.place.x, y: run.place.y, turn }
  const ways: readonly Ending[] = ENDINGS[off ? 'edge' : run.end]
  const at = off ? { ...end, ...along(end, ahead, last.reach! - BRINK) } : run.end === 'splash' ? { ...end, lift: -0.45 } : end
  clips.push(ways[go % ways.length]!(at, ahead))
  return sequence(clips)
}
