// The shop itself: a crooked room with lamps, shelves of things that can all fall off, a counter, a jug, jars and a lever.
// What happens in it is in effects.ts. Metres; x to the right, z towards the back wall, the floor at 0.
import {
  type Block,
  type Board,
  type Loose,
  type ModelBlock,
  openPuffs,
  type Puffs,
  type Room,
  type RoomOptions,
  type View,
} from '../../engine'
import {
  BINDINGS,
  BOOKS,
  BOTTLES,
  COVERS,
  FEATHERS,
  LIQUIDS,
  SHOP,
  VESSELS,
  customerUrl,
  type Book,
  type Bottle,
  type Piece,
  pieceUrl,
} from './assets'
import { LEVELS } from './chapters'
import type { Hint } from './help'
import { type Jug, type Order, type Scale, type Thing, total } from './rules'
import { slices } from './words'

type Place = readonly [x: number, y: number, z: number]
/** A view, how many metres across have to stay in it however narrow the picture is, and the z beyond which it is out of focus. */
type Framed = View & { readonly across: number; readonly sharpAsFarAs?: number }

/** Where things stand. A phone held upright has the jars and the lever on ledges below the jug, so that the jug can be big. */
type Layout = {
  /** Close on the jug, and the shop with whoever is in it. */
  readonly views: { readonly pour: Framed; readonly shop: Framed }
  readonly jars: (n: number, warming: boolean) => Place
  readonly jarSize: number
  readonly lever: Place
  readonly sign: { readonly x: number; readonly y: number; readonly size: number }
  readonly ladle: Place
  readonly stove: Place
  readonly dragon: Place
  readonly penguin: Place
  readonly beastSize: number
  readonly bramble: Place
  /** The question mark to press for her help: beside her, and clear of the jars in front of her. */
  readonly ask: Place
}

const COUNTER = 0.97 // the height of its top
const JUG_AT = [0.72, COUNTER, -0.12] as const

/** Between the counter with Bramble at it, and the shelves. */
const DEEPEST = 1.12

const WIDE: Layout = {
  views: {
    pour: { from: [1.4, 1.4, -5.06], at: [1.4, 1.45, 0], fov: 22, across: 3.45, sharpAsFarAs: DEEPEST },
    shop: { from: [0.35, 1.75, -5.7], at: [0.35, 1.62, 0], fov: 36, across: 4.6 },
  },
  jars: (n, warming) => [1.42 + n * (warming ? 0.4 : 0.5), COUNTER, 0],
  jarSize: 0.86,
  lever: [-0.08, COUNTER, -0.2],
  sign: { x: 2.1, y: 2.13, size: 1 },
  ladle: [1.18, 1.86, -0.2],
  stove: [0.19, COUNTER, -0.12],
  dragon: [2.58, COUNTER, -0.1],
  penguin: [2.94, COUNTER, -0.1],
  beastSize: 0.36,
  bramble: [2.2, 1.02, 0.78],
  ask: [2.86, 1.76, 0.78],
}
const LEDGE = 0.5
const TALL: Layout = {
  views: {
    pour: { from: [0.72, 1.16, -6.56], at: [0.72, 1.16, 0], fov: 22, across: 1.4, sharpAsFarAs: DEEPEST },
    shop: { from: [-0.7, 1.7, -5.9], at: [-0.7, 1.6, 0], fov: 36, across: 2 },
  },
  jars: n => [0.47 + n * 0.26, LEDGE, -0.72],
  jarSize: 0.54,
  lever: [0.22, LEDGE, -0.72],
  sign: { x: 0.72, y: 2.04, size: 0.72 },
  ladle: [0.98, 1.46, -0.2],
  stove: [0.18, COUNTER, -0.12],
  dragon: [0.5, 0.05, -1.05],
  penguin: [0.9, 0.05, -1.05],
  beastSize: 0.3,
  bramble: [1.28, 0.95, 0.78],
  ask: [1.26, 1.22, 0.4],
}

/** A view from far enough back to keep all of it in a picture of this shape. */
export function fitted({ from, at, fov, across, sharpAsFarAs }: Framed, shape: number): View {
  const away = at[2] - from[2]
  const seen = 2 * away * Math.tan((fov * Math.PI) / 360) * shape
  const back = Math.max(1, across / seen)
  const eye = [at[0] + (from[0] - at[0]) * back, at[1] + (from[1] - at[1]) * back, at[2] - away * back] as const
  return { from: eye, at, fov, ...(sharpAsFarAs !== undefined && { sharpTo: sharpAsFarAs - eye[2] }) }
}

export const ROOM: RoomOptions = {
  view: WIDE.views.shop,
  dusk: '#6d6fa8',
  duskStrength: 0.75,
  moon: { from: [-5, 5.2, -3.2], colour: '#7fa4ff', strength: 1.1 },
}

export const THING_COLOURS: Record<Thing, string> = {
  giggles: '#ffc21f',
  moonlight: '#cfe6ff',
  wobble: '#35c46a',
  thunder: '#5a63c9',
  rainbow: '#ff5c7a',
  cloud: '#f4f6fb',
  feathers: '#ffe3c2',
  echo: '#a05be0',
}
/** The pale things in a colour that can be told from an empty slice on the lit sign. */
const PIE_COLOURS: Partial<Record<Thing, string>> = { moonlight: '#2f7fe0', cloud: '#8a93ad', feathers: '#f08a3c' }
export const RAINBOW = ['#e8303a', '#ff8a1f', '#ffd21f', '#35b454', '#2f7fe0', '#7b46d0']

const BACK = 2.35
const CEILING = 3.32
export const CUSTOMER_AT = [-1.15, 0, 0.1] as const
const DEEP = 0.26
// Wide, tall and front to back. The flat one shows hardly any of its top, so the level reads as a line.
const SIZES = { flat: [0.46, 0.84, 0.07], tall: [0.44, 0.84, DEEP], wide: [0.78, 0.66, DEEP], small: [0.46, 0.58, DEEP] } as const
/** How wide the question mark is. */
const ASK = 0.32

type Sounds = (name: 'thud' | 'clink' | 'tap', loud: number) => void

