// Turns a run into something to watch. Every pose is worked out from the time alone, which is what makes rewind exact.
import { sequence, type Sequence, type SequenceClip } from '../../engine'
import type { SoundName } from './assets'
import { type End, type Hazard, HEADINGS, type Heading, type Run, type Spot } from './rules'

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
  /** 1 is her usual size. */
  readonly size: number
  /** The things she carries, and one on its way from its square to her: 0 to 1. */
  readonly kit: string
  readonly taking: string
  readonly taken: number
  /** The hazards dealt with, and the one that she is at, as `spot` writes them. */
  readonly done: string
  readonly foe: string
  /** 0 to 1: how far that one has turned to her, been dealt with, and done its worst. */
  readonly notice: number
  readonly calm: number
  readonly act: number
  /** 0 to 1: the dragon's breath, and how long there has been smoke, which is gone again at 1. */
  readonly flame: number
  readonly smoke: number
}

export const spot = (x: number, y: number) => `(${x},${y})`

/** Standing still. */
export const CALM = {
  lift: 0,
  squash: 1,
  given: '',
  at: '',
  door: 0,
  splash: 0,
  open: 0,
  tilt: 0,
  rock: 0,
  left: 0,
  right: 0,
  size: 1,
  kit: '',
  taking: '',
  taken: 0,
  done: '',
  foe: '',
  notice: 0,
  calm: 0,
  act: 0,
  flame: 0,
  smoke: 0,
}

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

/** How far short of a dragon she stops. */
const HALT = 0.6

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

/** The dragon breathes on her. She stands there smoking, and then goes over backwards. */
const toasted: Ending = end => ({
  seconds: 3.4,
  cues: [cue(0.08, 'whoosh'), cue(0.2, 'sizzle'), cue(0.72, 'thud'), cue(0.76, 'stuck')],
  pose: t => {
    const heat = fade(part(t, 0.1, 0.42), 0.2)
    const over = part(t, 0.62, 0.72)
    return {
      ...end,
      act: fade(part(t, 0, 0.45), 0.2),
      flame: heat,
      rock: 10 * heat * wave(t, 24),
      left: 140 * part(t, 0.1, 0.15) * (1 - part(t, 0.42, 0.5)),
      right: 140 * part(t, 0.1, 0.15) * (1 - part(t, 0.42, 0.5)),
      smoke: part(t, 0.4, 1),
      tilt: -90 * over * over,
      squash: 1 - 0.15 * arc(part(t, 0.72, 0.8)),
    }
  },
})

/** Swallowed whole; then the dragon burps, and out she comes. */
const swallowed: Ending = (end, ahead) => ({
  seconds: 3.8,
  cues: [cue(0.06, 'puzzled'), cue(0.2, 'pop'), cue(0.56, 'burp'), cue(0.8, 'bump'), cue(0.84, 'grumble')],
  pose: t => {
    const inside = ease(part(t, 0.08, 0.2)) - ease(part(t, 0.56, 0.66))
    const out = part(t, 0.56, 0.8)
    const chew = fade(part(t, 0.22, 0.54))
    return {
      ...end,
      ...along(end, ahead, 0.55 * inside),
      size: 1 - 0.98 * inside,
      lift: 0.55 * inside + 1.1 * arc(out),
      tilt: -720 * ease(out),
      act: 0.6 * arc(part(t, 0, 0.2)) + chew * (0.6 + 0.4 * wave(t, 7)) + arc(part(t, 0.52, 0.7)),
      squash: 1 - 0.4 * arc(part(t, 0.8, 0.88)),
      turn: end.turn + 50 * fade(part(t, 0.84, 1)) * wave(part(t, 0.84, 1), 2),
    }
  },
})

