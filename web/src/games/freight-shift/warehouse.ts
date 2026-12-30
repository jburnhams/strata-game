// The depot as a brick warehouse by day: tall windows along the back with the sun coming through them, a great door open to
// the yard on the side the van drives off to, and dust hanging in the light. World coordinates: +x is the screen's left.
import type { Block, MeshData, Room } from '../../engine'

type Place = [x: number, y: number, z: number]

/** Where the sun is, from the middle of the floor: behind the back wall and off to the door's side. */
export const SUN: Place = [6, 7.5, -6]
const FLOOR = -0.6
const HIGH = 4.2
const WINDOWS = [-3.5, 0, 3.5]
const WIDE = 2.3
const SILL = 0.35
const HEAD = 3.5
const MOTES = 90

/** A box of one, about its middle, all one colour (in linear light). */
function brick(colour: readonly [number, number, number]): MeshData {
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  for (const axis of [0, 1, 2])
    for (const side of [-1, 1]) {
      const from = positions.length / 3
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3]
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const at = [0, 0, 0]
        const out = [0, 0, 0]
        at[axis] = side / 2
        at[u] = a! / 2
        at[v] = b! / 2
        out[axis] = side
        positions.push(...at)
        normals.push(...out)
      }
      indices.push(...(side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map(n => from + n))
    }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colours: new Float32Array(Array.from({ length: 24 }, () => [...colour, 1]).flat()),
    indices: new Uint32Array(indices),
  }
}

const SHADES = [
  [0.3, 0.085, 0.045],
  [0.23, 0.062, 0.035],
  [0.36, 0.13, 0.065],
  [0.17, 0.05, 0.035],
] as const