/** A jug with flat glass at the front, so the top of what is in it meets the marks on the glass whoever is looking. */
type JugView = {
  readonly wide: number
  readonly tall: number
  readonly show: (jug: Jug, order: Order, dt: number) => void
  readonly slosh: (by: number) => void
  readonly hint: (hint: Hint) => void
  readonly root: Block
  readonly remove: () => void
}

export type Customer = {
  /** Moves the whole customer from where they stand. */
  readonly place: (x: number, y: number, z: number) => void
  /** Turns them over about their middle: degrees of yaw, forwards and sideways. */
  readonly turn: (yaw: number, tilt?: number, roll?: number) => void
  readonly squash: (tall: number) => void
  /** Paints them, as `ModelBlock.paint`. With nothing said, back as they were. */
  readonly paint: (colours?: readonly string[], glow?: number, parts?: number) => void
  /** Plays a move over and over. */
  readonly act: (clip: Clip, pace?: number) => void
  readonly step: (dt: number) => void
  readonly remove: () => void
  readonly root: Block
  /** What turns when they do. Anything put on this goes over with them. */
  readonly middle: Block
}
export type Clip = 'idle' | 'walk' | 'talk' | 'laugh' | 'startled' | 'pleased' | 'grumpy' | 'shiver' | 'float'
const SECONDS: Record<Clip, number> = { idle: 4, walk: 1, talk: 2.5, laugh: 2, startled: 1.5, pleased: 2, grumpy: 2.5, shiver: 1, float: 3 }

export type Shop = {
  readonly room: Room
  readonly loose: readonly Loose[]
  /** What kind of thing one of the loose ones is. */
  readonly kind: (thing: Loose) => 'bottle' | 'book' | 'cactus'
  readonly puffs: Puffs
  readonly customer: () => Customer
  readonly welcome: (order: Order, jars: readonly Thing[], jug: Jug) => void
  readonly show: (jug: Jug) => void
  /** Looks close at the jug, or at the whole shop. */
  readonly look: (view: 'pour' | 'shop', seconds?: number) => void
  readonly hint: (on: 'jug' | 'stove', hint: Hint) => void
  /** The dragon breathes on the jug, or the penguin fans it. */
  readonly breathe: (who: 'dragon' | 'penguin') => void
  /** The ladle dips into the jug. */
  readonly dip: () => void
  readonly bramble: { readonly talk: (on: boolean) => void }
  /** Tips a jar over the jug, or puts them all back. */
  readonly tip: (thing: Thing | null) => void
  readonly lever: (down: number) => void
  /** Lets the order's sign down, or pulls it up out of the way. */
  readonly sign: (down: boolean) => void
  /** Sets the lanterns swinging, in radians a second. */
  readonly swing: (by: number) => void
  /** How bright the lamps are, 1 for as usual. */
  readonly lamps: (share: number) => void
  readonly step: (dt: number) => void
  /** A second one of the same customer. */
  readonly another: () => Customer
  /** Small copies of the customer that tumble out one by one, move and are mopped up. */
  readonly spill: (n: number) => void
  readonly stepSpilt: (dt: number) => void
  readonly mopUp: () => void
  /** Where each thing that can be pressed is, and how wide and tall it is. */
  readonly spots: () => readonly (readonly [name: string, at: Place, size: readonly [number, number]])[]
  readonly tidy: () => void
}

type Ware = {
  readonly shape: Bottle | Book
  readonly colour: string
  readonly material: string
  readonly at: Place
  /** How much bigger or smaller than it was made, so that no two neighbours match. */
  readonly scale: number
  readonly turn?: number
}

const SCALES = [1, 0.8, 1.15, 0.9]
const SHAPES = { b: Object.keys(BOTTLES) as Bottle[], k: Object.keys(BOOKS) as Book[] }
export const sizeOf = (shape: Bottle | Book) => ({ ...BOTTLES, ...BOOKS })[shape]
/** The tallest and deepest a thing on a shelf can be: more and it starts inside the shelf above, or the wall. */
const ROOM_FOR = { tall: 0.62, deep: 0.34 }

/** Everything loose: the bottles and books, and where each cactus stands. */
export function stock(): { wares: readonly Ware[]; cactuses: readonly Place[] } {
  const wares: Ware[] = []
  const cactuses: Place[] = []
  // Each shelf, left to right: b a bottle, k a book, c a cactus, and a space.
  const rows = ['bb kkkk b c', 'c b kkk bb ', 'bkkkb c b']
  const count = { b: 0, k: 0 }
  rows.forEach((row, shelf) => {
    let x = -0.38
    const y = [1.34, 2.06, 2.78][shelf]!
    for (const what of row) {
      if (what === 'b' || what === 'k') {
        const n = count[what]++
        const shape = SHAPES[what][(n * 2 + shelf) % SHAPES[what].length]!
        const colours = what === 'b' ? LIQUIDS : COVERS
        const colour = colours[(n * 2 + shelf) % colours.length]!
        const [, tall, deep] = sizeOf(shape)
        const scale = Math.min(SCALES[(n + shelf * 2) % SCALES.length]!, ROOM_FOR.tall / tall, ROOM_FOR.deep / deep)
        const material = what === 'b' ? VESSELS[n % VESSELS.length]! : BINDINGS[(n + shelf) % BINDINGS.length]!
        const wide = sizeOf(shape)[0] * scale
        wares.push({ shape, colour, material, scale, at: [x + wide / 2, y, 2.17] })
        x += wide + (what === 'b' ? 0.09 : 0.012)
      } else if (what === 'c') {
        cactuses.push([x + 0.14, y, 2.17])
        x += 0.36
      } else x += 0.16
    }
  })
  // A few things nearer the front, so that there is always something to come down where it can be seen.
  wares.push(
    { shape: 'book-fat', colour: COVERS[1], material: BINDINGS[0], scale: 1.1, at: [2.35, COUNTER, 0.32], turn: 90 },
    { shape: 'bottle-gourd', colour: LIQUIDS[2], material: '', scale: 0.85, at: [0.28, COUNTER, 0.3] },
    { shape: 'bottle-flask', colour: LIQUIDS[0], material: 'porcelain', scale: 1, at: [-2.05, 0, 1.7] },
  )
  cactuses.push([3.2, COUNTER, 0.3], [-2.55, 0, 1.5])
  return { wares, cactuses }
}

