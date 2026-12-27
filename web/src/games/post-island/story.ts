// Turns a run into something to watch. Every pose is worked out from the time alone, which is what makes rewind exact.
import { sequence, type Sequence, type SequenceClip } from '../../engine'
import type { SoundName } from './assets'
import { type End, type Hazard, HEADINGS, type Heading, ITEMS, type Move, type Run, type Spot, spot } from './rules'

export type Pose = {
  /** Column and row, between squares while moving. */
  readonly x: number
  readonly y: number
  /** Degrees; it can pass 360 so that a turn never spins the long way. */
  readonly turn: number
  readonly lift: number
  /** 1 is the usual height. */
  readonly squash: number
  /** 1 is her usual thickness, front to back. */
  readonly flat: number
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
  /** The things she carries, those with nothing left to do, which are gone, and one on its way from its square to her: 0 to 1. */
  readonly kit: string
  readonly used: string
  readonly taking: string
  readonly taken: number
  /** The hazards dealt with, and the one that she is at, as `spot` writes them. */
  readonly done: string
  /** Which way she faced as she laid each plank, in degrees, by the hole. */
  readonly laid: Readonly<Record<string, number>>
  readonly foe: string
  /** 0 to 1: how far that one has turned to her, been dealt with, and done its worst. */
  readonly notice: number
  readonly calm: number
  /** 0 to 1: how far what she is using has gone, on its last job. */
  readonly spent: number
  readonly act: number
  /** 0 to 1: the dragon's breath, and how long there has been smoke, which is gone again at 1. */
  readonly flame: number
  readonly smoke: number
  /** 0 to 1: how long she has seen stars, which are gone again at 1. */
  readonly stars: number
}

/** Standing still. */
export const CALM = {
  lift: 0,
  squash: 1,
  flat: 1,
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
  used: '',
  taking: '',
  taken: 0,
  done: '',
  laid: {},
  foe: '',
  notice: 0,
  calm: 0,
  spent: 0,
  act: 0,
  flame: 0,
  smoke: 0,
  stars: 0,
}

export const degrees = (heading: Heading) => HEADINGS.indexOf(heading) * 90

const cue = (at: number, name: SoundName) => ({ at, name })

export const ease = (t: number) => t * t * (3 - 2 * t)
const arc = (t: number) => Math.sin(Math.PI * t)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

const wave = (t: number, times: number) => Math.sin(2 * Math.PI * times * t)
/** How far `t` is through the stretch from `a` to `b`, 0 before it and 1 after. */
export const part = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)))
/** 0 at both ends and 1 between, so a wobble starts and stops still. */
const fade = (t: number, edge = 0.12) => Math.min(1, t / edge, (1 - t) / edge)

/** How far short of a whole step the edge of the island is. */
const BRINK = 0.5

/** How far short of a dragon she stops. */
const HALT = 0.6

/** How far short of a tree, a house or a gate she stops when she jumps into it, and how high up she hits it. */
const CONTACT = 0.6
const HIGH = 0.45

/** How far short of a log she trips, and how high the top of it is. */
const TRIP = 0.5
const LOG = 0.26

/** How far down the sea is, where falling off ends. */
export const SEA = -2.2

/** What is seen at the end. `end` is where she is, `ahead` a step in squares the way she faces, and `gone` how many squares
 * she is from the one she set off from, when she crashed on the way. */
type Ending = (end: Pose, ahead: readonly [x: number, y: number], gone: number) => SequenceClip<Pose>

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