/** A big breath in, and she is blown right off the island. */
const blown: Ending = (end, ahead) => ({
  seconds: 3.6,
  cues: [cue(0.02, 'puzzled'), cue(0.3, 'whoosh'), cue(0.36, 'scream'), cue(0.9, 'splash')],
  pose: t => {
    const flight = part(t, 0.32, 0.9)
    return {
      ...end,
      ...along(end, ahead, 0.12 * arc(part(t, 0.05, 0.3)) - 5 * flight),
      act: 0.7 * part(t, 0.02, 0.28) * (1 - part(t, 0.3, 0.5)),
      lift: 1.7 * arc(Math.min(1, flight * 1.2)) + SEA * part(flight, 0.8, 1) ** 2,
      tilt: -900 * flight,
      left: 150 * part(t, 0.3, 0.36) + 30 * wave(t, 9),
      right: 150 * part(t, 0.3, 0.36) - 30 * wave(t, 9),
      splash: arc(part(t, 0.9, 1)),
    }
  },
})

/** Hops round and round from foot to foot. */
const hotFoot: Ending = end => ({
  seconds: 2.8,
  cues: [cue(0, 'sizzle'), cue(0.12, 'stuck')],
  pose: t => {
    const heat = fade(t)
    return {
      ...end,
      lift: 0.42 * heat * Math.abs(wave(t, 4.5)),
      turn: end.turn + 540 * t,
      rock: 14 * heat * wave(t, 4.5),
      left: heat * (100 + 60 * wave(t, 9)),
      right: heat * (100 - 60 * wave(t, 9)),
      smoke: t,
    }
  },
})

/** Trembles, goes up like a rocket, and comes down with a bump. */
const rocket: Ending = end => ({
  seconds: 3.4,
  cues: [cue(0, 'sizzle'), cue(0.26, 'whoosh'), cue(0.3, 'scream'), cue(0.8, 'thud')],
  pose: t => {
    const up = part(t, 0.25, 0.8)
    return {
      ...end,
      lift: 3 * arc(up),
      turn: end.turn + 1080 * up,
      rock: 9 * fade(part(t, 0, 0.25), 0.3) * wave(t, 26),
      left: 160 * arc(up),
      right: 160 * arc(up),
      squash: 1 + 0.2 * arc(part(t, 0.25, 0.45)) - 0.5 * arc(part(t, 0.8, 0.95)),
      smoke: part(t, 0.1, 1),
    }
  },
})

/** How far down a hole goes, which is out of sight. */
const DEEP = -1.25

/** Stops in the air over the hole, looks down, looks at the player, waves, and only then falls. */
const longDrop: Ending = end => ({
  seconds: 3.4,
  cues: [cue(0.05, 'puzzled'), cue(0.52, 'whistle'), cue(0.86, 'thud')],
  pose: t => ({
    ...end,
    lift: 0.06 * wave(t, 3) * (1 - part(t, 0.4, 0.5)) + DEEP * part(t, 0.52, 0.72) ** 2,
    tilt: 34 * arc(part(t, 0.06, 0.24)),
    turn: end.turn + toPlayer(end) * ease(part(t, 0.24, 0.36)),
    left: fade(part(t, 0.36, 0.7)) * (130 + 25 * wave(t, 8)),
    smoke: part(t, 0.84, 1),
  }),
})

/** Falls straight in, and bounces back up to have a look, twice, each time less. */
const bouncy: Ending = end => ({
  seconds: 3.2,
  cues: [cue(0, 'whistle'), cue(0.2, 'boing'), cue(0.56, 'boing'), cue(0.84, 'huff')],
  pose: t => ({
    ...end,
    lift: DEEP + (0 - DEEP) * (1 - part(t, 0, 0.2) ** 2) + 2.1 * arc(part(t, 0.2, 0.56)) + 1.5 * arc(part(t, 0.56, 0.84)),
    turn: end.turn + 360 * part(t, 0.2, 0.56) - 360 * part(t, 0.56, 0.84),
    left: 150 * (arc(part(t, 0.2, 0.56)) + arc(part(t, 0.56, 0.84))),
    right: 150 * (arc(part(t, 0.2, 0.56)) + arc(part(t, 0.56, 0.84))),
  }),
})