/** Who may come in, for the static edition to publish. */
export const CALLERS = [...new Set([...LEVELS.map(level => level.customer), 'toad', 'dragon'] as const)].map(customerUrl)

/** What has to be there before the door opens. The goat is for its bones: see `RoomStage`'s `first`. */
export const FIRST = [
  customerUrl('goat'),
  customerUrl('toad'),
  ...SHOP.map(shape => pieceUrl(shape)),
  ...FEATHERS.map(colour => pieceUrl('feather', colour)),
  ...new Set(stock().wares.map(({ shape, colour, material }) => pieceUrl(shape, colour, material))),
]

/** A feather half a metre long, its quill at the bottom. */
export function feather(room: Room, on: Block | undefined, n: number, scale = 1): Block {
  const block = room.group(on)
  const colour = FEATHERS[n % FEATHERS.length]!
  room.model(pieceUrl('feather', colour), {
    on: block,
    scale,
    turn: 180,
    instead: plain => room.add('ball', { on: plain, colour, at: [0, 0.27, 0], size: [0.17, 0.5, 0.02] }),
  })
  return block
}

export function openShop(room: Room, sound: Sounds): Shop {
  const puffs = openPuffs(room)
  const piece = (
    name: Piece,
    on: Block,
    instead: (on: Block) => void,
    at: readonly [number, number, number] = [0, 0, 0],
    scale = 1,
    colour = '',
    material = '',
  ) =>
    room.model(pieceUrl(name, colour, material), {
      on,
      at,
      scale,
      turn: 180, // a model faces away, as everything with a turn of 0
      // What stands in for it is given as it is to be seen, so it is turned back. Otherwise the wall is in front of the viewer.
      instead: turned => {
        const back = room.group(turned)
        back.turn(180)
        instead(back)
      },
    })

  const fixed = room.group()
  room.model(customerUrl('goat'), { at: [0, -9, 0], instead: () => undefined }) // under the floor, for its bones
  piece('room', fixed, on => {
    room.add('box', { on, colour: '#3d2415', at: [0, 1.7, BACK + 0.1], size: [7.4, 3.6, 0.1] })
    room.add('box', { on, colour: '#4a2d19', at: [0, -0.05, 0.4], size: [7.4, 0.1, 6] })
    for (const y of [1.3, 2.02, 2.74]) room.add('box', { on, colour: '#24120a', at: [1.35, y, 2.2], size: [3.9, 0.07, 0.42] })
  })
  piece('counter', fixed, on => room.add('box', { on, colour: '#4d2a14', at: [0, 0.48, 0], size: [3.6, 0.96, 0.9] }), [1.55, 0, 0])

  room.solid([0, -0.1, 0.4], [9, 0.2, 8])
  room.solid([0, CEILING + 0.1, 0.4], [9, 0.2, 8])
  room.solid([0, 1.7, BACK + 0.1], [9, 4, 0.2])
  room.solid([0, 1.7, -1.1], [9, 4, 0.2], true) // glass between the shop and the viewer
  for (const x of [-3.65, 3.65]) room.solid([x, 1.7, 0.4], [0.2, 4, 8])
  room.solid([0.72, 2.15, -0.68], [0.9, 2.36, 0.84], true) // nothing comes to rest in front of the jug
  room.solid([1.55, 0.48, 0], [3.6, 0.97, 0.95])
  for (const y of [1.3, 2.02, 2.74]) room.solid([1.35, y, 2.2], [3.9, 0.07, 0.42])

  const lamps = [
    { x: -0.5, z: 0.1 },
    { x: 3.1, z: 0.9 },
  ].map(({ x, z }) => {
    const hang = room.group()
    hang.place(x, CEILING + 0.05, z)
    const body = room.model(pieceUrl('lantern'), {
      on: hang,
      unique: true,
      instead: on => room.add('ball', { on, colour: '#ffb052', glow: 2, at: [0, -0.95, 0], size: [0.22, 0.26, 0.22] }),
    })
    return { x, hang, body, light: room.lamp({ at: [x, 2.3, z - 0.25], colour: '#ffb066', strength: 0, reach: 9 }), swing: 0.02, speed: 0 }
  })
  // One lamp in front, up and to the left, gives the shadows; the lanterns only glow.
  const key = room.lamp({
    at: [-2.6, 3.2, -3.4],
    colour: '#ffc48a',
    strength: 95,
    reach: 14,
    cone: { degrees: 88, towards: [0.6, 1.1, 0.6] },
  })
  let bright = 1

  const loose: Loose[] = []
  const kinds = new Map<Loose, 'bottle' | 'book' | 'cactus'>()
  const stand = (
    name: Piece,
    [x, y, z]: Place,
    box: readonly [number, number, number],
    mass: number,
    { colour = '', material = '', scale = 1, turn = 0 } = {},
  ) => {
    const kind = name.startsWith('bottle') ? 'clink' : 'thud'
    const size = [box[0] * scale, box[1] * scale, box[2] * scale] as const
    const thing = room.loose({
      at: [x, y, z],
      turn,
      shape: name.startsWith('book') ? 'box' : 'post',
      size,
      mass: mass * scale,
      bounce: kind === 'clink' ? 0.25 : 0.1,
      onLand: speed => speed > 0.7 && sound(kind, Math.min(1, speed / 5)),
    })
    const plain = (on: Block) => room.add('box', { on, colour: colour || '#7a4c9c', at: [0, size[1] / 2, 0], size })
    piece(name, thing.block, plain, [0, 0, 0], scale, colour, material)
    loose.push(thing)
    kinds.set(thing, name.split('-')[0] as 'bottle' | 'book' | 'cactus')
  }
  const { wares, cactuses } = stock()
  for (const { shape, colour, material, at, scale, turn } of wares) {
    stand(shape, at, sizeOf(shape), shape.startsWith('bottle') ? 0.6 : 0.5, { colour, material, scale, turn })
  }
  for (const at of cactuses) stand('cactus', at, [0.27, 0.5, 0.27], 0.9)

  let jugView: JugView | null = null
  let shown: { order: Order; jug: Jug } | null = null
  let jars: { thing: Thing; root: Block; jar: Block; inside: Block; lifted: number }[] = []
  let tipped: Thing | null = null
  let customer: Customer | null = null
  let clock = 0
  let spilt: { small: Loose; body: ModelBlock; at: number }[] = []
  const stream = room.group()
  let streamOf: Block | null = null

  const leverRoot = room.group()
  room.add('box', { on: leverRoot, colour: '#2a1710', at: [0, 0.03, 0], size: [0.2, 0.06, 0.3] })
  const arm = room.group(leverRoot)
  arm.place(0, 0.08, 0)
  piece('lever', arm, on => {
    room.add('post', { on, colour: '#c98b2e', at: [0, 0.24, 0], size: [0.05, 0.48, 0.05] })
    room.add('ball', { on, colour: '#b3180f', at: [0, 0.52, 0], size: [0.13, 0.13, 0.13] })
  })
  const pull = (down: number) => arm.turn(0, 28 - 75 * down) // it stands away from the player, and comes towards them
  pull(0)

  // What was asked for hangs over the counter for as long as it is being poured.
  const sign = room.group()
  room.add('box', { on: sign, colour: '#4a2814', size: [1.72, 0.5, 0.05] })
  for (const x of [-0.7, 0.7]) room.add('post', { on: sign, colour: '#1d120c', at: [x, 0.75, 0], size: [0.018, 1.1, 0.018] })
  let ask: Order | null = null

  const ladle = room.group()
  piece('ladle', ladle, on => {
    room.add('post', { on, colour: '#c98b2e', at: [0.11, 0.25, 0], size: [0.025, 0.5, 0.025] })
    room.add('ball', { on, colour: '#c98b2e', size: [0.21, 0.12, 0.21] })
  })
  let dipping = 1 // how far through a dip, 1 for done

  // Upright phones only: something for the jars to stand on, under the jug.
  const ledge = room.group()
  room.add('box', { on: ledge, colour: '#4d2a14', at: [0.72, LEDGE - 0.03, -0.72], size: [1.5, 0.06, 0.4] })
  room.add('box', { on: ledge, colour: '#2b170c', at: [0.72, LEDGE / 2 - 0.03, -0.56], size: [1.4, LEDGE - 0.06, 0.05] })

  // Bramble the toad keeps the shop, and helps. She is short, so she stands on a barrel behind the counter.
  const bramble = room.group()
  room.add('post', { on: bramble, colour: '#5a3018', at: [0, -0.14, 0], size: [0.8, 0.28, 0.5] })
  const toad = room.model(customerUrl('toad'), {
    on: bramble,
    turn: 180,
    unique: true,
    instead: on => {
      room.add('ball', { on, colour: '#8a6a3c', at: [0, 0.6, 0], size: [0.7, 0.8, 0.6] })
      room.add('ball', { on, colour: '#8a6a3c', at: [0, 1.1, 0], size: [0.55, 0.4, 0.45] })
      for (const x of [-0.14, 0.14]) room.add('ball', { on, colour: '#ffe9a8', at: [x, 1.28, 0.2], size: [0.14, 0.14, 0.14] })
    },
  })
  let talking = false
  let toadAt = 0

  let stove: StoveView | null = null
  let layout = WIDE
  let shape = 0
  let looking: 'pour' | 'shop' = 'shop'
  /** Puts everything where it goes in a picture of this shape. */
  const arrange = () => {
    layout = room.shape() < 1.1 ? TALL : WIDE
    shape = room.shape()
    leverRoot.place(...layout.lever)
    leverRoot.scale(layout.jarSize / 0.86, layout.jarSize / 0.86, layout.jarSize / 0.86)
    bramble.place(...layout.bramble)
    sign.scale(layout.sign.size, layout.sign.size, layout.sign.size)
    ledge.visible(layout === TALL)
    stove?.arrange(layout)
    room.look(fitted(layout.views[looking], shape))
  }
  const paper = room.board([1.64, 0.42], [984, 252], pen => ask && drawAsk(pen, ask), sign)
  paper.block.place(0, 0, -0.04)
  let signY = 3.6
  const mark = room.board([ASK, ASK], [160, 160], drawMark)
  let signDown = false

  arrange()

  return {
    room,
    loose,
    kind: thing => kinds.get(thing)!,
    puffs,
    customer: () => customer!,
    welcome: (order, things, jug) => {
      jugView?.remove()
      jugView = buildJug(room, order)
      stove?.remove()
      stove = order.stove ? buildStove(room, order.stove) : null
      stove?.arrange(layout)
      shown = { order, jug }
      ask = order
      paper.redraw()
      for (const { root } of jars) root.entity.destroy()
      jars = things.map((thing, n) => {
        const root = room.group()
        root.place(...layout.jars(n, order.stove !== null))
        const jar = room.group(root)
        room.add('post', { on: jar, colour: THING_COLOURS[thing], glow: 0.35, solid: 0.85, at: [0, 0.075, 0], size: [0.33, 0.1, 0.33] })
        const inside = room.group(jar)
        inside.place(0, 0.06, 0)
        fill(room, thing, inside)
        piece('jar', jar, on => room.add('ball', { on, colour: '#bfe0e6', solid: 0.25, at: [0, 0.23, 0], size: [0.48, 0.46, 0.48] }))
        return { thing, root, jar, inside, lifted: 0 }
      })
      customer?.remove()
      customer = buildCustomer(room, order.customer)
    },
    look: (view, seconds = 0) => {
      looking = view
      room.look(fitted(layout.views[view], shape), seconds)
    },
    hint: (on, hint) => {
      jugView?.hint(on === 'jug' ? hint : {})
      stove?.hint(on === 'stove' ? hint : {})
    },
    breathe: who => stove?.breathe(who, puffs, layout[who]),
    dip: () => {
      dipping = 0
    },
    bramble: {
      talk: on => {
        talking = on
      },
    },
    show: jug => {
      if (total(jug) !== total(shown!.jug)) jugView!.slosh(0.35)
      shown = { ...shown!, jug }
    },
    tip: thing => {
      tipped = thing
    },
    lever: pull,
    sign: down => {
      signDown = down
    },
    swing: by => {
      for (const lamp of lamps) lamp.speed += by
    },
    lamps: share => {
      bright = share
    },
    step: dt => {
      clock += dt
      if (room.shape() !== shape) arrange()
      puffs.step(dt)
      toadAt = (toadAt + dt / SECONDS[talking ? 'talk' : 'idle']) % 1
      toad.pose(talking ? 'talk' : 'idle', toadAt)
      dipping = Math.min(1, dipping + dt * 2.6)
      const dip = Math.sin(dipping * Math.PI)
      ladle.place(layout.ladle[0] + (JUG_AT[0] + 0.12 - layout.ladle[0]) * dip, layout.ladle[1] - 0.45 * dip, layout.ladle[2] + 0.08 * dip)
      ladle.turn(0, 0, 25 * dip + Math.sin(clock * 1.3) * 2 * (1 - dip))
      if (shown && stove) {
        stove.step(shown.jug.warmth, dt)
        if (shown.jug.warmth > 45 && total(shown.jug) > 0 && Math.sin(clock * 9) > 1 - dt * 6)
          puffs.burst({
            at: [JUG_AT[0], COUNTER + jugView!.tall, -0.1],
            colour: '#ffffff',
            count: 1,
            speed: 0.1,
            size: 0.12,
            weight: -0.7,
            seconds: 1.1,
            glow: 0.25,
          })
      }
      signY += ((signDown ? layout.sign.y : 3.9) - signY) * Math.min(1, dt * 6)
      sign.place(layout.sign.x, signY, 0)
      mark.block.visible(signDown && ask!.parts.length > 0) // there is nothing to be stuck on in a shop that is shut
      const [mx, my, mz] = layout.ask
      mark.block.place(mx, my + Math.sin(clock * 2) * 0.012, mz)
      customer?.step(dt)
      key.shine(95 * bright)
      for (const lamp of lamps) {
        lamp.speed += (-9 * lamp.swing - 0.25 * lamp.speed) * dt
        lamp.swing += lamp.speed * dt
        lamp.hang.turn(0, 0, (lamp.swing * 180) / Math.PI + Math.sin(clock * 0.9 + lamp.x) * 1.2)
        lamp.body.dim(bright)
        lamp.light.shine(12 * bright * (1 + 0.03 * Math.sin(clock * 9 + lamp.x * 5)))
      }
      if (shown) jugView?.show(shown.jug, shown.order, dt)
      let pouring: (typeof jars)[number] | null = null
      for (const [n, one] of jars.entries()) {
        const [x, y, z] = layout.jars(n, stove !== null)
        one.lifted += ((one.thing === tipped ? 1 : 0) - one.lifted) * Math.min(1, dt * 14)
        const t = one.lifted
        const hop = one.thing === tipped ? 0 : Math.max(0, Math.sin(clock * 2 + n * 1.5)) * 0.012
        const [jx, jy] = [JUG_AT[0] + 0.3, COUNTER + jugView!.tall + 0.16]
        one.root.place(x + (jx - x) * t, y + hop + (jy - y) * t, z + (JUG_AT[2] - z) * t)
        one.root.scale(layout.jarSize, layout.jarSize, layout.jarSize)
        one.jar.turn(0, 0, 105 * t)
        one.inside.turn(clock * 40, 0, Math.sin(clock * 3 + n) * 6)
        if (t > 0.85) pouring = one
      }
      if (pouring && shown && jugView) {
        streamOf ??= room.add('post', { on: stream, colour: THING_COLOURS[pouring.thing], glow: 0.7 })
        const top = COUNTER + jugView.tall + 0.24
        const low = COUNTER + 0.03 + (total(shown.jug) / shown.order.jug.top) * (jugView.tall - 0.05)
        stream.place(JUG_AT[0] - 0.02, (top + low) / 2, JUG_AT[2])
        const thick = 0.05 + 0.012 * Math.sin(clock * 40)
        stream.scale(thick, top - low, thick)
      } else if (streamOf) {
        streamOf.entity.destroy()
        streamOf = null
      }
    },
    spots: () => {
      const jar = layout.jarSize * 0.55
      const beast = layout.beastSize
      const [lx, ly, lz] = layout.lever
      const [bx] = layout.bramble
      return [
        ...jars.map(({ thing }, n) => {
          const [x, y, z] = layout.jars(n, stove !== null)
          return [thing, [x, y + jar / 2, z], [jar, jar]] as const
        }),
        ['lever', [lx, ly + 0.3 * (layout.jarSize / 0.86), lz], [0.32 * (layout.jarSize / 0.86), 0.62 * (layout.jarSize / 0.86)]],
        ['ladle', [layout.ladle[0], layout.ladle[1] + 0.18, layout.ladle[2]], [0.2, 0.5]],
        ['dragon', [layout.dragon[0], layout.dragon[1] + beast * 0.8, layout.dragon[2]], [beast, beast * 1.6]],
        ['penguin', [layout.penguin[0], layout.penguin[1] + beast * 0.7, layout.penguin[2]], [beast, beast * 1.4]],
        ['help', layout.ask, [ASK + 0.08, ASK + 0.08]],
        ['bramble', [bx, layout === TALL ? 0.4 : 0.84, 0], [0.7, 0.5]], // what she says is under her, so that it hides nothing
        ['sign', [layout.sign.x, layout.sign.y, 0], [1, 0.4]],
        ['face', [CUSTOMER_AT[0], 1.75, CUSTOMER_AT[2]], [0.8, 0.6]],
      ]
    },
    another: () => buildCustomer(room, shown!.order.customer),
    spill: n => {
      const small = room.loose({
        at: [CUSTOMER_AT[0], 1.1, -0.3],
        turn: n * 70,
        shape: 'post',
        size: [0.3, 0.72, 0.3],
        mass: 1,
        bounce: 0.45,
        onLand: speed => speed > 1 && sound('thud', Math.min(1, speed / 6)),
      })
      const body = room.model(customerUrl(shown!.order.customer), {
        on: small.block,
        scale: 0.44,
        turn: 180,
        instead: on => room.add('ball', { on, colour: '#c79bff', at: [0, 0.36, 0], size: [0.3, 0.7, 0.3] }),
      })
      small.push(
        [(n % 4 === 3 ? -2 : 2.2 + 1.1 * (n % 4)) + Math.sin(n), 4.2 + Math.sin(n * 2) * 0.8, 0.5 * Math.sin(n * 1.7)],
        [Math.sin(n) * 5, 2, Math.sin(n * 3) * 6],
      )
      spilt.push({ small, body, at: n * 0.17 })
    },
    stepSpilt: dt => {
      const [one] = spilt // they share one set of bones, so moving the first moves them all
      if (!one) return
      one.at = (one.at + dt / SECONDS.talk) % 1
      one.body.pose('talk', one.at)
    },
    mopUp: () => {
      for (const { small } of spilt) {
        puffs.burst({ at: small.where(), colour: THING_COLOURS.echo, count: 5, speed: 1, size: 0.16, seconds: 0.5 })
        small.block.entity.destroy()
      }
      spilt = []
    },
    tidy: () => {
      for (const one of loose) one.tidy()
    },
  }
}

