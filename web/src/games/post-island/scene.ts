import { surround } from './ambient'
import { lowSpec } from '../../engine/quality'
import type { Block, BlockScene } from '../../engine'
import { type ModelName, MODELS, modelUrl, PLAIN_TREES, shadeUrl, TREES, TUPPENCE } from './assets'
import { type Hazard, isHazard, ITEMS, type Level, spot, startOf, tileAt } from './rules'
import { CALM, degrees, ease, mix, mopping, part, type Pose, SEA, tickling, VANISH } from './story'

export const DOORS = { A: 'Red', B: 'Blue', C: 'Yellow', D: 'Purple' } as const
export type DoorMark = keyof typeof DOORS
export const DOOR_COLOURS: Record<string, string> = { A: '#d64545', B: '#3b74d9', C: '#ffdf3d', D: '#8b4fc4', G: '#d64545' }
const GATE_COLOUR = '#e8792b'

export type Island = {
  readonly show: (pose: Pose) => void
  /** Where a square is in the picture, as shares of its width and height. */
  readonly spot: (x: number, y: number) => readonly [left: number, top: number] | null
}

/** How the island is seen, in the game and in the little shows before its chapters. */
export const LOOK = { cartoon: true } as const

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

const THINGS = { r: 'feather', f: 'bucket', m: 'mop', p: null } as const
type Thing = keyof typeof THINGS

/** Something to fetch, on a block of its own. */
function buildItem(scene: BlockScene, thing: Thing): Block {
  const block = scene.group()
  const name = THINGS[thing]
  const plain = { r: '#e8559a', f: '#3b74d9', m: '#f2c230', p: '#c08a4e' }[thing]
  if (name)
    scene.model(modelUrl(name), {
      scale: MODELS[name].scale,
      on: block,
      instead: on => scene.add('post', { colour: plain, at: [0, 0.2, 0], size: [0.22, 0.4, 0.22], on }),
    })
  else {
    // One long board, enough to bridge a hole, with the ends of two nails.
    scene.add('box', { colour: plain, size: PLANK, on: block })
    for (const end of [-0.44, 0.44]) {
      scene.add('box', { colour: '#e2b06f', at: [0, 0.002, end * 1.12], size: [PLANK[0], PLANK[1], 0.03], on: block })
      scene.add('ball', { colour: '#6b5b4a', at: [0, PLANK[1] / 2, end], size: [0.07, 0.03, 0.07], on: block })
    }
  }
  // The mop's own handle is as thin as a hair from up here.
  if (thing === 'm') {
    scene.add('post', { colour: '#e0a052', at: [0, 0.62, 0], size: [0.08, 0.96, 0.08], on: block })
    scene.add('post', { colour: '#d64545', at: [0, 0.2, 0], size: [0.17, 0.12, 0.17], on: block })
  }
  return block
}

/** As long as a hole is wide and a little over, and wide enough for her wheels. */
const PLANK = [0.46, 0.07, 1.02] as const

/** The sides of a hole, from the top, from earth to a purple dark: how far down each ends, its colour, and how much it shines. */
const EARTH = [
  [0.16, '#a8683c', 0],
  [0.34, '#8a4a5c', 0.15],
  [0.54, '#6d3f9c', 0.3],
  [0.76, '#46309a', 0.3],
  [1.9, '#1c1458', 0.2],
] as const