export function openWarehouse(room: Room, on: Block, columns: number, rows: number) {
  const box = (colour: string, at: Place, size: Place, more: Partial<Parameters<Room['add']>[1]> = {}) =>
    room.add('box', { on, colour, at, size, ...more })
  const back = -(rows / 2 + 0.9)
  const door = columns / 2 + 3.2
  const far = -(columns / 2 + 4.4)
  const [open, shut] = [back + 0.5, rows / 2 + 2.4] // the doorway, from the back to the front

  // Bricks, course by course, each drawn from one of a few shades.
  const laid: number[][] = SHADES.map(() => [])
  let n = 0
  /** A run of brickwork along x or z, but for the openings in it. */
  const wall = (along: 0 | 2, off: number, from: number, to: number, holes: (a: number, y: number) => boolean) => {
    const [long, tall] = [0.46, 0.17]
    for (let course = 0; FLOOR + course * tall < HIGH; course += 1)
      for (let a = from - (course % 2) * (long / 2); a < to; a += long) {
        const [lo, hi] = [Math.max(from, a), Math.min(to, a + long - 0.025)]
        const y = FLOOR + course * tall + tall / 2
        if (hi - lo < 0.08) continue
        // Cut to the sides of an opening, a brick at a time.
        for (let s = lo; s < hi - 0.02; s += 0.1) {
          if (holes(s + 0.05, y)) continue
          let e = s
          while (e < hi - 0.02 && !holes(e + 0.05, y)) e += 0.1
          const [mid, size] = [(s + Math.min(e, hi)) / 2, Math.min(e, hi) - s]
          n += 1
          const shade = (n * 7 + course * 3 + ((n * n) % 5)) % SHADES.length
          const sx = along === 0 ? size : 0.3
          const sz = along === 0 ? 0.3 : size
          const x = along === 0 ? mid : off
          const z = along === 0 ? off : mid
          laid[shade]!.push(sx, 0, 0, 0, 0, tall - 0.025, 0, 0, 0, 0, sz, 0, x, y, z, 1)
          s = e
        }
      }
  }
  const inWindow = (x: number, y: number) => y > SILL && y < HEAD && WINDOWS.some(c => Math.abs(x - c) < WIDE / 2)
  wall(0, back - 0.15, far, door, inWindow)
  wall(2, far - 0.15, back, rows / 2 + 7, () => false)
  wall(2, door + 0.15, back, rows / 2 + 7, (z, y) => z > open && z < shut && y < 2.9)
  SHADES.forEach((shade, i) => room.scatter(brick(shade), new Float32Array(laid[i]!), { castShadows: true }))

  for (const c of WINDOWS) {
    // The sky outside, then the frame: its bars throw their shadows on the floor.
    box('#dcecff', [c, (SILL + HEAD) / 2, back - 0.45], [WIDE + 0.3, HEAD - SILL + 0.3, 0.02], { unlit: true, castShadows: false })
    for (const dx of [-WIDE / 2, -WIDE / 6, WIDE / 6, WIDE / 2])
      box('#20282c', [c + dx, (SILL + HEAD) / 2, back - 0.08], [0.07, HEAD - SILL, 0.07])
    for (const y of [SILL, SILL + 0.8, SILL + 1.6, SILL + 2.4, HEAD]) box('#20282c', [c, y, back - 0.08], [WIDE, 0.07, 0.07])
    box('#b9ab92', [c, SILL - 0.06, back + 0.02], [WIDE + 0.25, 0.12, 0.3])
    box('#b9ab92', [c, HEAD + 0.1, back - 0.02], [WIDE + 0.25, 0.2, 0.2])
  }
  // Iron posts between the windows.
  for (const x of [-5.25, -1.75, 1.75, 5.25].filter(x => x > far + 0.3 && x < door - 0.3))
    box('#242c30', [x, (FLOOR + HIGH) / 2, back + 0.08], [0.16, HIGH - FLOOR, 0.16])

  // The doorway: its frame, the shutter rolled up over it, and the sunlit yard beyond.
  for (const z of [open, shut]) box('#c99b2e', [door + 0.02, 1.15, z], [0.36, 3.5, 0.18])
  room.add('post', { on, colour: '#8e9aa2', at: [door + 0.05, 3.1, (open + shut) / 2], size: [0.5, shut - open, 0.5] }).turn(0, 90)
  // Outside: a pale forecourt, the road with its dashes, and grass beyond, all brighter than anything indoors.
  const outside = (colour: string, x: number, wide: number) => box(colour, [door + x, FLOOR - 0.04, 3], [wide, 0.12, 30], { glow: 0.35 })
  outside('#e4ddcb', 1.3, 2.3)
  outside('#8d9098', 3.6, 2.3)
  outside('#8fb45e', 6.8, 4.1)
  for (let z = -5; z <= 10; z += 1.6) box('#ffffff', [door + 3.6, FLOOR + 0.03, z], [0.12, 0.01, 0.8], { glow: 0.5 })
  for (const z of [open - 0.3, shut + 0.3])
    room.add('post', { on, colour: '#e0a92c', at: [door + 0.6, FLOOR + 0.35, z], size: [0.22, 0.7, 0.22] })
  room.lamp({ at: [door + 0.6, 2.2, (open + shut) / 2], colour: '#dfeaff', strength: 14, reach: 7 })

  // The floor: worn concrete, lines painted for the van.
  box('#8b857a', [-0.3, FLOOR - 0.05, 3], [door - far + 0.6, 0.1, 30])
  for (const z of [-rows / 2 - 0.45, rows / 2 + 0.45]) box('#c99b2e', [columns / 2 + 2.2, FLOOR + 0.008, z], [2, 0.012, 0.09])

  // Shafts of light: sheets of thin brightness leaning from each window the way the sun shines.
  const [sx, sy, sz] = SUN
  const lean = (Math.atan2(sz, sy) * 180) / Math.PI // from upright towards the viewer
  const skew = (Math.atan2(sx, Math.hypot(sy, sz)) * 180) / Math.PI
  const up = [sx, sy, sz].map(v => v / Math.hypot(sx, sy, sz)) as Place
  const length = ((HEAD + SILL) / 2 - FLOOR) / up[1]
  for (const c of WINDOWS)
    for (const [across, share] of [
      [-0.45, 1],
      [0.45, 0.85],
    ] as const) {
      const sheet = room.board(
        [WIDE * 0.7, length * share],
        [64, 128],
        pen => {
          const down = pen.createLinearGradient(0, 0, 0, 128)
          down.addColorStop(0, 'rgba(255,236,190,0.55)')
          down.addColorStop(1, 'rgba(255,236,190,0.06)')
          pen.fillStyle = down
          for (let x = 0; x < 64; x += 1) {
            pen.globalAlpha = Math.sin((Math.PI * x) / 63) ** 1.5 * (0.6 + 0.4 * Math.sin(x * 0.55 + c))
            pen.fillRect(x, 0, 1, 128)
          }
        },
        on,
      )
      const half = (length * share) / 2
      sheet.block.place(c + across - up[0] * half, (SILL + HEAD) / 2 - up[1] * half, back - up[2] * half)
      sheet.block.turn(0, lean, -skew)
    }

  // Dust, turning slowly in the light.
  const motes = Array.from({ length: MOTES }, (_, i) => {
    const r = (k: number) => (Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1
    const c = WINDOWS[i % WINDOWS.length]!
    const t = Math.abs(r(1))
    const size = 0.012 + 0.018 * Math.abs(r(4))
    return {
      block: room.add('ball', {
        on,
        colour: '#fff1cc',
        at: [0, 0, 0],
        size: [size, size, size],
        glow: 0.9,
        unlit: true,
        castShadows: false,
      }),
      at: [c - sx * t * 0.45 + r(2) * 0.9, 2.6 - t * 2.6 + r(3) * 0.4, back + 0.3 + t * 3.4] as Place,
      phase: r(5) * 7,
    }
  })
  let clock = 0
  const drift = (dt: number) => {
    clock += dt
    for (const { block, at, phase } of motes)
      block.place(
        at[0] + 0.18 * Math.sin(clock * 0.21 + phase),
        at[1] + 0.14 * Math.sin(clock * 0.16 + phase * 2),
        at[2] + 0.16 * Math.cos(clock * 0.13 + phase),
      )
  }
  drift(0)
  return { drift }
}