function buildCustomer(room: Room, who: Order['customer']): Customer {
  const root = room.group()
  const middle = room.group(root)
  const body = room.model(customerUrl(who), {
    on: middle,
    at: [0, -0.8, 0],
    turn: 180,
    unique: true,
    instead: on => {
      room.add('ball', { on, colour: '#d9c4a0', at: [0, 0.7, 0], size: [0.6, 0.9, 0.5] })
      room.add('ball', { on, colour: '#d9c4a0', at: [0, 1.35, 0], size: [0.42, 0.42, 0.42] })
      for (const x of [-0.08, 0.08]) room.add('ball', { on, colour: '#1c1410', at: [x, 1.4, 0.19], size: [0.06, 0.08, 0.04] })
    },
  })
  middle.place(0, 0.8, 0)
  root.place(...CUSTOMER_AT)
  let [clip, pace, at]: [Clip, number, number] = ['idle', 1, 0]
  return {
    root,
    middle,
    place: (x, y, z) => root.place(CUSTOMER_AT[0] + x, CUSTOMER_AT[1] + y, CUSTOMER_AT[2] + z),
    turn: (yaw, tilt = 0, roll = 0) => middle.turn(yaw, tilt, roll),
    squash: tall => root.scale(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall)),
    paint: (colours = [], glow = 0, parts) => body.paint(colours, glow, parts),
    act: (next, speed = 1) => {
      if (next !== clip) at = 0
      clip = next
      pace = speed
    },
    step: dt => {
      at = (at + (dt * pace) / SECONDS[clip]) % 1
      body.pose(clip, at)
    },
    remove: () => root.entity.destroy(),
  }
}

