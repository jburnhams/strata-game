import type { Block, BlockScene } from '../../engine'
import { type ModelName, MODELS, modelUrl } from './assets'
import { type Level, startOf, tileAt } from './rules'
import { CALM, degrees, type Pose, SEA } from './story'

export const DOORS = { A: 'Red', B: 'Blue', C: 'Yellow', D: 'Purple' } as const
export type DoorMark = keyof typeof DOORS
export const DOOR_COLOURS: Record<string, string> = { A: '#d64545', B: '#3b74d9', C: '#ffdf3d', D: '#8b4fc4', G: '#d64545' }
const GATE_COLOUR = '#e8792b'

export type Island = { readonly show: (pose: Pose) => void }

/** The robot as it waits at the start. */
export function waiting(level: Level): Pose {
  const { x, y, heading } = startOf(level)
  return { x, y, turn: degrees(heading), ...CALM }
}

/** A house that stands in front of its doormat is drawn as a frame, so the mat and Tuppence can be seen through it. */
const isFrame = (level: Level, x: number, y: number) => tileAt(level, x, y - 1) in DOOR_COLOURS

const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const // up, right, down, left: a quarter turn apart

/** Where she tips about, up from the ground, and where her left arm joins on, in her model's own metres. */
const MIDDLE = 0.38
const SHOULDER = [0.22, 0.35] as const

const TIMBER = '#fff8ea'

/** The edges of a house, as thin beams, with its doorway in the colour of its mat at the end where x is least. */
function frameHouse(scene: BlockScene, on: Block, door: string) {
  const beam = (x: number, y: number, z: number, size: readonly [number, number, number], tilt = 0, colour = TIMBER) =>
    scene.add('box', { colour, at: [x, y, z], size, on }).turn(0, tilt)
  const [side, eaves, ridge, thick] = [0.38, 0.55, 0.95, 0.045]
  const rise = ridge - eaves
  for (const x of [-side, side]) {
    for (const z of [-side, side]) {
      beam(x, eaves / 2, z, [thick, eaves, thick])
      const tilt = (Math.sign(z) * Math.atan2(rise, side) * 180) / Math.PI
      beam(x, eaves + rise / 2, z / 2, [thick, thick, Math.hypot(rise, side)], tilt)
    }
    for (const y of [thick / 2, eaves]) beam(x, y, 0, [thick, thick, side * 2])
  }
  for (const z of [-side, side]) {
    for (const y of [thick / 2, eaves]) beam(0, y, z, [side * 2, thick, thick])
  }
  beam(0, ridge, 0, [side * 2, thick, thick])
  for (const z of [-0.13, 0.13]) beam(-side, 0.2, z, [0.06, 0.4, 0.05], 0, door)
  beam(-side, 0.4, 0, [0.06, 0.05, 0.31], 0, door)
}

