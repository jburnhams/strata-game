// The Freight Depot, one place for Freight Shift and Market World: a brick warehouse by day: tall windows along the back with the sun coming through them, a great door open to
// the yard on the side the van drives off to, and dust hanging in the light. World coordinates: +x is the screen's left.
import { etchModelUrl } from '../api'
import { type Block, type MeshData, type Picture, readPicture, type Skin, type Stage, type SurfaceBlock } from '../engine'
import bayUrl from './textures/bay.jpg?url'
import brickNormalUrl from './textures/brick-normal.jpg?url'
import brickUrl from './textures/brick.jpg?url'
import floorNormalUrl from './textures/floor-normal.jpg?url'
import floorUrl from './textures/floor.jpg?url'
import grassUrl from './textures/grass.jpg?url'
import pavingNormalUrl from './textures/paving-normal.jpg?url'
import pavingUrl from './textures/paving.jpg?url'
import roadNormalUrl from './textures/road-normal.jpg?url'
import roadUrl from './textures/road.jpg?url'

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

type Slab = readonly [at: Place, size: Place]

/** Boxes as one mesh, a picture laid flat over each face: `tile` metres of the world to once across it, a flat face's
 * picture starting from `from`. */
function masonry(
  slabs: readonly Slab[],
  tile: number,
  colour: readonly [number, number, number],
  [left, top]: readonly [number, number] = [0, 0],
): MeshData {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (const [middle, size] of slabs)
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
          const at: Place = [...middle]
          const out = [0, 0, 0]
          at[axis]! += (side * size[axis]!) / 2
          at[u]! += (a! * size[u]!) / 2
          at[v]! += (b! * size[v]!) / 2
          out[axis] = side
          positions.push(...at)
          normals.push(...out)
          // Courses lie level on every upright face, and a floor's picture lies north up.
          const [across, down] = axis === 0 ? [at[2], -at[1]] : axis === 1 ? [at[0] - left, at[2] - top] : [at[0], -at[1]]
          uvs.push(across / tile, down / tile)
        }
        indices.push(...(side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map(n => from + n))
      }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colours: new Float32Array(Array.from({ length: positions.length / 3 }, () => [...colour, 1]).flat()),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
  }
}

async function picture(url: string): Promise<Picture> {
  const found = await fetch(new URL(url, document.baseURI))
  if (!found.ok) throw new Error(`No picture at ${url}.`)
  return readPicture(await found.blob())
}

const skin = async (colour: Promise<Picture>, relief?: Promise<Picture>): Promise<Skin> => {
  const [one, other] = await Promise.all([colour, relief])
  return { colour: one, relief: other }
}

/** The warehouse's pictures, read once however many vans' depots are built: each is then held once by what draws it. */
export function warehousePictures() {
  let read: Record<'walls' | 'floor' | 'bay' | 'paving' | 'road' | 'grass', Promise<Skin>> | null = null
  return () => {
    if (read) return read
    const floorRelief = picture(floorNormalUrl)
    return (read = {
      walls: skin(picture(brickUrl), picture(brickNormalUrl)),
      floor: skin(picture(floorUrl), floorRelief),
      bay: skin(picture(bayUrl), floorRelief),
      paving: skin(picture(pavingUrl), picture(pavingNormalUrl)),
      road: skin(picture(roadUrl), picture(roadNormalUrl)),
      grass: skin(picture(grassUrl)),
    })
  }
}

/** How far to each side of the middle the loading bay runs: whole squares out from the van's, to hold all that waits. */
export const bayHalf = (columns: number) => columns / 2 + Math.ceil((Math.max(columns + 1, 4) - columns) / 2)

/** How far under the van's floor the warehouse's own is. */
export const WAREHOUSE_DROP = -FLOOR