/** A hole to nowhere: ragged earth going down into the dark, with something in there that looks out. */
function buildHole(scene: BlockScene, on: Block, grass: string) {
  let top = 0
  for (const [index, [foot, colour, glow]] of EARTH.entries()) {
    // Each ring sticks out a little further than the one above, so the edges of the earth show as steps.
    const thick = 0.03 + index * 0.025
    for (const [dx, dz] of SIDES) {
      const out = 0.5 - thick / 2
      const size = [dx ? thick : 1, foot - top, dz ? thick : 1] as const
      scene.add('box', { colour, glow, at: [dx * out, -(top + foot) / 2, dz * out], size, on })
    }
    top = foot
  }
  scene.add('box', { colour: '#000000', at: [0, -top, 0], size: [1, 0.02, 1], on })
  // Grass over the corners makes the mouth round, and clods and stones make it ragged.
  for (const [dx, dz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    scene.add('box', { colour: grass, at: [dx * 0.4, -0.06, dz * 0.4], size: [0.17, 0.12, 0.17], on })
    scene.add('box', { colour: grass, at: [dx * 0.37, -0.061, dz * 0.37], size: [0.17, 0.12, 0.17], on }).turn(45)
  }
  for (let i = 0; i < 14; i += 1) {
    const angle = (i / 14) * 2 * Math.PI
    const size = 0.1 + 0.05 * ((i * 5) % 3)
    const colour = ['#a8734a', '#8a5a35', '#b9b2a3'][i % 3]!
    scene.add('ball', { colour, at: [0.46 * Math.sin(angle), -0.01, 0.46 * Math.cos(angle)], size: [size, size * 0.7, size], on })
  }
  for (const side of [-0.09, 0.09]) {
    scene.add('ball', { colour: '#ffe066', glow: 0.8, at: [side, -0.5, 0.36], size: [0.12, 0.15, 0.06], on })
    scene.add('ball', { colour: '#1c1917', at: [side, -0.48, 0.325], size: [0.05, 0.08, 0.03], on })
  }
}

type Foe = { readonly kind: Hazard; readonly key: string; readonly block: Block; readonly x: number; readonly z: number }

/** A hazard, on a block of its own that `showFoe` moves. A hole's block is the plank that goes over it. */
function buildHazard(scene: BlockScene, kind: Hazard, x: number, z: number, grass: string): Block {
  const block = scene.group()
  block.place(x, 0, z)
  if (kind === 'R') {
    scene.model(modelUrl('dragon'), {
      scale: MODELS.dragon.scale,
      on: block,
      instead: on => {
        scene.add('ball', { colour: '#3f9e5a', at: [0, 0.35, 0], size: [0.6, 0.7, 0.6], on })
        scene.add('ball', { colour: '#57bd72', at: [0, 0.75, 0.12], size: [0.42, 0.36, 0.46], on })
        for (const side of [-0.13, 0.13]) scene.add('ball', { colour: '#ffffff', at: [side, 0.86, 0.3], size: [0.12, 0.12, 0.1], on })
        for (const side of [-0.38, 0.38]) scene.add('box', { colour: '#2f7f47', at: [side, 0.5, -0.12], size: [0.34, 0.3, 0.04], on })
      },
    })
  } else if (kind === 'F') {
    scene.model(modelUrl('fire'), {
      scale: MODELS.fire.scale,
      on: block,
      instead: on => {
        scene.add('cone', { colour: '#f0702a', at: [0, 0.35, 0], size: [0.55, 0.7, 0.55], on })
        scene.add('cone', { colour: '#ffd23d', at: [0, 0.22, -0.12], size: [0.34, 0.44, 0.34], on })
      },
    })
  } else if (kind === 'M') {
    for (const [dx, dz, size, tall] of [
      [0, 0, 0.78, 0.24],
      [0.24, -0.22, 0.42, 0.3],
      [-0.26, 0.16, 0.38, 0.34],
      [0.2, 0.26, 0.3, 0.2],
    ] as const) {
      scene.add('ball', { colour: '#b661e8', at: [dx, 0.02, dz], size: [size, tall, size], on: block })
    }
    // It has eyes, as slime does.
    for (const side of [-0.12, 0.08]) {
      scene.add('ball', { colour: '#ffffff', at: [side, 0.17, -0.12], size: [0.14, 0.14, 0.14], on: block })
      scene.add('ball', { colour: '#1c1917', at: [side, 0.19, -0.18], size: [0.07, 0.07, 0.05], on: block })
    }
  } else {
    buildHole(scene, block, grass)
  }
  return block
}

const GIGGLE = 1.35 // metres up, how far a tickled dragon floats before it is gone

/** How a hazard looks, at `calm` through being dealt with. The rest of the pose is about it only if it is the one she is at. */
function showFoe({ kind, key, block, x, z }: Foe, pose: Pose) {
  const now = pose.foe === key
  const calm = pose.done.includes(key) ? 1 : now ? pose.calm : 0
  const act = now ? pose.act : 0
  if (kind === 'R') {
    // Shaking and hopping with laughter, more and more, until it is so light that it floats away head over heels, and is gone.
    const { laughing, flick, side } = tickling(calm)
    const shake = Math.sin(calm * 95) * laughing
    const up = ease(part(calm, 0.72, 1))
    const towards = (((pose.turn % 360) + 540) % 360) - 180 // from facing the player to facing her
    block.place(x + 0.03 * flick, GIGGLE * up + 0.14 * Math.abs(shake) * (1 - up), z)
    block.turn(180 + (now ? towards * pose.notice : 0), 16 * act - 20 * laughing - 360 * up, 14 * shake + 14 * side)
    const left = 1 - ease(part(calm, 0.82, 1))
    const wide = left * (1 + 0.22 * act - 0.05 * shake)
    block.scale(wide, left * (1 - 0.08 * act + 0.12 * shake), wide)
  } else if (kind === 'M') {
    // Wiped thinner from side to side, pushed about by the mop.
    const { clean, side } = mopping(calm)
    const left = 1 - ease(clean)
    const way = (pose.turn * Math.PI) / 180
    const push = now ? 0.14 * side * left : 0
    block.place(x + push * Math.cos(way), 0, z - push * Math.sin(way))
    block.scale(left * (1 + 0.2 * act + 0.12 * Math.abs(push)), left * (1 - 0.3 * act), left * (1 + 0.2 * act))
  } else if (kind === 'F') {
    const left = 1 - calm
    const wide = left * (1 + 0.2 * act)
    block.scale(wide, left * (1 - 0.3 * act), wide)
  }
}

const GRASSES = ['shortGrass', 'tallGrass', 'wispyGrass', 'shortGrass', 'sprig'] as const
const FINDS = [
  'daisies',
  'buttercups',
  'poppies',
  'cornflowers',
  'pinks',
  'bluebells',
  'lavender',
  'dandelions',
  'clover',
  'fern',
  'toadstools',
  'mushrooms',
  'pebbles',
  'sandPebbles',
] as const

/** What stands in for a small thing whose model cannot be had: it is simply left out. */
const nothing = () => undefined

/** Numbers from 0 to 1 that are always the same for the same `seed` and `n`. */
const dice = (seed: number) => (n: number) => {
  const value = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453
  return value - Math.floor(value)
}

/** Grasses, and most times a flower, mushroom or stone, round the edges of an empty square, where they hide nothing. */
function dress(scene: BlockScene, x: number, z: number, seed: number, turn: number) {
  const roll = dice(seed) // the same square is always dressed the same
  const first = Math.floor(roll(1) * 4)
  for (let patch = 0; patch < 3; patch += 1) {
    // Each on a side of its own, so they do not grow through one another.
    const [dx, dz] = SIDES[(first + patch) % 4]!
    const [along, out] = [roll(patch * 5 + 2) * 0.6 - 0.3, 0.33 + roll(patch * 5 + 3) * 0.06]
    const found = patch === 0 && roll(4) < 0.85
    // Finds are dealt in turn, so that neighbours differ and a small island has most of them.
    const name = found ? FINDS[turn % FINDS.length]! : GRASSES[Math.floor(roll(patch * 5 + 6) * GRASSES.length)]!
    scene.model(shadeUrl(name, roll(patch * 5 + 20)), {
      scale: MODELS[name].scale * ((found ? 1.7 : 1.2) + roll(patch * 5 + 4) * 1.1),
      at: [x + (dx ? dx * out : along), 0, z + (dz ? dz * out : along)],
      turn: roll(patch * 5 + 5) * 360,
      instead: nothing,
    })
  }
}

/** Layers of earth and stones showing in the cliff that faces the player. */
function strata(scene: BlockScene, width: number, front: number) {
  for (const [y, thick, colour] of [
    [-0.27, 0.09, '#a97c4a'],
    [-0.75, 0.16, '#b88c55'],
    [-1.35, 0.3, '#a27445'],
  ] as const)
    scene.add('box', { colour, at: [0, y, front], size: [width + 0.02, thick, 0.03] })
  for (let i = 0; i < width * 5; i += 1) {
    const size = 0.07 + ((i * 7) % 5) * 0.022
    const name = i % 3 ? 'darkStone' : 'lightStone'
    const scale = size / 0.112 // the stone's own height
    const at = [
      -width / 2 + 0.12 + ((i * 0.618) % 1) * (width - 0.24),
      -0.38 - ((((Math.sin(i * 91.7) * 43758.5453) % 1) + 1) % 1) * 1.1 - size / 2, // a model stands on its place
      front,
    ] as const
    scene.model(modelUrl(name), { at, scale: scale * MODELS[name].scale, instead: nothing })
  }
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
  // Its squares are all one block, but for the holes.
  const land = (left: number, right: number, back: number, front: number) =>
    scene.add('box', {
      colour: '#c9a46a',
      at: [(left + right) / 2, SEA / 2 - 0.11, (back + front) / 2],
      size: [right - left, -SEA - 0.22, back - front],
    })
  const [west, north] = [-width / 2 - 0.03, depth / 2 + 0.03]
  if (!level.map.some(row => row.includes('P'))) {
    land(west, -west, north, -north)
    if (!lowSpec()) strata(scene, width, -north)
  } else
    for (const [y, row] of level.map.entries()) {
      const [back, front] = [y === 0 ? north : depth / 2 - y, y === depth - 1 ? -north : depth / 2 - y - 1]
      for (const { index, 0: run } of row.matchAll(/[^P]+/g)) {
        const [left, right] = [index, index + run.length].map(x => (x === 0 ? west : x === width ? -west : x - width / 2))
        land(left!, right!, back, front)
      }
    }

  const doors: { mark: string; flag: Block; parcel: Block }[] = []
  const bars: Block[] = []
  const trees: [Block, number][] = []
  const buttons: Block[] = []
  const foes: Foe[] = []
  const items: { thing: string; block: Block; x: number; z: number }[] = []
  let pile: readonly [x: number, z: number] | null = null
  let pond: readonly [x: number, z: number] | null = null
  for (let y = 0; y < depth; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tile = tileAt(level, x, y)
      const [px, pz] = at(x, y)
      const water = tile === '~'
      const colour = water ? '#4bb4e6' : (x + y) % 2 ? '#8ccb5e' : '#9bd66d'
      if (tile !== 'P') scene.add('box', { colour, at: [px, water ? -0.24 : -0.1, pz], size: [0.96, 0.2, 0.96] })
      if (tile === '.' && !lowSpec()) dress(scene, px, pz, x * 7 + y * 13 + width, x * 3 + y * 5 + width)
      if (isHazard(tile)) foes.push({ kind: tile, key: spot(x, y), block: buildHazard(scene, tile, px, pz, colour), x: px, z: pz })
      // On a pale plate, so it stands out as something to have.
      if (tile in THINGS) scene.add('post', { colour: '#fff3c4', at: [px, 0.01, pz], size: [0.8, 0.04, 0.8] })
      if (tile in THINGS && tile !== 'p') items.push({ thing: tile, block: buildItem(scene, tile as Thing), x: px, z: pz })
      if (tile === 'p') pile = [px, pz]
      if (water) pond = [px, pz]
      if (tile === 'T') {
        const turn = (x * 5 + y * 3) * 40
        // Dealt in turn, so that neighbours differ and a small island has several kinds.
        const kinds = lowSpec() ? PLAIN_TREES : TREES
        const name = kinds[(x * 5 + y * 7 + width) % kinds.length]!
        const roll = dice(x * 11 + y * 17 + width)
        const tree = scene.model(shadeUrl(name, roll(1)), {
          scale: MODELS[name].scale * (0.75 + roll(2) * 0.45),
          at: [px, 0, pz],
          turn,
          instead: on => {
            scene.add('post', { colour: '#8a5a35', at: [0, 0.2, 0], size: [0.16, 0.4, 0.16], on })
            scene.add('cone', { colour: '#3f8f4d', at: [0, 0.75, 0], size: [0.75, 0.9, 0.75], on })
          },
        })
        trees.push([tree, turn])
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
  // A plank for each hole, so the one that covers it is one that she has carried there.
  const planks = pile ? foes.filter(({ kind }) => kind === 'P').map(hole => ({ hole, block: buildItem(scene, 'p') })) : []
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
      scene.add('ball', { colour: TUPPENCE.body, at: [0, 0.36, 0], size: [0.6, 0.6, 0.6], on })
      scene.add('ball', { colour: TUPPENCE.eye, at: [-0.13, 0.46, 0.24], size: [0.16, 0.16, 0.16], on })
      scene.add('ball', { colour: TUPPENCE.eye, at: [0.13, 0.46, 0.24], size: [0.16, 0.16, 0.16], on })
      scene.add('box', { colour: TUPPENCE.bag, at: [0, 0.38, -0.32], size: [0.36, 0.32, 0.16], on })
      scene.add('ball', { colour: TUPPENCE.wheel, at: [-0.33, 0.3, 0.05], size: [0.17, 0.17, 0.17], on })
      scene.add('ball', { colour: '#3b74d9', at: [0.33, 0.3, 0.05], size: [0.17, 0.17, 0.17], on })
    },
  })
  const breath = Array.from({ length: 9 }, (_, i) =>
    scene.add('ball', { colour: ['#f0702a', '#ffb02e', '#ffe066'][i % 3]!, size: [0, 0, 0] }),
  )
  const puffs = Array.from({ length: 6 }, () => scene.add('ball', { colour: '#6b6660', size: [0, 0, 0] }))
  const stars = Array.from({ length: 5 }, () => scene.add('ball', { colour: '#ffd23d', size: [0, 0, 0] }))
  // Which way is forward for her, on the ground in front, for as long as she is on it.
  const compass = level.compass ? scene.group() : null
  if (compass) {
    scene.add('box', { colour: '#fff3c4', at: [0, 0, 0.62], size: [0.14, 0.03, 0.34], on: compass })
    scene.add('box', { colour: '#fff3c4', at: [-0.09, 0, 0.8], size: [0.12, 0.03, 0.34], on: compass }).turn(45)
    scene.add('box', { colour: '#fff3c4', at: [0.09, 0, 0.8], size: [0.12, 0.03, 0.34], on: compass }).turn(-45)
  }
  const suds = Array.from({ length: 12 }, (_, i) =>
    scene.add('ball', { colour: ['#ffffff', '#d8f1ff', '#ffd9f2'][i % 3]!, size: [0, 0, 0] }),
  )
  const drops = Array.from({ length: 8 }, () => scene.add('ball', { colour: '#d8f1ff', size: [0, 0, 0] }))

  const around = lowSpec() ? null : surround(scene, { width, depth, trees })
  const show = (pose: Pose) => {
    around?.(performance.now() / 1000)
    const [px, pz] = at(pose.x, pose.y)
    middle.place(px, pose.lift + MIDDLE, pz)
    middle.turn(pose.turn, pose.tilt)
    middle.scale(pose.size, pose.size, pose.size)
    robot.turn(pose.rock)
    robot.place(0, -MIDDLE, 0)
    robot.scale(1, pose.squash, pose.flat)
    for (const [side, raised] of [
      ['left', pose.left],
      ['right', pose.right],
    ] as const) {
      const out = side === 'left' ? 1 : -1
      for (const part of ['arm', 'hand']) robot.swing(`${side} ${part}`, [out * SHOULDER[0], SHOULDER[1]], out * raised)
    }
    const grounded = Number(pose.lift > -0.1 && pose.lift < 0.3)
    compass?.place(px, 0.03, pz)
    compass?.turn(pose.turn)
    compass?.scale(grounded, grounded, grounded)
    for (const { mark, flag, parcel } of doors) {
      const open = pose.given.includes(mark) ? 1 : mark === pose.at ? pose.door : 0
      flag.scale(1 + open * 0.5, 1 + open, 1 + open * 0.5)
      parcel.scale(open, open, open)
    }
    for (const foe of foes) showFoe(foe, pose)
    const foe = foes.find(({ key }) => key === pose.foe)
    // Above her head, one over another; those over the one being used come down as it goes.
    const above = (thing: string) => {
      const place = pose.kit.indexOf(thing)
      const under = foe && pose.kit.slice(0, place).includes(ITEMS[foe.kind]) ? pose.spent : 0
      return pose.lift + 0.95 + 0.4 * (Math.max(0, place) - under)
    }
    for (const { thing, block, x, z } of items) {
      const at = pose.kit.includes(thing) ? 1 : thing === pose.taking ? pose.taken : 0
      const using = foe && thing === ITEMS[foe.kind]
      const hop = 0.5 * Math.sin(Math.PI * at)
      const left = pose.used.includes(thing) ? 0 : using ? 1 - pose.spent : 1
      const size = left * (1 + 0.6 * Math.sin(Math.PI * (1 - left))) * (at === 1 ? pose.size : 1)
      block.scale(size, size, size)
      if (using && thing === 'm') {
        // Down on the slime with its handle to her, over and back across it.
        const { clean, side } = mopping(pose.calm)
        const down = ease(part(pose.calm, 0, 0.14)) * (1 - ease(part(pose.calm, 0.8, VANISH)))
        const [way, across] = [(pose.turn * Math.PI) / 180, 0.34 * side * down]
        const far = 0.12 * Math.sin(clean * 9) * down
        block.place(
          mix(px, foe.x, down) + across * Math.cos(way) + far * Math.sin(way),
          mix(above(thing), 0.03 + 0.2 * (1 - ease(clean)), down),
          mix(pz, foe.z, down) - across * Math.sin(way) + far * Math.cos(way),
        )
        block.turn(pose.turn, -24 * down, 9 * side * down)
        continue
      }
      if (using && thing === 'r') {
        // Held out to the dragon with its tip on it, and flicked.
        const { side, chin, flick } = tickling(pose.calm)
        const out = ease(part(pose.calm, 0, 0.12)) * (1 - ease(part(pose.calm, 0.74, VANISH)))
        const [way, across] = [(pose.turn * Math.PI) / 180, 0.3 * side + 0.07 * flick]
        const near = 0.56 // of a square from it
        block.place(
          mix(px, foe.x - near * Math.sin(way) + across * Math.cos(way), out),
          mix(above(thing), 0.28 + 0.12 * side + 0.32 * chin + 0.03 * Math.abs(flick), out),
          mix(pz, foe.z - near * Math.cos(way) - across * Math.sin(way), out),
        )
        block.turn(pose.turn, 48 * out, 26 * flick * out)
        block.scale(size * (1 + 0.5 * out), size * (1 + 0.5 * out), size * (1 + 0.5 * out)) // so its tip is seen to get there
        continue
      }
      block.place(mix(x, px, at), mix(0.03, above(thing) + 0.03, at) + hop, mix(z, pz, at))
      const swung = using ? Math.sin(Math.PI * pose.calm) : 0
      block.turn(0, swung * (55 + 35 * Math.sin(pose.calm * 30)))
    }
    for (const [index, { hole, block }] of planks.entries()) {
      const held = pose.kit.includes('p') ? 1 : pose.taking === 'p' ? pose.taken : 0
      const down = pose.done.includes(hole.key) ? 1 : pose.foe === hole.key ? ease(part(pose.calm, 0.15, 0.7)) : 0
      const way = pose.laid[hole.key] ?? pose.turn
      const [x, z] = [mix(pile![0], px, held), mix(pile![1], pz, held)]
      const high = 0.07 + index * PLANK[1] + above('p') * held
      const hop = 0.5 * Math.sin(Math.PI * held) + 0.35 * Math.sin(Math.PI * down)
      block.place(mix(x, hole.x, down), mix(high, 0.05, down) + hop, mix(z, hole.z, down))
      block.turn(mix(25, way, held), 22 * Math.sin(Math.PI * down))
      const size = held === 1 ? mix(pose.size, 1, down) : 1
      block.scale(size, size, size)
    }
    // Suds fly off the mop, and float up when the floor is clean.
    const mop = foe?.kind === 'M' ? mopping(pose.calm) : null
    // The same drops are the dragon's tears of laughter, which fly out all round its head.
    const cry = foe?.kind === 'R' ? tickling(pose.calm).laughing * (1 - part(pose.calm, 0.7, 0.8)) : 0
    suds.forEach((bubble, i) => {
      if (cry) {
        const age = (pose.calm * 6 + i / suds.length) % 1
        const [angle, out] = [i * 2.4, 0.15 + 0.45 * age]
        const size = 0.09 * cry * Math.sin(Math.PI * age)
        bubble.place(foe!.x + out * Math.sin(angle), 0.85 + 0.5 * age - 1.1 * age * age, foe!.z + out * Math.cos(angle))
        return bubble.scale(size, size * 1.3, size)
      }
      if (!mop) return bubble.scale(0, 0, 0)
      const age = (pose.calm * 4 + i / suds.length) % 1
      const size = (0.07 + 0.05 * (i % 3)) * Math.sin(Math.PI * age) * part(mop.clean, 0, 0.15) * (1 - part(pose.calm, 0.9, 1))
      const angle = i * 2.4
      bubble.place(
        foe!.x + (0.15 + 0.3 * age) * Math.sin(angle) + 0.25 * mop.side,
        0.06 + 0.55 * age,
        foe!.z + (0.15 + 0.3 * age) * Math.cos(angle),
      )
      bubble.scale(size, size, size)
    })
    breath.forEach((ball, i) => {
      const far = (i + 1) / breath.length // from the dragon's mouth to all over her
      const flicker = 1 + 0.25 * Math.sin(pose.flame * 9 + i * 2.4)
      const size = pose.flame * (0.1 + 0.3 * far) * flicker
      const [fx, fz] = foe ? [foe.x, foe.z] : [px, pz]
      ball.place(
        fx + (px - fx) * (0.35 + 0.75 * far),
        0.62 - 0.25 * far + 0.05 * Math.sin(i * 5),
        fz + (pz - fz) * (0.35 + 0.75 * far) + 0.1 * Math.sin(i * 3),
      )
      ball.scale(size, size, size)
    })
    // From a fire as it goes out, or from her.
    const out = foe?.kind === 'F' && pose.calm > 0.35 ? (pose.calm - 0.35) / 0.65 : 0
    const [sx, sy, sz] = out && foe ? [foe.x, 0.1, foe.z] : [px, Math.max(0, pose.lift) + 0.5, pz]
    const smoke = out || pose.smoke
    puffs.forEach((puff, i) => {
      const age = (smoke * 2.5 + i / puffs.length) % 1
      const size = 0.26 * Math.sin(Math.PI * age) * Math.min(1, smoke * 8, (1 - smoke) * 5)
      puff.place(sx + 0.16 * Math.sin(i * 2.6), sy + age * 0.9, sz + 0.16 * Math.cos(i * 2.6))
      puff.scale(size, size, size)
    })
    // Round her head, wherever that is.
    const [way, lean] = [(pose.turn * Math.PI) / 180, (pose.tilt * Math.PI) / 180]
    const leant = 0.62 * Math.sin(lean)
    const [hx, hy, hz] = [px + leant * Math.sin(way), pose.lift + MIDDLE + 0.62 * Math.cos(lean), pz + leant * Math.cos(way)]
    stars.forEach((star, i) => {
      const angle = (i / stars.length + pose.stars * 5) * 2 * Math.PI
      const size = 0.11 * Math.min(1, pose.stars * 10, (1 - pose.stars) * 10)
      star.place(hx + 0.34 * Math.cos(angle), hy + 0.05 * Math.sin(angle * 2), hz + 0.34 * Math.sin(angle))
      star.scale(size, size, size)
    })
    for (const gate of bars) gate.scale(1, 1 - pose.open * 0.95, 1) // down into the ground
    for (const button of buttons) button.scale(0.52, 0.12 - pose.open * 0.08, 0.52)
    const sea = pose.lift < SEA / 2 // a bigger splash, a long way down
    const [wx, wz] = foe?.kind === 'F' ? [foe.x, foe.z] : [px, pz] // water from the bucket goes on the fire
    const splash = foe?.kind === 'F' ? Math.sin(Math.PI * Math.min(1, Math.max(0, (pose.calm - 0.3) / 0.35))) : pose.splash
    const [foot, height, wide] = sea ? [SEA, 2.6, 0.7] : [0, 0.9, 0.3]
    drops.forEach((drop, i) => {
      const angle = (i / drops.length) * 2 * Math.PI
      const size = splash * (sea ? 0.32 : 0.18)
      const out = 0.25 + splash * wide
      drop.place(wx + Math.sin(angle) * out, foot + splash * height, wz + Math.cos(angle) * out)
      drop.scale(size, size, size)
    })
  }
  show(waiting(level))
  return {
    show,
    spot: (x, y) => {
      const [px, pz] = at(x, y)
      return scene.onPicture(px, 0.1, pz)
    },
  }
}
