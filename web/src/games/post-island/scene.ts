import type { Block, BlockScene } from '../../engine'
import { type Level, startOf, tileAt } from './rules'
import { degrees, type Pose } from './story'

export const DOORS = { A: 'Red', B: 'Blue', C: 'Yellow', D: 'Purple' } as const
export type DoorMark = keyof typeof DOORS
const DOOR_COLOURS: Record<string, string> = { A: '#d64545', B: '#3b74d9', C: '#ffdf3d', D: '#8b4fc4', G: '#d64545' }

export type Island = { readonly show: (pose: Pose) => void }

/** The robot as it waits at the start. */
export function waiting(level: Level): Pose {
  const { x, y, heading } = startOf(level)
  return { x, y, turn: degrees(heading), lift: 0, squash: 1, door: 0, splash: 0 }
}

/** How tall a house is. One that stands in front of its doormat is low, so the mat can be seen over it. */
const roofAt = (level: Level, x: number, y: number) => (tileAt(level, x, y - 1) in DOOR_COLOURS ? 0.25 : 0.8)

/** Builds a level out of plain blocks. */
export function buildIsland(scene: BlockScene, level: Level): Island {
  scene.clear()
  const width = level.map[0]!.length
  const depth = level.map.length
  const at = (x: number, y: number) => [x - (width - 1) / 2, (depth - 1) / 2 - y] as const
  scene.frame(width + 0.5, depth + 0.5)
  scene.add('box', { colour: '#2f8fc4', at: [0, -0.75, 0], size: [60, 0.5, 60] })
  scene.add('box', { colour: '#c9a46a', at: [0, -0.42, 0], size: [width + 0.5, 0.4, depth + 0.5] })

  const doors: Block[] = []
  for (let y = 0; y < depth; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tile = tileAt(level, x, y)
      const [px, pz] = at(x, y)
      const water = tile === '~'
      const colour = water ? '#4bb4e6' : (x + y) % 2 ? '#8ccb5e' : '#9bd66d'
      scene.add('box', { colour, at: [px, water ? -0.24 : -0.1, pz], size: [0.96, 0.2, 0.96] })
      if (tile === 'T') {
        scene.add('post', { colour: '#8a5a35', at: [px, 0.2, pz], size: [0.16, 0.4, 0.16] })
        scene.add('cone', { colour: '#3f8f4d', at: [px, 0.75, pz], size: [0.75, 0.9, 0.75] })
      }
      if (tile === 'H') {
        const tall = roofAt(level, x, y)
        scene.add('box', { colour: '#f6e7c8', at: [px, tall / 2, pz], size: [0.8, tall, 0.8] })
        scene.add('box', { colour: '#b5533c', at: [px, tall + 0.07, pz], size: [0.92, 0.16, 0.92] })
      }
      const door = DOOR_COLOURS[tile]
      if (door) {
        scene.add('box', { colour: door, at: [px, 0.02, pz], size: [0.7, 0.06, 0.7] })
        const beside = (
          [
            [0, -1],
            [1, 0],
            [0, 1],
            [-1, 0],
          ] as const
        ).find(([dx, dy]) => tileAt(level, x + dx, y + dy) === 'H')!
        // A flag over the house, so the way in can be seen from any side; it goes up when the door is answered.
        const [hx, hz] = at(x + beside[0], y + beside[1])
        const flag = scene.group()
        flag.place(hx, roofAt(level, x + beside[0], y + beside[1]) + 0.15, hz)
        scene.add('post', { colour: '#6b5b4a', at: [0, 0.3, 0], size: [0.05, 0.6, 0.05], on: flag })
        scene.add('box', { colour: door, at: [0.2, 0.48, 0], size: [0.38, 0.24, 0.04], on: flag })
        if (tile === (level.answer ?? 'G')) doors.push(flag)
      }
    }
  }

  const robot = scene.group()
  scene.add('ball', { colour: '#1fa39a', at: [0, 0.36, 0], size: [0.6, 0.6, 0.6], on: robot })
  scene.add('ball', { colour: '#fff3b0', at: [-0.13, 0.46, 0.24], size: [0.16, 0.16, 0.16], on: robot })
  scene.add('ball', { colour: '#fff3b0', at: [0.13, 0.46, 0.24], size: [0.16, 0.16, 0.16], on: robot })
  scene.add('box', { colour: '#b0713a', at: [0, 0.38, -0.32], size: [0.36, 0.32, 0.16], on: robot })
  scene.add('ball', { colour: '#f2c230', at: [-0.33, 0.3, 0.05], size: [0.17, 0.17, 0.17], on: robot })
  scene.add('ball', { colour: '#3b74d9', at: [0.33, 0.3, 0.05], size: [0.17, 0.17, 0.17], on: robot })
  const drops = Array.from({ length: 8 }, () => scene.add('ball', { colour: '#d8f1ff', size: [0, 0, 0] }))

  const show = (pose: Pose) => {
    const [px, pz] = at(pose.x, pose.y)
    robot.place(px, pose.lift, pz)
    robot.turn(pose.turn)
    robot.scale(1, pose.squash, 1)
    for (const flag of doors) flag.scale(1 + pose.door * 0.5, 1 + pose.door, 1 + pose.door * 0.5)
    drops.forEach((drop, i) => {
      const angle = (i / drops.length) * 2 * Math.PI
      const size = pose.splash * 0.18
      drop.place(px + Math.sin(angle) * (0.25 + pose.splash * 0.3), pose.splash * 0.9, pz + Math.cos(angle) * (0.25 + pose.splash * 0.3))
      drop.scale(size, size, size)
    })
  }
  show(waiting(level))
  return { show }
}