export function openWarehouse(
  room: Stage,
  on: Block,
  columns: number,
  rows: number,
  deep: number,
  pictures: ReturnType<typeof warehousePictures>,
) {
  const box = (colour: string, at: Place, size: Place, more: Partial<Parameters<Stage['add']>[1]> = {}) =>
    room.add('box', { on, colour, at, size, ...more })
  const back = -(rows / 2 + 0.9)
  const door = columns / 2 + 3.2
  const far = -(columns / 2 + 4.4)
  const [open, shut] = [back + 0.5, rows / 2 + 2.4] // the doorway, from the back to the front

  const [tall, mid] = [HIGH - FLOOR, (FLOOR + HIGH) / 2]
  const along = (from: number, to: number, low: number, high: number, z: number): Slab => [
    [(from + to) / 2, (low + high) / 2, z],
    [to - from, high - low, 0.3],
  ]
  const across = (from: number, to: number, low: number, high: number, x: number): Slab => [
    [x, (low + high) / 2, (from + to) / 2],
    [0.3, high - low, to - from],
  ]
  const near = rows / 2 + 7
  // The back wall is what is left round the windows, and the door's side what is left round the doorway.
  const edges = [far, ...WINDOWS.flatMap(c => [c - WIDE / 2, c + WIDE / 2]), door]
  const walls: Slab[] = [
    along(far, door, FLOOR, SILL, back - 0.15),
    along(far, door, HEAD, HIGH, back - 0.15),
    ...edges.flatMap((from, n): Slab[] => (n % 2 ? [] : [along(from, Math.max(from, edges[n + 1]!), SILL, HEAD, back - 0.15)])),
    [
      [far - 0.15, mid, (back + near) / 2],
      [0.3, tall, near - back],
    ],
    across(back, open, FLOOR, HIGH, door + 0.15),
    across(shut, near, FLOOR, HIGH, door + 0.15),
    across(open, shut, 2.9, HIGH, door + 0.15),
  ]
  const floor: Slab[] = [
    [
      [(far + door) / 2, FLOOR - 0.05, 3],
      [door - far, 0.1, 30],
    ],
  ]
  const surfaces: SurfaceBlock[] = []
  const lay = (
    slabs: Slab[],
    tile: number,
    plain: readonly [number, number, number],
    skinned: Promise<Skin>,
    from?: readonly [number, number],
  ) => {
    const surface = room.surface(masonry(slabs, tile, plain, from))
    surfaces.push(surface)
    // Without its pictures it stays the plain colour of them.
    skinned.then(
      skin => !surface.entity.isDestroyed && surface.dress(masonry(slabs, tile, [1, 1, 1], from), skin),
      () => undefined,
    )
  }
  const read = pictures()
  lay(walls, 2.4, [0.26, 0.09, 0.05], read.walls)
  lay(floor, 5, [0.25, 0.22, 0.19], read.floor)
  // The loading bay, a dock as high as the van's floor, its squares painted on: the picture has a line each metre, so it
  // starts on a corner of a square. It runs a line's width past the squares, for the outside lines to be whole.
  const bay: Slab = [
    [0, FLOOR / 2, (rows + 1 + deep) / 2],
    [2 * bayHalf(columns) + 0.08, -FLOOR, deep + 0.04],
  ]
  lay([bay], 5, [0.27, 0.24, 0.2], read.bay, [-columns / 2, rows / 2 + 0.5])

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
  // Outside: a pavement of setts, a kerb, the road with its worn dashes, and grass beyond.
  const ground = (from: number, to: number, top: number): Slab => [
    [door + (from + to) / 2, top - 0.06, 3],
    [to - from, 0.12, 30],
  ]
  // The pavement starts past the wall; the threshold is through its thickness.
  const threshold: Slab = [
    [door + 0.075, FLOOR - 0.04, (open + shut) / 2],
    [0.15, 0.12, shut - open],
  ]
  lay([threshold, ground(0.15, 2.45, FLOOR + 0.02)], 2, [0.3, 0.27, 0.23], read.paving)
  // The road's picture has its dashes down its middle.
  lay([ground(2.45, 4.75, FLOOR)], 3.2, [0.09, 0.09, 0.09], read.road, [door + 2, 0])
  lay([ground(4.75, 8.85, FLOOR + 0.01)], 3, [0.08, 0.12, 0.04], read.grass)
  for (const x of [2.45, 4.75]) box('#b7b0a2', [door + x, FLOOR - 0.01, 3], [0.14, 0.12, 30])
  for (const z of [open - 0.3, shut + 0.3])
    room.add('post', { on, colour: '#e0a92c', at: [door + 0.6, FLOOR + 0.35, z], size: [0.22, 0.7, 0.22] })

  // Lines painted on the floor for the van.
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
  return {
    drift,
    /** The walls and floor are not on `on`, so are shown and hidden with it. */
    visible: (shown: boolean) => surfaces.forEach(surface => surface.visible(shown)),
    /** Brings the floor up to 0, for one who walks on it. Whatever is on `on` is raised by raising that. */
    raise: () => surfaces.forEach(surface => surface.place(0, -FLOOR, 0)),
  }
}

/** The machines along the far wall: how far out from it each stands, and how far along from the van's near side (the
 * boiler from its far side). The sizes are of the plain shapes that stand in. */
const WORKS = [
  { stem: 'works-boiler', out: 0.75, z: -0.1, colour: '#8a4b2d', size: [1.1, 2, 1.1] },
  { stem: 'works-crane', out: 0.5, z: 0.4, colour: '#c79a2c', size: [0.3, 3.2, 0.3] },
  { stem: 'works-lathe', out: 0.6, z: 2.2, colour: '#4f6b52', size: [0.6, 1.3, 2.1] },
  { stem: 'works-drill', out: 0.55, z: 4, colour: '#3d4044', size: [0.7, 2, 0.6] },
  { stem: 'works-gears', out: 0.8, z: 5.1, colour: '#8a4b2d', size: [0.9, 0.5, 0.9] },
] as const

const machineUrl = (stem: string) => etchModelUrl('freight shift', stem, '', '', '', {})

/** What stands about the warehouse: crates on the door's side, clear of the doorway, and the old works' machines along
 * the other wall, from the back corner forward. */
export function stockWarehouse(room: Stage, on: Block, columns: number, rows: number) {
  for (const [y, dz] of [
    [0, 0],
    [0, 0.92],
    [0.8, 0.46],
  ] as const)
    room.model(etchModelUrl('prop', '', '', '', '', {}), {
      on,
      at: [columns / 2 + 2.6, FLOOR + y, rows / 2 + 3 + dz],
      instead: raw => void room.add('box', { on: raw, colour: '#8a6a44', at: [0, 0.4, 0], size: [0.86, 0.8, 0.86] }),
    })
  const wall = columns / 2 + 4.4
  for (const { stem, out, z, colour, size } of WORKS)
    room.model(machineUrl(stem), {
      on,
      at: [out - wall, FLOOR, rows / 2 + z - (stem === 'works-boiler' ? rows : 0)],
      turn: 0,
      instead: raw => void room.add('box', { on: raw, colour, at: [0, size[1] / 2, 0], size: [...size] }),
    })
}