/** What lives in each jar: a small moving thing that nobody could take for something from a cupboard. */
function fill(room: Room, thing: Thing, on: Block) {
  const colour = THING_COLOURS[thing]
  const ball = (x: number, y: number, z: number, size: number, tint = colour, glow = 0.45) =>
    room.add('ball', { on, colour: tint, glow, at: [x, y, z], size: [size, size, size] })
  const centre = 0.2
  if (thing === 'cloud')
    for (const [x, y, s] of [
      [0, 0, 0.2],
      [0.09, -0.02, 0.14],
      [-0.09, -0.02, 0.15],
      [0.03, 0.06, 0.14],
    ] as const)
      ball(x, centre + y, 0, s)
  if (thing === 'giggles') {
    ball(0, centre, 0, 0.24)
    for (const x of [-0.05, 0.05]) for (const z of [-1, 1]) ball(x, centre + 0.03, z * 0.105, 0.035, '#2a1a08', 0)
    for (const z of [-1, 1]) room.add('box', { on, colour: '#2a1a08', at: [0, centre - 0.045, z * 0.107], size: [0.1, 0.03, 0.02] })
  }
  if (thing === 'moonlight') ball(0, centre, 0, 0.2, colour, 1.6)
  if (thing === 'wobble') room.add('box', { on, colour, glow: 0.4, solid: 0.8, at: [0, centre, 0], size: [0.18, 0.18, 0.18] })
  if (thing === 'thunder') {
    for (const [x, y, s] of [
      [0, 0.05, 0.17],
      [0.09, 0.03, 0.13],
      [-0.09, 0.03, 0.13],
    ] as const)
      ball(x, centre + y, 0, s, '#3b417e', 0.2)
    room.add('cone', { on, colour: '#ffe04a', glow: 1.8, at: [0, centre - 0.08, 0], size: [0.07, -0.16, 0.04] })
  }
  if (thing === 'rainbow')
    RAINBOW.forEach((tint, n) =>
      room.add('post', {
        on,
        colour: tint,
        glow: 0.5,
        at: [0, centre + 0.09 - n * 0.036, 0],
        size: [0.24 - Math.abs(n - 2.5) * 0.02, 0.036, 0.24 - Math.abs(n - 2.5) * 0.02],
      }),
    )
  if (thing === 'feathers')
    for (const n of [0, 1, 2]) {
      const one = feather(room, on, n, 0.52)
      one.place((n - 1) * 0.035, 0.06, (n - 1) * 0.03)
      one.turn(0, 0, (1 - n) * 24) // a bunch, held at the quills
    }
  if (thing === 'echo') for (let n = 0; n < 4; n += 1) ball((n - 1.2) * 0.085, centre, 0, 0.15 - n * 0.03, colour, 0.8 - n * 0.15)
}