/** As flat as a pancake against it. She peels off, comes down like a leaf to where she was, and pops out again. */
const pancake: Ending = (end, ahead, gone) => ({
  seconds: 3.4,
  cues: [cue(0.06, 'bump'), cue(0.1, 'squish'), cue(0.3, 'whistle'), cue(0.72, 'puzzled'), cue(0.86, 'pop')],
  pose: t => {
    const flat = part(t, 0.03, 0.07) * (1 - part(t, 0.85, 0.89))
    const down = part(t, 0.3, 0.68)
    const near = end.lift > 0 ? 0 : 0.42 * part(t, 0, 0.06) * (1 - ease(down))
    return {
      ...end,
      ...along(end, ahead, near - gone * ease(down)),
      flat: 1 - 0.86 * flat,
      squash: 1 + 0.18 * flat - 0.2 * arc(part(t, 0.87, 0.95)),
      lift:
        mix(end.lift, 0, ease(part(t, 0.12, 0.3)) * 0.4 + ease(down) * 0.6) +
        0.55 * arc(down) -
        0.3 * part(down, 0.7, 1) * (1 - part(t, 0.85, 0.9)),
      tilt: -90 * ease(down) * (1 - ease(part(t, 0.85, 0.93))) + 28 * fade(down) * wave(down, 2),
      left: 90 * flat,
      right: 90 * flat,
    }
  },
})

/** Sees stars, staggers about in circles, and sits down with a bump. */
const dizzy: Ending = (end, ahead, gone) => ({
  seconds: 3.4,
  cues: [cue(0.02, 'boing'), cue(0.16, 'puzzled'), cue(0.72, 'thud'), cue(0.78, 'stuck')],
  pose: t => {
    const hop = part(t, 0, 0.14)
    const reel = fade(part(t, 0.14, 0.7))
    const over = part(t, 0.64, 0.73)
    const start = along(end, ahead, -gone * ease(hop))
    return {
      ...end,
      x: start.x + 0.22 * reel * wave(t, 2.5),
      y: start.y + 0.16 * reel * wave(t + 0.1, 2.5),
      lift: mix(end.lift, 0, ease(hop)) + 0.25 * arc(hop) - 0.05 * over,
      turn: end.turn + 540 * ease(part(t, 0.14, 0.68)),
      tilt: 20 * reel * wave(t, 3) - 90 * over * over + 12 * arc(part(t, 0.73, 0.8)),
      rock: 16 * reel * wave(t, 4),
      left: 60 * reel + 25 * reel * wave(t, 5) + 80 * over,
      right: 60 * reel - 25 * reel * wave(t, 5) + 80 * over,
      stars: part(t, 0.08, 1),
    }
  },
})

/** Nothing at all happens. Then, very slowly, over she goes like a plank. */
const timber: Ending = end => ({
  seconds: 3.4,
  cues: [cue(0.3, 'whistle'), cue(0.68, 'thud'), cue(0.8, 'huff')],
  pose: t => {
    const over = part(t, 0.22, 0.68)
    return {
      ...end,
      tilt: -90 * over ** 4 + 14 * arc(part(t, 0.68, 0.78)),
      rock: 5 * fade(part(t, 0, 0.3), 0.3) * wave(t, 14),
      lift: 0.1 * arc(part(t, 0.68, 0.78)),
      left: 80 * arc(part(t, 0.8, 1)),
      stars: part(t, 0.68, 1),
    }
  },
})

/** Shakes all over like a struck gong, hopping backwards and round until it stops. */
const rattled: Ending = end => ({
  seconds: 2.6,
  cues: [cue(0, 'boing'), cue(0.34, 'boing'), cue(0.7, 'grumble')],
  pose: t => {
    const shake = (1 - t) ** 1.5 * fade(t, 0.05)
    return {
      ...end,
      rock: 26 * shake * wave(t, 22),
      squash: 1 + 0.16 * shake * wave(t, 16),
      lift: 0.14 * shake * Math.abs(wave(t, 5)),
      turn: end.turn + 360 * ease(part(t, 0, 0.7)),
      left: shake * (90 + 40 * wave(t, 12)),
      right: shake * (90 - 40 * wave(t, 12)),
    }
  },
})

