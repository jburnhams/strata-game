// The birds over a delivery. A few are in the air at once: each comes in from out of sight, wanders across and leaves, and
// another, of a kind, size and shade picked by chance, takes its turn. Every bird there can be is built at the start and
// hidden until it flies, as a scene's blocks cannot be taken away one by one.
import type { Block, BlockScene } from '../../engine'
import { BIRDS, birdUrl } from './assets'

const TURN = 2 * Math.PI
/** How many are in the air at once. */
const ALOFT = 4

type Kind = (typeof BIRDS)[number]
type Bird = { readonly kind: Kind; readonly body: Block; readonly wings: readonly (readonly [Block, number])[]; flying: boolean }
type Point = readonly [x: number, z: number]
type Flight = {
  readonly bird: Bird
  readonly from: Point
  readonly by: Point
  readonly to: Point
  readonly seconds: number
  readonly height: number
  readonly sway: number
  readonly sways: number
  readonly phase: number
  readonly size: number
}
type Slot = { flight: Flight | null; age: number; wait: number }

/** Builds them, and gives back what moves them on by some seconds. */
export function flock(scene: BlockScene, width: number, depth: number, random: () => number = Math.random): (dt: number) => void {
  const birds: Bird[] = BIRDS.flatMap(kind =>
    kind.shades.map(([colour, wingColour]) => {
      const body = scene.group()
      scene.model(birdUrl(kind.body, colour), { on: body, at: [0, -0.04, 0], instead: () => undefined })
      const wings = [-1, 1].map(side => {
        const wing = scene.group(body)
        const feathers = scene.model(birdUrl(kind.wing, wingColour), {
          on: wing,
          at: [side * kind.out, 0, 0],
          instead: () => undefined,
        })
        if (side < 0) feathers.turn(0, 0, 180) // the left wing is the right one rolled over, to point the other way
        return [wing, side] as const
      })
      body.visible(false)
      return { kind, body, wings, flying: false }
    }),
  )

  const far = Math.max(width, depth) + 10 // further out than any shape of picture shows
  const between = (low: number, high: number) => low + random() * (high - low)

  /** One of the birds that is not in the air, the common kinds more often than the rare. */
  const pick = () => {
    const waiting = birds.filter(bird => !bird.flying)
    const share = (bird: Bird) => bird.kind.often / bird.kind.shades.length
    let left = random() * waiting.reduce((sum, bird) => sum + share(bird), 0)
    return waiting.find(bird => (left -= share(bird)) < 0) ?? waiting.at(-1)! // should the sum round short
  }

  const set = (): Flight => {
    const bird = pick()
    bird.flying = true
    const angle = random() * TURN
    const across = angle + Math.PI + between(-0.9, 0.9)
    const from = [far * Math.cos(angle), far * Math.sin(angle)] as const
    const to = [far * Math.cos(across), far * Math.sin(across)] as const
    return {
      bird,
      from,
      to,
      by: [between(-width, width), between(-depth, depth + 3)],
      seconds: (Math.hypot(to[0] - from[0], to[1] - from[1]) * 1.15) / bird.kind.speed,
      height: between(1.3, 2.7),
      sway: between(0.4, 1.8),
      sways: between(2, 5),
      phase: random() * TURN,
      size: between(0.8, 1.2),
    }
  }

  /** Where a flight is, `share` of the way along: a bent line from end to end, weaving from side to side. */
  const along = ({ from, by, to, sway, sways, phase }: Flight, share: number): Point => {
    const rest = 1 - share
    const [x, z] = [0, 1].map(i => rest * rest * from[i]! + 2 * rest * share * by[i]! + share * share * to[i]!)
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
    const long = Math.hypot(dx, dz)
    const out = sway * Math.sin(share * sways * Math.PI + phase) * Math.sin(share * Math.PI)
    return [x! - (dz / long) * out, z! + (dx / long) * out]
  }

  const slots: Slot[] = Array.from({ length: ALOFT }, () => {
    const flight = set()
    return { flight, age: flight.seconds * between(0.3, 0.6), wait: 0 } // already well on the way, to be seen at once
  })

  let clock = 0
  return dt => {
    clock += dt
    for (const slot of slots) {
      if (!slot.flight) {
        slot.wait -= dt
        if (slot.wait > 0) continue
        slot.flight = set()
        slot.age = 0
      }
      const { flight } = slot
      const { bird, height, phase, size } = flight
      slot.age += dt
      const share = slot.age / flight.seconds
      if (share >= 1) {
        bird.flying = false
        bird.body.visible(false)
        slot.flight = null
        slot.wait = between(0.5, 4)
        continue
      }
      const [x, z] = along(flight, share)
      const [nx, nz] = along(flight, share + 0.002)
      bird.body.visible(true)
      bird.body.place(x, height + 0.2 * Math.sin(slot.age * 0.9 + phase), z)
      bird.body.turn((Math.atan2(nx - x, nz - z) * 180) / Math.PI)
      bird.body.scale(size, size, size)
      // Now and then it holds its wings out and glides.
      const beat = Math.sin(slot.age * 0.7 + phase) > -0.4 ? 30 : 4
      for (const [wing, side] of bird.wings) wing.turn(side * 25, 0, side * beat * Math.sin(clock * bird.kind.beat + phase))
    }
  }
}