function buildJug(room: Room, order: Order): JugView {
  const [wide, tall, deep] = SIZES[order.shape]
  const { top, mark, number, unit } = order.jug
  const root = room.group()
  root.place(...JUG_AT)
  const inner = tall - 0.05
  const glass = { on: root, colour: '#cfe8ee', solid: 0.22 }
  room.add('box', { ...glass, at: [0, tall / 2, deep / 2], size: [wide, tall, 0.02] })
  for (const x of [-1, 1]) room.add('box', { ...glass, solid: 0.35, at: [(x * wide) / 2, tall / 2, 0], size: [0.022, tall, deep] })
  room.add('box', { on: root, colour: '#b9862f', at: [0, 0.012, 0], size: [wide + 0.05, 0.025, deep + 0.05] })
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      room.add('box', { on: root, colour: '#b9862f', at: [(x * wide) / 2, tall / 2, (z * deep) / 2], size: [0.026, tall, 0.026] })

  // The marks, on the front glass. Each is drawn at its own height, and so is the liquid.
  const [w, h] = [Math.round(wide * 900), Math.round(tall * 900)]
  const at = (value: number) => h - ((0.03 + (value / top) * inner) / tall) * h
  let hinted: Hint = {}
  const board: Board = room.board(
    [wide, tall],
    [w, h],
    pen => {
      pen.lineCap = 'round'
      if (number) {
        for (let value = mark; value <= top; value += mark) {
          const big = value % number === 0
          const y = at(value)
          for (const [style, thick] of [
            ['#2a140a', 13],
            ['#fff3d6', 7],
          ] as const) {
            const lit = hinted.glow?.includes(value) || (hinted.spaces && value > hinted.spaces[0] && value <= hinted.spaces[1])
            pen.strokeStyle = lit && thick === 7 ? '#ffb01f' : style
            pen.lineWidth = big ? thick : thick * 0.8
            pen.beginPath()
            pen.moveTo(w - (big ? 120 : 72), y)
            pen.lineTo(w - 18, y)
            pen.stroke()
          }
          if (!big) continue
          const size = Math.min(76, (inner / tall) * h * (number / top) * 0.86)
          pen.font = `800 ${size}px "Instrument Sans Variable", sans-serif`
          pen.textAlign = 'right'
          pen.textBaseline = 'middle'
          pen.lineWidth = size * 0.2
          pen.lineJoin = 'round'
          pen.strokeStyle = '#2a140a'
          pen.strokeText(String(value), w - 138, y)
          pen.fillStyle = hinted.glow?.includes(value) ? '#ffb01f' : '#fff3d6'
          pen.fillText(String(value), w - 138, y)
        }
        if (unit === 'ml') {
          pen.font = '800 44px "Instrument Sans Variable", sans-serif'
          pen.textAlign = 'left'
          pen.fillStyle = '#fff3d6'
          pen.fillText('ml', 24, 60)
        }
      } else if (mark < top) {
        // Lines with no numbers: the half way one reaches right across, so that it can be told from the quarters.
        for (let value = mark; value <= top; value += mark) {
          const half = value * 2 === top || value === top
          for (const [style, thick] of [
            ['#2a140a', 30],
            [hinted.glow?.includes(value) ? '#ffb01f' : '#fff3d6', 18],
          ] as const) {
            pen.strokeStyle = style
            pen.lineWidth = half ? thick : thick * 0.85
            pen.beginPath()
            pen.moveTo(half ? w * 0.2 : w * 0.45, at(value))
            pen.lineTo(w - 18, at(value))
            pen.stroke()
          }
        }
      }
      if (hinted.line !== undefined) {
        const y = at(hinted.line)
        pen.strokeStyle = '#ff5436'
        pen.lineWidth = 16
        pen.setLineDash([42, 30])
        pen.beginPath()
        pen.moveTo(16, y)
        pen.lineTo(w - 16, y)
        pen.stroke()
        pen.setLineDash([])
      }
    },
    root,
  )
  board.block.place(0, tall / 2, -deep / 2 - 0.012)

  // The helper line: on the front glass at the top of the potion, and reaching past it to the marks.
  const helper = order.guide ? room.add('box', { on: root, colour: '#ff5436', glow: 1.2, size: [wide + 0.07, 0.01, 0.006] }) : null
  helper?.visible(false)

  const layers: { block: Block; thing: Thing; height: number }[] = []
  let wave = 0
  let pace = 0
  const lid = room.group(root)
  let lidOf: { block: Block; thing: Thing } | null = null
  return {
    root,
    wide,
    tall,
    hint: hint => {
      hinted = hint
      board.redraw()
    },
    slosh: by => {
      pace += by
    },
    show: (jug, _order, dt) => {
      pace += (-160 * wave - 7 * pace) * dt
      wave += pace * dt
      let from = 0.03
      jug.layers.forEach(({ thing, amount }, n) => {
        let layer = layers[n]
        if (!layer || layer.thing !== thing) {
          layer?.block.entity.destroy()
          layer = { thing, height: 0, block: room.add('box', { on: root, colour: THING_COLOURS[thing], glow: 0.35 }) }
          layers[n] = layer
        }
        layer.height += ((amount / top) * inner - layer.height) * Math.min(1, dt * 16)
        layer.block.place(0, from + layer.height / 2, 0)
        layer.block.scale(wide - 0.024, Math.max(0.001, layer.height), deep - 0.02)
        from += layer.height
      })
      while (layers.length > jug.layers.length) layers.pop()!.block.entity.destroy()
      // The top tips with the wave. It lies flat again within half a second, so the mark can be read.
      const last = jug.layers.at(-1)
      if (lidOf && lidOf.thing !== last?.thing) {
        lidOf.block.entity.destroy()
        lidOf = null
      }
      if (last) {
        lidOf ??= {
          thing: last.thing,
          block: room.add('box', { on: lid, colour: THING_COLOURS[last.thing], glow: 0.7, size: [wide - 0.03, 0.012, deep - 0.022] }),
        }
        lid.place(0, from - 0.006, 0)
        lid.turn(0, 0, wave * 60)
      }
      helper?.visible(!!last)
      helper?.place(0, from, -deep / 2 - 0.02)
    },
    remove: () => root.entity.destroy(),
  }
}