/** Builds a level from Etch's models, on a floor of plain blocks that keeps the squares easy to count. */
export function buildIsland(scene: BlockScene, level: Level): Island {
  scene.clear()
  const width = level.map[0]!.length
  const depth = level.map.length
  const at = (x: number, y: number) => [x - (width - 1) / 2, (depth - 1) / 2 - y] as const
  const put = (name: ModelName, x: number, y: number, z: number, turn: number, instead: (on: Block) => void) =>
    scene.model(modelUrl(name), { scale: MODELS[name].scale, at: [x, y, z], turn, instead })
  scene.frame(width + 0.5, depth + 0.5)
  scene.add('box', { colour: '#2f8fc4', at: [0, SEA - 0.25, 0], size: [60, 0.5, 60] })
  // High cliffs, so that falling off is a long way down, and hardly any rim, so one step past the last square is off.
  scene.add('box', { colour: '#c9a46a', at: [0, SEA / 2 - 0.11, 0], size: [width + 0.06, -SEA - 0.22, depth + 0.06] })

  const doors: { mark: string; flag: Block; parcel: Block }[] = []
  const bars: Block[] = []
  const buttons: Block[] = []
  let pond: readonly [x: number, z: number] | null = null
  for (let y = 0; y < depth; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tile = tileAt(level, x, y)
      const [px, pz] = at(x, y)
      const water = tile === '~'
      const colour = water ? '#4bb4e6' : (x + y) % 2 ? '#8ccb5e' : '#9bd66d'
      scene.add('box', { colour, at: [px, water ? -0.24 : -0.1, pz], size: [0.96, 0.2, 0.96] })
      if (water) pond = [px, pz]
      if (tile === 'T') {
        put((x * 3 + y) % 2 ? 'pine' : 'tree', px, 0, pz, (x * 5 + y * 3) * 40, on => {
          scene.add('post', { colour: '#8a5a35', at: [0, 0.2, 0], size: [0.16, 0.4, 0.16], on })
          scene.add('cone', { colour: '#3f8f4d', at: [0, 0.75, 0], size: [0.75, 0.9, 0.75], on })
        })
      }
      if (tile === 'H') {
        // Every house has a doormat, and faces it.
        const side = SIDES.findIndex(([dx, dy]) => tileAt(level, x + dx, y + dy) in DOOR_COLOURS)
        if (isFrame(level, x, y)) {
          const house = scene.group()
          house.place(px, 0, pz)
          house.turn(90) // the pointed end to the player, which is what makes it look like a house, and the door to the mat
          frameHouse(scene, house, DOOR_COLOURS[tileAt(level, x, y - 1)]!)
        } else {
          const kind = (['house', 'cottage', 'cabin'] as const)[(x + y) % 3]!
          put(kind, px, 0, pz, side * 90, on => {
            scene.add('box', { colour: '#f6e7c8', at: [0, 0.4, 0], size: [0.8, 0.8, 0.8], on })
            scene.add('box', { colour: '#b5533c', at: [0, 0.87, 0], size: [0.92, 0.16, 0.92], on })
          })
        }
      }
      if (tile === 'L') {
        put('log', px, 0, pz, 90, on => {
          // Low and wide, so it plainly can be jumped and cannot be walked over.
          scene.add('ball', { colour: '#8a5a35', at: [0, 0.14, 0], size: [0.9, 0.28, 0.34], on })
          scene.add('ball', { colour: '#e2c08f', at: [0.36, 0.14, 0], size: [0.2, 0.2, 0.26], on })
        })
      }
      if (tile === 'o') {
        scene.add('post', { colour: '#6b5b4a', at: [px, 0.02, pz], size: [0.72, 0.06, 0.72] })
        buttons.push(scene.add('post', { colour: GATE_COLOUR, at: [px, 0.09, pz], size: [0.52, 0.12, 0.52] }))
      }
      if (tile === 'X') {
        // The same colour as the button, which is what says they belong together. It is alike from every side, since she
        // may come from any.
        const gate = scene.group()
        gate.place(px, 0, pz)
        for (const [dx, dz] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const) {
          scene.add('post', { colour: '#6b5b4a', at: [px + dx * 0.4, 0.35, pz + dz * 0.4], size: [0.12, 0.7, 0.12] })
        }
        for (const side of [-0.4, 0.4]) {
          for (const height of [0.22, 0.48]) {
            scene.add('box', { colour: GATE_COLOUR, at: [0, height, side], size: [0.7, 0.12, 0.06], on: gate })
            scene.add('box', { colour: GATE_COLOUR, at: [side, height, 0], size: [0.06, 0.12, 0.7], on: gate })
          }
        }
        bars.push(gate)
      }
      const door = DOOR_COLOURS[tile]
      if (door) {
        scene.add('box', { colour: door, at: [px, 0.02, pz], size: [0.7, 0.06, 0.7] })
        const beside = SIDES.find(([dx, dy]) => tileAt(level, x + dx, y + dy) === 'H')!
        // A flag over the house, so the way in can be seen from any side; it goes up when the door is answered.
        const [hx, hz] = at(x + beside[0], y + beside[1])
        const framed = isFrame(level, x + beside[0], y + beside[1])
        const flag = scene.group()
        // By a frame it stands on the ground on the side nearest the player, away from the mat, so it does not cover it.
        if (framed) flag.place(hx + 0.28, 0, hz - 0.4)
        else flag.place(hx, 0.7, hz)
        scene.add('post', { colour: '#6b5b4a', at: [0, 0.3, 0], size: [0.05, 0.6, 0.05], on: flag })
        scene.add('box', { colour: door, at: [0.2, 0.48, 0], size: [0.38, 0.24, 0.04], on: flag })
        if ((level.stops || level.answer || 'G').includes(tile)) {
          doors.push({
            mark: tile,
            flag,
            parcel: put('parcel', px + 0.3, 0.05, pz - 0.3, 20, on => {
              scene.add('box', { colour: '#c99a5b', at: [0, 0.12, 0], size: [0.28, 0.22, 0.28], on })
            }),
          })
        }
      }
    }
  }
  if (pond) {
    put('duck', pond[0] + 0.15, -0.16, pond[1] - 0.1, 120, on => {
      scene.add('ball', { colour: '#ffffff', at: [0, 0.1, 0], size: [0.24, 0.18, 0.34], on })
    })
  }

  const middle = scene.group() // she tips over about her middle, not her wheels
  const robot = scene.model(modelUrl('tuppence'), {
    scale: MODELS.tuppence.scale,
    at: [0, -MIDDLE, 0],
    on: middle,
    instead: on => {
      scene.add('ball', { colour: '#1fa39a', at: [0, 0.36, 0], size: [0.6, 0.6, 0.6], on })
      scene.add('ball', { colour: '#fff3b0', at: [-0.13, 0.46, 0.24], size: [0.16, 0.16, 0.16], on })
      scene.add('ball', { colour: '#fff3b0', at: [0.13, 0.46, 0.24], size: [0.16, 0.16, 0.16], on })
      scene.add('box', { colour: '#b0713a', at: [0, 0.38, -0.32], size: [0.36, 0.32, 0.16], on })
      scene.add('ball', { colour: '#f2c230', at: [-0.33, 0.3, 0.05], size: [0.17, 0.17, 0.17], on })
      scene.add('ball', { colour: '#3b74d9', at: [0.33, 0.3, 0.05], size: [0.17, 0.17, 0.17], on })
    },
  })
  const drops = Array.from({ length: 8 }, () => scene.add('ball', { colour: '#d8f1ff', size: [0, 0, 0] }))

  const show = (pose: Pose) => {
    const [px, pz] = at(pose.x, pose.y)
    middle.place(px, pose.lift + MIDDLE, pz)
    middle.turn(pose.turn, pose.tilt)
    robot.turn(pose.rock)
    robot.place(0, -MIDDLE, 0)
    robot.scale(1, pose.squash, 1)
    for (const [side, raised] of [
      ['left', pose.left],
      ['right', pose.right],
    ] as const) {
      const out = side === 'left' ? 1 : -1
      for (const part of ['arm', 'hand']) robot.swing(`${side} ${part}`, [out * SHOULDER[0], SHOULDER[1]], out * raised)
    }
    for (const { mark, flag, parcel } of doors) {
      const open = pose.given.includes(mark) ? 1 : mark === pose.at ? pose.door : 0
      flag.scale(1 + open * 0.5, 1 + open, 1 + open * 0.5)
      parcel.scale(open, open, open)
    }
    for (const gate of bars) gate.scale(1, 1 - pose.open * 0.95, 1) // down into the ground
    for (const button of buttons) button.scale(0.52, 0.12 - pose.open * 0.08, 0.52)
    const sea = pose.lift < SEA / 2 // a bigger splash, a long way down
    const [foot, height, wide] = sea ? [SEA, 2.6, 0.7] : [0, 0.9, 0.3]
    drops.forEach((drop, i) => {
      const angle = (i / drops.length) * 2 * Math.PI
      const size = pose.splash * (sea ? 0.32 : 0.18)
      const out = 0.25 + pose.splash * wide
      drop.place(px + Math.sin(angle) * out, foot + pose.splash * height, pz + Math.cos(angle) * out)
      drop.scale(size, size, size)
    })
  }
  show(waiting(level))
  return { show }
}