/** Pulls herself up like chewing gum, three times, and is snapped back. */
const stretchy: Ending = end => ({
  seconds: 3.2,
  cues: [cue(0.02, 'squish'), cue(0.27, 'boing'), cue(0.32, 'squish'), cue(0.57, 'boing'), cue(0.62, 'squish'), cue(0.86, 'grumble')],
  pose: t => {
    const go = Math.min(2.999, t / 0.3)
    const pull = go % 1
    const up = ease(part(pull, 0, 0.8)) * (1 - part(pull, 0.86, 0.94)) * (0.45 + 0.2 * Math.floor(go))
    return {
      ...end,
      squash: 1 + up - 0.25 * arc(part(pull, 0.9, 1)),
      left: 150 * up,
      right: 150 * up,
      rock: 8 * up * wave(t, 12),
      act: up,
    }
  },
})

/** Skids round and round, and ends flat on her back in it. */
const skid: Ending = end => ({
  seconds: 3,
  cues: [cue(0, 'squish'), cue(0.08, 'whistle'), cue(0.56, 'squish'), cue(0.62, 'stuck')],
  pose: t => {
    const down = part(t, 0.46, 0.56)
    const waggle = fade(part(t, 0.6, 1))
    return {
      ...end,
      turn: end.turn + 900 * (1 - (1 - part(t, 0, 0.6)) ** 2),
      x: end.x + 0.14 * wave(t, 2) * (1 - down),
      tilt: 12 * wave(t, 5) * (1 - down) - 90 * down * down,
      left: 90 * part(t, 0, 0.08) + 40 * wave(t, 8) * waggle,
      right: 90 * part(t, 0, 0.08) - 40 * wave(t, 8) * waggle,
      act: 0.5 * fade(t) * (1 + wave(t, 5)),
    }
  },
})

/** The ways each end can be told, taken in turn. */
export const ENDINGS = {
  delivered: [twirl, disco, backflip],
  'stopped short': [puzzled, shrug],
  'too soon': [shrug, puzzled],
  bump: [tortoise, again, tantrum],
  edge: [topple, lookDown],
  splash: [soaked, afloat],
  R: [toasted, swallowed, blown],
  F: [hotFoot, rocket],
  P: [longDrop, bouncy],
  M: [stretchy, skid],
} as const satisfies Record<Exclude<End, 'caught'> | 'edge' | Hazard, readonly Ending[]>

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

/** What is heard as each hazard is dealt with. */
const DEALT: Record<Hazard, readonly [at: number, name: SoundName][]> = {
  R: [[0.1, 'giggle']],
  F: [
    [0.35, 'splash'],
    [0.45, 'sizzle'],
  ],
  P: [[0.7, 'thud']],
  M: [
    [0.1, 'squish'],
    [0.5, 'squish'],
  ],
}

/** She faces the hazard, stops at `facing` through the clip to deal with it, and then goes on. */
function dealing(clip: SequenceClip<Pose>, facing: number, { x, y, kind }: Spot): SequenceClip<Pose> {
  const takes = 1.5
  const seconds = clip.seconds + takes
  const [stop, on] = [(facing * clip.seconds) / seconds, (facing * clip.seconds + takes) / seconds]
  const foe = spot(x, y)
  return {
    seconds,
    cues: [
      ...clip.cues!.map(({ at, name }) => ({ at: at * clip.seconds > facing * clip.seconds ? at * (1 - on) + on : at, name })),
      ...DEALT[kind].map(([at, name]) => cue(stop + at * (on - stop), name)),
    ],
    pose: t => {
      const calm = part(t, stop, on)
      const before = clip.pose(t < on ? facing * part(t, 0, stop) : facing + (1 - facing) * part(t, on, 1))
      if (calm === 1) return { ...before, done: before.done + foe }
      const busy = fade(calm)
      return {
        ...before,
        foe,
        calm,
        notice: ease(part(calm, 0, 0.15)) - ease(part(calm, 0.6, 0.95)),
        left: 100 * busy,
        right: busy * (100 + 30 * wave(calm, 4)),
      }
    },
  }
}