type StoveView = {
  readonly arrange: (layout: Layout) => void
  readonly step: (warmth: number, dt: number) => void
  readonly hint: (hint: Hint) => void
  readonly breathe: (who: 'dragon' | 'penguin', puffs: Puffs, from: Place) => void
  readonly remove: () => void
}

/** A thermometer beside the jug, with a small dragon to make it warmer and a penguin to cool it. */
function buildStove(room: Room, scale: Scale): StoveView {
  const root = room.group()
  const [wide, tall] = [0.24, 0.84]
  const [low, run] = [0.12, tall - 0.18]
  room.add('box', { on: root, colour: '#5a3219', at: [0, tall / 2, 0.02], size: [wide, tall, 0.03] })
  room.add('ball', { on: root, colour: '#e23420', glow: 0.6, at: [-0.07, 0.07, -0.02], size: [0.085, 0.085, 0.05] })
  const red = room.add('box', { on: root, colour: '#e23420', glow: 0.6 })
  const [w, h] = [Math.round(wide * 900), Math.round(tall * 900)]
  const at = (value: number) => h - ((low + (value / scale.top) * run) / tall) * h
  let hinted: Hint = {}
  const board = room.board(
    [wide, tall],
    [w, h],
    pen => {
      pen.textAlign = 'right'
      pen.textBaseline = 'middle'
      for (let value = 0; value <= scale.top; value += scale.mark) {
        const big = value % scale.number === 0
        pen.strokeStyle = hinted.glow?.includes(value) ? '#ffb01f' : '#fff3d6'
        pen.lineWidth = big ? 6 : 3.5
        pen.beginPath()
        pen.moveTo(74, at(value))
        pen.lineTo(big ? 104 : 92, at(value))
        pen.stroke()
        if (!big) continue
        const size = Math.min(48, (run / tall) * h * (scale.number / scale.top) * 0.84)
        pen.font = `800 ${size}px "Instrument Sans Variable", sans-serif`
        pen.fillStyle = hinted.glow?.includes(value) ? '#ffb01f' : '#fff3d6'
        pen.fillText(String(value), w - 14, at(value))
      }
      if (hinted.line === undefined) return
      pen.strokeStyle = '#ff5436'
      pen.lineWidth = 12
      pen.setLineDash([24, 14])
      pen.beginPath()
      pen.moveTo(8, at(hinted.line))
      pen.lineTo(w - 8, at(hinted.line))
      pen.stroke()
      pen.setLineDash([])
    },
    root,
  )
  board.block.place(0, tall / 2, -0.045)
  const beasts = (['dragon', 'penguin'] as const).map(who => {
    const stand = room.group()
    const body = room.model(customerUrl(who), {
      on: stand,
      turn: 180,
      unique: true,
      instead: on => room.add('ball', { on, colour: who === 'dragon' ? '#3f7f56' : '#25303f', at: [0, 0.75, 0], size: [0.8, 1.5, 0.7] }),
    })
    return { who, stand, body, at: 0, busy: 0 }
  })
  let shows = 0
  return {
    arrange: layout => {
      root.place(...layout.stove)
      for (const { who, stand } of beasts) {
        stand.place(...layout[who])
        stand.turn(who === 'dragon' ? 50 : 35)
        stand.scale(layout.beastSize, layout.beastSize, layout.beastSize)
      }
    },
    step: (warmth, dt) => {
      shows += (warmth - shows) * Math.min(1, dt * 10)
      const height = low - 0.07 + (shows / scale.top) * run
      red.place(-0.07, 0.07 + height / 2, -0.02)
      red.scale(0.034, height, 0.03)
      for (const one of beasts) {
        one.busy = Math.max(0, one.busy - dt)
        const clip = one.busy > 0 ? 'talk' : 'idle'
        one.at = (one.at + dt / SECONDS[clip]) % 1
        one.body.pose(clip, one.at)
      }
    },
    hint: hint => {
      hinted = hint
      board.redraw()
    },
    breathe: (who, puffs, [x, y, z]) => {
      beasts.find(one => one.who === who)!.busy = 0.6
      const [dx, dy] = [JUG_AT[0] - x, COUNTER + 0.35 - (y + 0.45)]
      puffs.burst({
        at: [x - 0.1, y + 0.45, z - 0.1],
        colour: who === 'dragon' ? '#ff8a2a' : '#bfe6ff',
        count: 7,
        speed: 0.35,
        size: 0.13,
        way: [dx * 2.1, dy * 2.1 + 0.6, 0],
        weight: 1.2,
        seconds: 0.5,
        glow: who === 'dragon' ? 1.4 : 0.5,
      })
    },
    remove: () => {
      root.entity.destroy()
      for (const { stand } of beasts) stand.entity.destroy()
    },
  }
}