/** Hits it in mid jump, flies back head over wheels, bounces where she started, and sees stars. */
const rebound: Ending = (end, ahead, gone) => ({
  seconds: 3.2,
  cues: [cue(0, 'bump'), cue(0.06, 'boing'), cue(0.4, 'thud'), cue(0.56, 'thud'), cue(0.64, 'stuck')],
  pose: t => {
    const flight = part(t, 0.05, 0.4)
    const waggle = fade(part(t, 0.6, 1))
    return {
      ...end,
      ...along(end, ahead, -gone * flight),
      flat: 1 - 0.5 * arc(part(t, 0, 0.1)),
      lift: mix(end.lift, 0, flight) + 0.8 * arc(flight) + 0.3 * arc(part(t, 0.4, 0.56)),
      tilt: -450 * ease(flight) + 7 * waggle * wave(t, 5),
      rock: 24 * waggle * wave(t, 4),
      left: 110 * part(t, 0.03, 0.1) + 40 * waggle * wave(t, 8),
      right: 110 * part(t, 0.03, 0.1) - 40 * waggle * wave(t, 8),
      stars: part(t, 0.4, 1),
    }
  },
})

/** Clings on high up, looks round at the player, and slides slowly down. Then she hops back, cross. */
const slither: Ending = (end, ahead, gone) => ({
  seconds: 3.4,
  cues: [cue(0, 'bump'), cue(0.22, 'puzzled'), cue(0.36, 'whistle'), cue(0.68, 'thud'), cue(0.84, 'grumble')],
  pose: t => {
    const slide = part(t, 0.34, 0.68)
    const back = part(t, 0.72, 0.84)
    const cross = fade(part(t, 0.84, 1))
    return {
      ...end,
      ...along(end, ahead, -gone * ease(back)),
      flat: 1 - 0.4 * part(t, 0, 0.05) * (1 - part(t, 0.68, 0.74)),
      lift: mix(end.lift, 0.06, slide) + 0.04 * wave(slide, 3) - 0.06 * back + 0.6 * arc(back),
      turn: end.turn + toPlayer(end) * 0.5 * arc(part(t, 0.12, 0.34)) + 22 * cross * wave(part(t, 0.84, 1), 2),
      rock: 5 * fade(slide) * wave(slide, 6),
      left: 125 * part(t, 0, 0.06) * (1 - back) + 35 * cross,
      right: 125 * part(t, 0, 0.06) * (1 - back) + 35 * cross,
    }
  },
})

/** Goes over head first, and is left standing on her head on the log with her arms going. */
const headstand: Ending = (end, ahead) => ({
  seconds: 3.4,
  cues: [cue(0.02, 'bump'), cue(0.06, 'whistle'), cue(0.26, 'boing'), cue(0.34, 'stuck'), cue(0.84, 'thud')],
  pose: t => {
    const over = part(t, 0, 0.26)
    const stand = fade(part(t, 0.26, 0.76))
    const flop = part(t, 0.76, 0.84)
    return {
      ...end,
      ...along(end, ahead, end.lift > 0 ? 0 : TRIP * ease(over)),
      lift: mix(end.lift, LOG + 0.04, ease(over)) + 0.45 * arc(over) - 0.08 * flop,
      tilt: 180 * ease(over) + 13 * stand * wave(t, 6) + 90 * flop * flop,
      turn: end.turn + 200 * ease(part(t, 0.3, 0.76)),
      left: 80 * over + 60 * stand * wave(t, 9),
      right: 80 * over - 60 * stand * wave(t, 9),
      squash: 1 - 0.25 * arc(part(t, 0.24, 0.34)),
      stars: part(t, 0.24, 1),
    }
  },
})

/** Flat on her front over the log, tipping up and down like a seesaw and swimming hard. */
const seesaw: Ending = (end, ahead) => ({
  seconds: 3.2,
  cues: [cue(0.04, 'bump'), cue(0.16, 'thud'), cue(0.24, 'stuck'), cue(0.8, 'huff')],
  pose: t => {
    const over = part(t, 0, 0.16)
    const tip = fade(part(t, 0.18, 0.8))
    return {
      ...end,
      ...along(end, ahead, end.lift > 0 ? 0 : TRIP * ease(over)),
      lift: mix(end.lift, LOG - 0.05, over) + 0.25 * arc(over),
      tilt: 90 * over + 24 * tip * wave(part(t, 0.18, 0.8), 4),
      turn: end.turn + 25 * tip * wave(t, 1.5),
      left: 90 * over + 70 * tip * wave(t, 9),
      right: 90 * over - 70 * tip * wave(t, 9),
    }
  },
})