/** The clip a card plays is at the card's own index; the clip after them all is the ending, a different one for each `go`. */
export function tell(run: Run, go = 0): Sequence<Pose> {
  const clips: SequenceClip<Pose>[] = []
  let turn = degrees(run.start.heading)
  let done = ''
  for (const [at, { card, from, to, what, hit, reach = 1, deals = [] }] of run.moves.entries()) {
    const before = turn
    const quarter = (degrees(to.heading) - degrees(from.heading) + 360) % 360
    turn += quarter > 180 ? quarter - 360 : quarter
    const after = turn
    const still = { ...CALM, open: Number(from.open), given: from.got, kit: from.kit, done }
    const taking = to.kit.split('').find(thing => !from.kit.includes(thing)) ?? ''
    const foe = what === 'caught' ? run.mat : ''
    const goes = from.x !== to.x || from.y !== to.y
    // Facing comes first, so a turn is seen to be finished before any step begins.
    const facing = before === after ? 0 : goes || what === 'bump' ? 0.4 : 0.8
    // A parcel given on the way is a moment of its own; the last one is the ending.
    const gives = to.got !== from.got && !(run.end === 'delivered' && at === run.moves.length - 1)
    const hop = card === 'jump' ? 0.6 : 0.08
    const [towardsX, towardsY] = [Math.sin((after * Math.PI) / 180), -Math.cos((after * Math.PI) / 180)]
    const clip: SequenceClip<Pose> = {
      seconds: what === 'splash' ? 0.9 : 0.7,
      cues: [
        cue(0, 'whir'),
        ...(what === 'bump' && hit !== 'edge'
          ? [cue(0.7, 'bump')]
          : what === 'splash'
            ? [cue(0.7, 'splash')]
            : taking
              ? [cue(0.7, 'pop')]
              : []),
      ],
      pose: t => {
        const spun = facing === 0 ? 1 : ease(Math.min(1, t / facing))
        const moved = facing === 0.8 ? 0 : Math.max(0, (t - facing) / (1 - facing))
        const pose = {
          ...still,
          turn: mix(before, after, spun),
          open: mix(Number(from.open), Number(to.open), Math.max(0, moved - 0.7) / 0.3),
          taking,
          taken: ease(part(moved, 0.6, 1)),
        }
        if (foe === 'R') {
          const by = (1 - HALT) * ease(moved)
          const steps = { x: from.x + towardsX * by, y: from.y + towardsY * by, lift: 0.08 * arc(moved) }
          return { ...pose, ...steps, foe: spot(to.x, to.y), notice: ease(moved) }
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
    const fresh = deals.filter(({ x, y }) => !done.includes(spot(x, y)))
    // Each on its own, the nearest first; what was dealt with stays so.
    const whole = fresh.reduceRight((rest, deal) => dealing(rest, (facing * clip.seconds) / rest.seconds, deal), clip)
    done += fresh.map(({ x, y }) => spot(x, y)).join('')
    clips.push(
      gives
        ? giving(
            whole,
            to.got.split('').find(mark => !from.got.includes(mark))!,
          )
        : whole,
    )
  }
  const last = run.moves.at(-1)
  const off = last?.hit === 'edge'
  const ahead = [Math.sin((turn * Math.PI) / 180), -Math.cos((turn * Math.PI) / 180)] as const
  // The parcel that the last card gives is still to come: the ending opens that door.
  const gave = last && last.from.got !== last.to.got
  const { got } = run.place
  const given = run.end === 'delivered' && gave ? got.replace(run.mat, '') : got
  const caught = run.end === 'caught' ? (run.mat as Hazard) : null
  const { x, y, kit } = run.place
  const end = { ...CALM, given, at: run.mat, open: Number(run.place.open), x, y, turn, kit, done }
  const ways: readonly Ending[] = ENDINGS[off ? 'edge' : (caught ?? (run.end as Exclude<End, 'caught'>))]
  const met = caught && { ...end, ...(caught === 'R' ? along(end, ahead, -HALT) : {}), foe: spot(x, y), notice: 1 }
  const at = met ? met : off ? { ...end, ...along(end, ahead, last.reach! - BRINK) } : run.end === 'splash' ? { ...end, lift: -0.45 } : end
  clips.push(ways[go % ways.length]!(at, ahead))
  return sequence(clips)
}