function drawMark(pen: CanvasRenderingContext2D) {
  pen.fillStyle = '#ffc21f'
  pen.strokeStyle = '#3a2012'
  pen.lineWidth = 9
  pen.beginPath()
  pen.arc(80, 80, 72, 0, Math.PI * 2)
  pen.fill()
  pen.stroke()
  pen.fillStyle = '#3a2012'
  pen.font = '700 116px "Instrument Sans Variable", sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText('?', 80, 88)
}

/** A thing's colour as a round: whole, or a pie cut in equal slices with as many coloured as are asked for. */
function drawRound(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  colour: string,
  pie: ReturnType<typeof slices> | undefined,
) {
  const [count, of] = pie ?? [1, 1]
  const at = (n: number) => -Math.PI / 2 + (n / of) * Math.PI * 2 // from twelve o'clock, as a clock goes
  for (let n = 0; n < of; n++) {
    pen.fillStyle = n < count ? colour : '#fffaf0'
    pen.beginPath()
    if (of > 1) pen.moveTo(x, y)
    pen.arc(x, y, r, at(n), at(n + 1))
    pen.closePath()
    pen.fill()
    pen.stroke()
  }
}

function drawAsk(pen: CanvasRenderingContext2D, order: Order) {
  pen.fillStyle = '#f3e2bd'
  pen.beginPath()
  pen.roundRect(4, 4, 976, 244, 26)
  pen.fill()
  pen.textAlign = 'left'
  pen.textBaseline = 'middle'
  const lines: { colour: string; text: string; pie?: ReturnType<typeof slices> }[] = order.parts.map(({ thing, asked }) => ({
    colour: (slices(asked) && PIE_COLOURS[thing]) || THING_COLOURS[thing],
    text: `${asked}, ${thing}`,
    pie: slices(asked),
  }))
  if (order.warmth !== null) lines.push({ colour: '#e23420', text: `${order.warmth} °C` })
  if (lines.length === 0) lines.push({ colour: '#ffc21f', text: 'Anything you like!' })
  const pitch = 232 / lines.length
  const dot = Math.min(72, pitch * 0.36)
  const biggest = Math.min(104, pitch * 0.72)
  lines.forEach(({ colour, text, pie }, n) => {
    const y = 10 + pitch * (n + 0.5)
    // A fraction gets a bigger round, since its slices are to be counted.
    const round = pie ? Math.min(100, pitch * 0.44) : dot
    pen.strokeStyle = '#3a2012'
    pen.lineWidth = 7
    drawRound(pen, 40 + dot, y, round, colour, pie)
    const font = (size: number) => {
      pen.font = `800 ${size}px "Instrument Sans Variable", sans-serif`
    }
    font(biggest)
    const wide = pen.measureText(text).width
    const from = 70 + dot + round
    font(Math.min(biggest, (biggest * (954 - from)) / wide))
    pen.fillStyle = '#3a2012'
    pen.fillText(text, from, y)
  })
}