/** Her arms go round and round. She has saved it! She looks at the player, and falls flat on her face. */
const nearly: Ending = (end, ahead) => ({
  seconds: 3.4,
  cues: [cue(0, 'bump'), cue(0.06, 'puzzled'), cue(0.46, 'giggle'), cue(0.76, 'thud'), cue(0.86, 'grumble')],
  pose: t => {
    const teeter = fade(part(t, 0, 0.42))
    const proud = ease(part(t, 0.44, 0.54)) * (1 - ease(part(t, 0.62, 0.68)))
    const down = part(t, 0.66, 0.76)
    return {
      ...end,
      ...along(end, ahead, (end.lift > 0 ? 0 : 0.3) * ease(down)),
      lift: mix(end.lift, LOG - 0.05, ease(down)),
      tilt: teeter * (18 + 26 * wave(t, 5)) + 88 * down * down - 10 * arc(part(t, 0.76, 0.86)),
      turn: end.turn + toPlayer(end) * proud,
      left: teeter * (100 + 75 * wave(t, 8)) + 130 * proud + 90 * down,
      right: teeter * (100 - 75 * wave(t, 8)) + 130 * proud + 90 * down,
      stars: part(t, 0.76, 1),
    }
  },
})

/** Runs on the top of the log as if it were rolling, faster and faster, until her wheels go from under her. */
const logRoll: Ending = end => ({
  seconds: 3.2,
  cues: [cue(0, 'whir'), cue(0.2, 'whir'), cue(0.36, 'whir'), cue(0.5, 'whistle'), cue(0.72, 'thud'), cue(0.78, 'stuck')],
  pose: t => {
    const run = fade(part(t, 0, 0.52), 0.2)
    const up = part(t, 0.5, 0.72)
    const waggle = fade(part(t, 0.74, 1))
    return {
      ...end,
      lift: end.lift + 0.1 * run * Math.abs(wave(t, 7 + 3 * t)) + 0.6 * arc(up) - 0.04 * up,
      rock: 20 * run * wave(t, 8) + 18 * waggle * wave(t, 4),
      tilt: 16 * run * wave(t, 4) - 90 * ease(up),
      left: 90 * part(t, 0, 0.08) + 70 * run * wave(t, 9) + 40 * waggle * wave(t, 8),
      right: 90 * part(t, 0, 0.08) - 70 * run * wave(t, 9) - 40 * waggle * wave(t, 8),
      stars: part(t, 0.72, 1),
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

/** Walks on over nothing, sees it, and runs for the island on thin air. She very nearly gets there. */
const airRun: Ending = (end, ahead) => ({
  seconds: 3.6,
  cues: [cue(0, 'whir'), cue(0.2, 'puzzled'), cue(0.32, 'whir'), cue(0.44, 'whir'), cue(0.62, 'scream'), cue(0.9, 'splash')],
  pose: t => {
    const run = fade(part(t, 0.3, 0.62))
    return {
      ...end,
      ...along(end, ahead, 0.95 * ease(part(t, 0, 0.18)) - 0.4 * ease(part(t, 0.36, 0.62))),
      ...drop(t, 0.62),
      turn: end.turn + 180 * ease(part(t, 0.26, 0.34)),
      tilt: 24 * run + 90 * part(t, 0.64, 0.9),
      rock: 18 * run * wave(t, 14),
      left: 90 * run + 70 * run * wave(t, 12) + 160 * part(t, 0.62, 0.7),
      right: 90 * run - 70 * run * wave(t, 12) + 160 * part(t, 0.62, 0.7),
    }
  },
})

/** If she must go, then beautifully: up on her toes, arms out, and a dive with a twirl. */
const swanDive: Ending = (end, ahead) => ({
  seconds: 3.4,
  cues: [cue(0.02, 'puzzled'), cue(0.26, 'boing'), cue(0.34, 'whistle'), cue(0.9, 'splash')],
  pose: t => {
    const fly = part(t, 0.28, 0.9)
    return {
      ...end,
      ...along(end, ahead, 1.3 * fly),
      lift: 1.1 * arc(Math.min(1, fly * 1.4)) + SEA * part(fly, 0.4, 1) ** 2,
      splash: arc(part(t, 0.9, 1)),
      squash: 1 + 0.12 * arc(part(t, 0.04, 0.18)) - 0.25 * arc(part(t, 0.18, 0.28)),
      tilt: 170 * ease(part(fly, 0.1, 0.8)),
      rock: 360 * ease(part(fly, 0.2, 0.8)),
      left: 90 * ease(part(t, 0.04, 0.16)) + 80 * part(fly, 0.6, 0.9),
      right: 90 * ease(part(t, 0.04, 0.16)) + 80 * part(fly, 0.6, 0.9),
    }
  },
})

/** Bobs about like a cork, squirting out what she has swallowed. */
const spout: Ending = end => ({
  seconds: 2.8,
  cues: [cue(0.1, 'burp'), cue(0.2, 'splash'), cue(0.5, 'splash'), cue(0.86, 'huff')],
  pose: t => {
    const squirt = 0.8 * (arc(part(t, 0.18, 0.44)) + arc(part(t, 0.48, 0.76)))
    return {
      ...end,
      lift: end.lift + 0.22 * squirt + 0.05 * wave(t, 3),
      squash: 1 - 0.22 * arc(part(t, 0.06, 0.2)) + 0.14 * squirt,
      splash: squirt,
      tilt: -24 * squirt,
      turn: end.turn + 300 * ease(t),
      left: 100 * squirt,
      right: 100 * squirt,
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
const DEEP = -1.75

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

/** Too round to fall in. She wriggles, looks at the player, and then goes down like a cork the wrong way. */
const plugged: Ending = end => ({
  seconds: 3.4,
  cues: [cue(0.04, 'squish'), cue(0.14, 'stuck'), cue(0.7, 'pop'), cue(0.72, 'whistle'), cue(0.92, 'thud')],
  pose: t => {
    const wriggle = fade(part(t, 0.12, 0.56))
    return {
      ...end,
      lift: -0.32 * part(t, 0, 0.08) + 0.05 * wriggle * wave(t, 7) + (DEEP + 0.32) * part(t, 0.7, 0.86) ** 2,
      rock: 24 * wriggle * wave(t, 6),
      turn: end.turn + toPlayer(end) * ease(part(t, 0.54, 0.64)),
      squash: 1 + 0.14 * wriggle * wave(t, 7) + 0.3 * arc(part(t, 0.68, 0.8)),
      left: 80 * part(t, 0, 0.08) + 45 * wriggle * wave(t, 8) + 80 * part(t, 0.68, 0.74),
      right: 80 * part(t, 0, 0.08) - 45 * wriggle * wave(t, 8) + 80 * part(t, 0.68, 0.74),
      smoke: part(t, 0.9, 1),
    }
  },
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
  bump: [tortoise, pancake, again, dizzy, timber, tantrum, rattled],
  // Into the side of a log, down on the top of one, and in mid jump into something tall.
  trip: [headstand, nearly, seesaw],
  perch: [logRoll, seesaw, nearly, headstand],
  smack: [pancake, rebound, slither, dizzy],
  edge: [topple, lookDown, airRun, swanDive],
  splash: [soaked, afloat, spout],
  R: [toasted, swallowed, blown],
  F: [hotFoot, rocket],
  P: [longDrop, bouncy, plugged],
  M: [stretchy, skid],
} as const satisfies Record<Exclude<End, 'caught'> | 'edge' | Crash | Hazard, readonly Ending[]>

/** The bumps that are not just into something tall at a walk. */
type Crash = 'trip' | 'perch' | 'smack'
function crashOf({ card, hit }: Move): Crash | null {
  if (hit === 'L') return card === 'jump' ? 'perch' : 'trip'
  return card === 'jump' && hit && hit !== 'edge' ? 'smack' : null
}

/** How far short of the square that stopped her she is at the start of the ending, and how high up. */
const CRASHED: Record<Crash, readonly [short: number, lift: number]> = { trip: [TRIP, 0], perch: [0, LOG], smack: [CONTACT, HIGH] }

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

/** How far through being dealt with a hazard is when the thing that did it is back over her head, or goes pop after its last
 * job. A plank stays, over its hole. */
export const VANISH = 0.86

/** From when to when she mops, and how many times across and back. */
const MOPPING = [0.16, 0.8] as const
const STROKES = 4

/** Mopping: how much of the slime is gone, and how far to one side the mop is, -1 to 1. */
export function mopping(calm: number) {
  const t = part(calm, ...MOPPING)
  return { clean: t, side: fade(t, 0.06) * wave(t, STROKES) }
}

/** From when to when she tickles. */
const TICKLING = [0.14, 0.72] as const

/** Tickling: how far through it is, how hard it is laughing, where the feather is (tummy, side, then chin), and how it flicks. */
export function tickling(calm: number) {
  const t = part(calm, ...TICKLING)
  const [side, chin] = [ease(part(t, 0.3, 0.4)) - ease(part(t, 0.62, 0.72)), ease(part(t, 0.62, 0.72))]
  return { tickled: t, laughing: ease(t) * (1 - ease(part(calm, 0.86, 1))), side, chin, flick: fade(t, 0.06) * wave(t, 11) }
}

/** Seconds it takes to deal with each hazard. */
const TAKES: Record<Hazard, number> = { R: 3.4, F: 1.8, P: 1.8, M: 3 }

/** What is heard as each hazard is dealt with. */
const DEALT: Record<Hazard, readonly (readonly [at: number, name: SoundName])[]> = {
  R: [
    [0.16, 'giggle'],
    [0.35, 'giggle'],
    [0.54, 'giggle'],
    [0.74, 'whistle'],
  ],
  F: [
    [0.35, 'splash'],
    [0.45, 'sizzle'],
  ],
  P: [[0.7, 'thud']],
  M: Array.from({ length: STROKES }, (_, i) => [MOPPING[0] + ((MOPPING[1] - MOPPING[0]) * i) / STROKES, 'squish'] as const),
}

/** She faces the hazard, stops at `facing` through the clip to deal with it, and then goes on, without the thing if that was
 * its last job. */
function dealing(clip: SequenceClip<Pose>, facing: number, { x, y, kind }: Spot, last: boolean): SequenceClip<Pose> {
  const takes = TAKES[kind]
  const seconds = clip.seconds + takes
  const [stop, on] = [(facing * clip.seconds) / seconds, (facing * clip.seconds + takes) / seconds]
  const foe = spot(x, y)
  return {
    seconds,
    cues: [
      ...clip.cues!.map(({ at, name }) => ({ at: at * clip.seconds > facing * clip.seconds ? at * (1 - on) + on : at, name })),
      ...[...DEALT[kind], ...(last && kind !== 'P' ? [[VANISH, 'pop'] as const] : [])].map(([at, name]) =>
        cue(stop + at * (on - stop), name),
      ),
    ],
    pose: t => {
      const calm = part(t, stop, on)
      const rest = clip.pose(t < on ? facing * part(t, 0, stop) : facing + (1 - facing) * part(t, on, 1))
      if (calm === 1) {
        const left = last ? { kit: rest.kit.replace(ITEMS[kind], ''), used: rest.used + ITEMS[kind] } : {}
        return { ...rest, ...left, done: rest.done + foe }
      }
      const before = { ...rest, spent: last ? part(calm, VANISH, 1) : 0 }
      const busy = fade(calm)
      if (kind === 'M') {
        // Bent over it, her whole self going from side to side with the mop.
        const { side } = mopping(calm)
        const way = (before.turn * Math.PI) / 180
        return {
          ...before,
          foe,
          calm,
          x: before.x + 0.12 * side * Math.cos(way),
          y: before.y + 0.12 * side * Math.sin(way),
          turn: before.turn + 10 * side,
          tilt: 12 * busy,
          rock: 12 * side,
          squash: 1 - 0.07 * Math.abs(side),
          left: busy * (75 + 30 * side),
          right: busy * (75 - 30 * side),
        }
      }
      if (kind === 'R') {
        // On her toes, with a wicked wiggle of her own.
        const { flick, chin } = tickling(calm)
        return {
          ...before,
          foe,
          calm,
          notice: ease(part(calm, 0, 0.1)) - ease(part(calm, 0.74, 0.95)),
          tilt: 9 * busy,
          rock: 7 * flick,
          lift: 0.12 * chin * busy,
          left: busy * (60 + 15 * flick),
          right: busy * (100 + 35 * flick),
        }
      }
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
  let used = ''
  const without = (kit: string) => kit.replace(new RegExp(`[${used} ]`, 'g'), '')
  const laid: Record<string, number> = {}
  for (const [at, move] of run.moves.entries()) {
    const { card, from, to, what, hit, reach = 1, deals = [] } = move
    const crash = crashOf(move)
    const before = turn
    const quarter = (degrees(to.heading) - degrees(from.heading) + 360) % 360
    turn += quarter > 180 ? quarter - 360 : quarter
    const after = turn
    const still = { ...CALM, open: Number(from.open), given: from.got, kit: without(from.kit), used, done, laid: { ...laid } }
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
        ...(crash === 'perch'
          ? [cue(0.95, 'thud')] // down on the log; the other crashes are heard in the ending
          : what === 'bump' && hit !== 'edge' && !crash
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
        if (crash) {
          const [short, lift] = CRASHED[crash]
          const by = (reach - short) * (card === 'jump' ? moved : ease(moved))
          const up = card === 'jump' ? hop * arc(moved) : 0
          return { ...pose, x: from.x + towardsX * by, y: from.y + towardsY * by, lift: lift * ease(moved) + up }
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
    // Whether there is no other of its kind left on the island, so that what deals with it is not needed again.
    const isLast = (deal: Spot) => {
      const now = fresh
        .slice(0, fresh.indexOf(deal) + 1)
        .map(({ x, y }) => spot(x, y))
        .join('')
      return run.wild.every(({ x, y, kind }) => kind !== deal.kind || (done + now).includes(spot(x, y)))
    }
    // Each on its own, the nearest first; what was dealt with stays so.
    const whole = fresh.reduceRight((rest, deal) => dealing(rest, (facing * clip.seconds) / rest.seconds, deal, isLast(deal)), clip)
    for (const { x, y, kind } of fresh) if (kind === 'P') laid[spot(x, y)] = after
    used += fresh
      .filter(isLast)
      .map(({ kind }) => ITEMS[kind])
      .join('')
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
  const crash = last ? crashOf(last) : null
  const ahead = [Math.sin((turn * Math.PI) / 180), -Math.cos((turn * Math.PI) / 180)] as const
  // The parcel that the last card gives is still to come: the ending opens that door.
  const gave = last && last.from.got !== last.to.got
  const { got } = run.place
  const given = run.end === 'delivered' && gave ? got.replace(run.mat, '') : got
  const caught = run.end === 'caught' ? (run.mat as Hazard) : null
  const { x, y, kit } = run.place
  const end = { ...CALM, given, at: run.mat, open: Number(run.place.open), x, y, turn, kit: without(kit), used, done, laid }
  const ways: readonly Ending[] = ENDINGS[off ? 'edge' : (crash ?? caught ?? (run.end as Exclude<End, 'caught'>))]
  const met = caught && { ...end, ...(caught === 'R' ? along(end, ahead, -HALT) : {}), foe: spot(x, y), notice: 1 }
  const crashed = crash && { ...end, ...along(end, ahead, last!.reach! - CRASHED[crash][0]), lift: CRASHED[crash][1] }
  const at = met
    ? met
    : crashed
      ? crashed
      : off
        ? { ...end, ...along(end, ahead, last.reach! - BRINK) }
        : run.end === 'splash'
          ? { ...end, lift: -0.45 }
          : end
  clips.push(ways[go % ways.length]!(at, ahead, crash ? last!.reach! - CRASHED[crash][0] : 0))
  return sequence(clips)
}
