// The Corner Bakery as this game sees it: the tin with its levers on the counter, the cake that comes out of it, and the mice.
// The room itself is the shared one (../../bakery). Metres; x to the right, z towards the back wall, the floor at 0.
import { batch, furnish, type Placing, shell } from '../../bakery'
import { type Block, type Board, fitted, type Framed, openPuffs, type Room, type RoomOptions, type Spot } from '../../engine'
import { etchModelUrl } from '../../api'
import { cakePiece, GOAT, HEDGEHOG, PENGUIN, piece } from './assets'
import { depths, type Order, rows, type Tin, widths } from './rules'

type Place = readonly [x: number, y: number, z: number]

/** One cube of cake, each way. */
const CUBE = 0.15
/** The bakery's counter stands this much lower here than in the plan, so that the tin and Batch can be seen over it. */
const SUNK = 0.24
const COUNTER = 0.96 - SUNK
/** A family is a grown mouse and up to seven little ones. */
const FAMILY = 8
/** A little one beside a grown mouse. */
const SMALL = 0.55
/** Every mouse is drawn this much up from its model, to be seen down on the floor. */
const MOUSE = 1.35
/** The tin's front left corner stays put, and its right and back sides slide. */
const FRONT = 0.5
const MOST_CUBES = 30
const MOST_MICE = 12
/** A grown mouse's cube of cake beside a full one, and a little one's: as each shrinks on the way to them. */
const PORTION = 0.72
/** Past this far back the picture goes soft, so that the shelves do not ask to be looked at. */
const SHARP = 2.3
/** Loaves and buns for the shelves behind, which are there to be full and not looked at. */
const BAKED = ['bread', 'bagel', 'baguette bread', 'croissant'] as const
/** Each row its own sponge and icing, so that the rows can be seen in the cake. Colour is never the only sign: see `TOPPINGS`. */
const SPONGES = ['#f2c56b', '#e8a15a', '#f2c56b', '#e8a15a', '#f2c56b', '#e8a15a'] as const
const ICINGS = ['#f6a5c0', '#a8d8a0', '#b9c4ee', '#ffd98a', '#e4b3e6', '#9fdcd6'] as const
/** Each row's shape, as Etch's model and as the plain block standing for it. */
const TOPPINGS = [
  { name: 'dot', plain: 'ball' },
  { name: 'star', plain: 'post' },
  { name: 'heart', plain: 'cone' },
  { name: 'ring', plain: 'box' },
  { name: 'diamond', plain: 'ball' },
  { name: 'swirl', plain: 'post' },
] as const
const PIPING = '#fff6e6'

type Layout = {
  readonly view: Framed
  readonly party: Framed
  readonly wide: Place
  readonly deep: Place
  readonly handle: Place
  readonly mouse: (n: number, of: number) => Place
  readonly batch: Place
  readonly goat: Place
  /** How far ahead of the mice their customer stands, and how big. */
  readonly lead: number
  readonly big: number
  readonly ticket: Place
}

/** How much of the queue a mouse takes up. */
const room4 = (n: number) => MOUSE * (n % FAMILY ? 0.095 : 0.16)

/** How far along the queue these mice come to. */
const long = (from: number, to: number) => Array.from({ length: to - from }, (_, k) => room4(from + k)).reduce((sum, w) => sum + w, 0)

/** Mouse `n` of `of`, in one queue on the floor: the families one behind another, each grown one ahead of its little ones. */
const queue =
  (z: number) =>
  (n: number, of: number): Place => [long(0, n) + room4(n) / 2 - long(0, of) / 2 - 0.12, 0, z]

/** A phone is too narrow for a second family at the end of the first, so the queue doubles back in front of it. */
const doubled =
  (z: number) =>
  (n: number, of: number): Place => {
    const first = n - (n % FAMILY)
    const full = long(0, Math.min(FAMILY, of))
    return [(long(first, n) + room4(n) / 2) * 0.85 - (full * 0.85) / 2 - 0.06, 0, z - (first / FAMILY) * 0.25]
  }

const BROAD: Layout = {
  view: { from: [0, 2.5, -2.2], at: [0, 0.68, 0.5], fov: 34, across: 2.4, sharpAsFarAs: SHARP },
  party: { from: [0, 2.1, -3], at: [0, 0.68, 0.4], fov: 36, across: 2.4, sharpAsFarAs: SHARP },
  batch: [-0.85, 0, 1.75],
  goat: [1.15, 0, 1.6],
  wide: [0.64, COUNTER, 0.5],
  deep: [-0.64, COUNTER, 0.5],
  handle: [0.94, COUNTER, 0.55],
  mouse: queue(0.15),
  lead: 0.3,
  big: 0.6,
  ticket: [0, 1.95, 1.3],
}
const TALL: Layout = {
  view: { from: [0, 2.9, -4.2], at: [0, 0.45, 0.45], fov: 34, across: 1.55, sharpAsFarAs: SHARP },
  party: { from: [0, 2.7, -4.6], at: [0, 0.45, 0.45], fov: 36, across: 1.7, sharpAsFarAs: SHARP },
  batch: [-0.36, 0, 1.75],
  goat: [0.5, 0, 1.65],
  wide: [0.3, 0.02, -0.35],
  deep: [-0.3, 0.02, -0.35],
  handle: [0, 0.08, -0.6],
  mouse: doubled(-0.95),
  lead: 0.22,
  big: 0.45,
  ticket: [0, 1.6, 1.6],
}
/** A picture narrower than this is a phone held upright. */
const UPRIGHT = 0.8

export const ROOM: RoomOptions = {
  view: { from: BROAD.view.from, at: BROAD.view.at, fov: BROAD.view.fov },
  dusk: '#d9c3d8',
  duskStrength: 0.7,
  moon: { from: [-4, 3, -3], colour: '#ffe2ad', strength: 2.2 },
  finish: 'icing',
}

export type Look = 'tin' | 'party'
export type Person = 'batch' | 'goat' | 'customer'

export type Shop = {
  readonly room: Room
  /** A new order: its mice, its ticket and any cake already begun. */
  readonly welcome: (order: Order, tin: Tin) => void
  readonly set: (tin: Tin) => void
  /** The cake as far as it has come out of the tin: this many cubes, counted row by row. */
  readonly bake: (tin: Tin, cubes: number) => void
  /** The first `served` cubes go one to each mouse, to hover over it at its size: `t` of the way through. */
  readonly give: (tin: Tin, served: number, t: number) => void
  /** A lever is turned, or with none named the big handle is pulled. */
  readonly pull: (lever?: keyof Tin, by?: 1 | -1) => void
  /** What is over goes to the goat, who gets rounder. */
  readonly feed: (tin: Tin, first: number, t: number) => void
  readonly cheer: (t: number) => void
  /** A cake that will not go in its box bumps on it: `t` of the way through. */
  readonly jam: (tin: Tin, t: number) => void
  /** The customer and the mice go home with their cake: `t` of the way. */
  readonly leave: (t: number) => void
  readonly act: (who: Person, move: string) => void
  /** Whoever is talking stops. */
  readonly hush: () => void
  readonly look: (to: Look, seconds?: number) => void
  readonly step: (dt: number) => void
  readonly spots: () => readonly Spot[]
}

type Mouse = { readonly all: Block; readonly body: Block }

function mouse(room: Room, line: Block): Mouse {
  const all = room.group(line)
  const body = room.group(all)
  room.model(piece('mouse'), {
    on: body,
    at: [0, 0, 0.03],
    // Side-on enough to be waiting their turn, with their faces still to be seen.
    turn: 135,
    instead: on => {
      room.add('ball', { on, colour: '#b9b4bd', at: [0, 0.07, 0], size: [0.11, 0.14, 0.1] })
      room.add('ball', { on, colour: '#c8c3cc', at: [0, 0.17, -0.02], size: [0.09, 0.085, 0.085] })
      for (const side of [-1, 1]) {
        room.add('ball', { on, colour: '#e7a7ae', at: [side * 0.045, 0.22, -0.015], size: [0.05, 0.055, 0.02] })
        room.add('ball', { on, colour: '#22202a', at: [side * 0.02, 0.18, -0.062], size: [0.014, 0.014, 0.014] })
      }
    },
  })
  return { all, body }
}

/** A knob to turn a lever up or down: an arrow head on a ball, so that it reads without words. */
function knob(room: Room, on: Block, y: number, up: boolean) {
  room.add('ball', { on, colour: up ? '#e86a5b' : '#5b8fd8', at: [0, y, 0], size: [0.15, 0.15, 0.1] })
  room.add('cone', { on, colour: '#fff8ee', at: [0, y + (up ? 0.01 : -0.01), -0.06], size: [0.08, up ? 0.08 : -0.08, 0.03] })
}

/** Shelves full of bread along the back wall. */
function shelves(room: Room) {
  for (const x of [0.1, 2.2]) {
    room.model(piece('bread-shelf'), {
      at: [x, 0, 2.95],
      turn: 180,
      instead: on => {
        for (const side of [-1, 1]) room.add('box', { on, colour: '#8c5f3b', at: [side * 0.98, 0.9, 0], size: [0.07, 1.8, 0.5] })
        for (const y of [0.12, 0.6, 1.14, 1.62]) room.add('box', { on, colour: '#a8774c', at: [0, y - 0.02, 0], size: [1.95, 0.04, 0.45] })
      },
    })
    for (const [row, y] of [0.6, 1.14, 1.62].entries())
      for (let n = 0; n < 5; n += 1) {
        const kind = (row * 2 + n + (x > 1 ? 1 : 0)) % BAKED.length
        room.model(etchModelUrl(BAKED[kind]!), {
          at: [x + (n - 2) * 0.37, y, 2.9],
          turn: 180 + (n % 3) * 20,
          scale: [1.3, 1.5, 1, 1.6][kind]!,
          instead: on =>
            room.add('ball', { on, colour: ['#c9883c', '#c27e35', '#b97b38', '#cf8f3c'][kind]!, at: [0, 0.07, 0], size: [0.3, 0.15, 0.2] }),
        })
      }
  }
}

export function openCakeShop(room: Room): Shop {
  const placing: Placing = { at: [0, 0, 0], turned: true, clear: ['bakery_counter'], without: ['bakery_shelf'] }
  shell(room, placing, false)
  furnish(room, { ...placing, sunk: { bakery_counter: SUNK } })
  shelves(room)
  room.lamp({ at: [-1.6, 2.4, -0.6], colour: '#ffd9a0', strength: 7, reach: 7 })
  room.lamp({ at: [1.8, 2.2, 1.6], colour: '#ffc4d8', strength: 4, reach: 6 })
  const puffs = openPuffs(room)

  const baker = batch(room, BROAD.batch, 180)
  // The goat is only there when there is cake over for it.
  const goat = room.model(GOAT, {
    at: BROAD.goat,
    turn: 180,
    unique: true,
    instead: on => {
      room.add('post', { on, colour: '#7a3f1c', at: [0, 0.4, 0], size: [0.34, 0.6, 0.3] })
      room.add('ball', { on, colour: '#ebd3aa', at: [0, 0.82, 0], size: [0.34, 0.34, 0.32] })
    },
  })
  goat.visible(false)
  // The box, as its walls standing round where the cake has to be.
  const boxed = Array.from({ length: 4 }, () => room.add('box', { colour: '#e8588a', at: [0, 0, 0], size: [1, 1, 1] }))
  const people = { batch: baker, goat }
  // Each move is gone through once and then he is still again; only talking goes on, for as long as there are words.
  const moves: Record<Person, { clip: string; t: number }> = {
    batch: { clip: 'idle', t: 0 },
    goat: { clip: 'idle', t: 0.6 },
    customer: { clip: 'idle', t: 0.3 },
  }
  let fed = 0

  // The tin: a marked floor, two sides that stay and two that slide.
  const marks: Block[] = []
  for (let across = 0; across < 5; across += 1)
    for (let back = 0; back < 5; back += 1)
      marks.push(room.add('box', { colour: (across + back) % 2 ? '#9aa1ab' : '#c3c9d1', at: [0, 0, 0], size: [CUBE, 0.006, CUBE] }))
  const side = () => room.add('box', { colour: '#8f97a3', at: [0, 0, 0], size: [1, 1, 1] })
  const [left, right, front, back] = [side(), side(), side(), side()]

  const cake = Array.from({ length: MOST_CUBES }, () => {
    const all = room.group()
    all.visible(false)
    return { all, rows: [] as (Block | undefined)[] }
  })
  /** One cube in a row's colours, with that row's own shape piped on top, so that colour is not the only sign. */
  const cubeIn = (on: Block, row: number) => {
    const group = room.group(on)
    const [sponge, icing] = [SPONGES[row]!, ICINGS[row]!]
    const { name, plain } = TOPPINGS[row]!
    room.model(cakePiece('cake cube', { sponge, icing }), {
      on: group,
      at: [0, 0, 0],
      instead: under => {
        room.add('box', { on: under, colour: sponge, at: [0, CUBE * 0.36, 0], size: [0.138, 0.108, 0.138] })
        room.add('box', { on: under, colour: icing, at: [0, CUBE * 0.79, 0], size: [0.142, 0.026, 0.142] })
      },
    })
    room.model(cakePiece(`icing ${name}`, { piping: PIPING }), {
      on: group,
      at: [0, CUBE * 0.99, 0],
      instead: under => room.add(plain, { on: under, colour: PIPING, at: [0, 0, 0], size: [0.034, 0.03, 0.034] }),
    })
    return group
  }
  // A cube is made in a colour when it is first wanted in it.
  const paint = (n: number, row: number) => {
    const { all, rows: made } = cake[n]!
    made[row] ??= cubeIn(all, row)
    made.forEach((part, i) => part?.visible(i === row))
  }
  // Every colour is asked for as the shop opens, so that the first cake of each row is not waited for.
  ICINGS.forEach((_, row) => paint(0, row))

  // Everybody who came in together, so that they walk in and out as one.
  const line = room.group()
  const mice = Array.from({ length: MOST_MICE }, () => mouse(room, line))
  // Who is at the head of the queue: each stands in as plain shapes until Etch has them.
  const customer = (url: string, body: string, head: string) => {
    const model = room.model(url, {
      on: line,
      at: [0, 0, 0],
      turn: 180,
      instead: on => {
        room.add('post', { on, colour: body, at: [0, 0.4, 0], size: [0.32, 0.62, 0.28] })
        room.add('ball', { on, colour: head, at: [0, 0.82, 0], size: [0.28, 0.28, 0.26] })
      },
    })
    model.visible(false)
    return model
  }
  const customers = { hedgehog: customer(HEDGEHOG, '#4f7a4a', '#d8b488'), penguin: customer(PENGUIN, '#2f3a4d', '#f4efe6') }
  const lead = () => customers[order!.box_wide ? 'penguin' : 'hedgehog']
  /** How far through walking in they are. */
  let arrived = 1
  /** What the customer does once they are there: they cannot walk and talk at once. */
  let after = 'idle'
  /** Where the line stands, with the screen's left and right as it walks: in from the left, and out to the right. */
  let along = 0
  let order: Order | null = null
  let layout = BROAD
  let looking: Look = 'tin'
  let shape = 0

  const lever = (name: 'wide' | 'deep') => {
    const all = room.group()
    // The knobs' and the card's heights are the model's, so the number and the buttons over them fit either.
    const model = room.model(piece(`lever-${name}`), {
      on: all,
      at: [0, 0, 0],
      turn: 180,
      instead: on => {
        room.add('box', { on, colour: '#8c5f3b', at: [0, 0.03, 0], size: [0.2, 0.06, 0.14] })
        knob(room, on, 0.365, true)
        knob(room, on, 0.105, false)
      },
    })
    let value = 0
    const number: Board = room.board(
      [0.17, 0.14],
      [128, 104],
      pen => {
        pen.fillStyle = '#fff8ee'
        pen.beginPath()
        pen.roundRect(2, 2, 124, 100, 18)
        pen.fill()
        pen.fillStyle = '#4a2f45'
        pen.font = 'bold 76px sans-serif'
        pen.textAlign = 'center'
        pen.textBaseline = 'middle'
        pen.fillText(String(value), 64, 56)
      },
      all,
    )
    number.block.place(0, 0.235, -0.08)
    return {
      name,
      all,
      model,
      shows: (next: number) => {
        value = next
        number.redraw()
      },
    }
  }
  const levers = { wide: lever('wide'), deep: lever('deep') }

  // Held upright the levers come down in front of the counter, and need something to stand on.
  const ledge = room.add('box', { colour: '#8c5f3b', at: [0, -0.005, -0.42], size: [0.86, 0.05, 0.3] })
  const handle = room.group()
  const crank = room.model(piece('handle'), {
    on: handle,
    at: [0, 0, 0],
    turn: 180,
    instead: on => {
      room.add('box', { on, colour: '#8c5f3b', at: [0, 0.03, 0], size: [0.2, 0.06, 0.16] })
      room.add('post', { on, colour: '#d7d0c4', at: [0, 0.22, 0], size: [0.05, 0.36, 0.05] })
      room.add('ball', { on, colour: '#d8433f', at: [0, 0.44, 0], size: [0.18, 0.18, 0.18] })
    },
  })
  // What is being worked: the handle or a lever, with its move and how far through it is.
  const worked = new Map<ReturnType<Room['model']>, { clip: string; t: number; seconds: number }>()

  let ordered = 0
  const ticket = room.board([0.6, 0.34], [300, 170], pen => {
    pen.fillStyle = '#fff8ee'
    pen.fillRect(0, 0, 300, 170)
    pen.fillStyle = '#4a2f45'
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.font = 'bold 96px sans-serif'
    pen.fillText(String(ordered), 90, 90)
    // A mouse: two ears and a face.
    pen.fillStyle = '#b9b4bd'
    for (const [x, y, r] of [
      [210, 95, 38],
      [180, 55, 22],
      [240, 55, 22],
    ] as const) {
      pen.beginPath()
      pen.arc(x, y, r, 0, Math.PI * 2)
      pen.fill()
    }
    pen.fillStyle = '#22202a'
    for (const x of [198, 222]) pen.fillRect(x, 88, 7, 7)
  })

  const x0 = (most: number) => (-most * CUBE) / 2
  const place = (order: Order, n: number, wide: number): Place => {
    const most = order.kind === 'finish' ? order.wide : order.most_wide
    return [x0(most) + ((n % wide) + 0.5) * CUBE, COUNTER + 0.02, FRONT + (Math.floor(n / wide) + 0.5) * CUBE]
  }
  const walls = (order: Order, tin: Tin) => {
    const most = widths(order)[1]
    const deep = rows(order, tin)
    const [from, to, far] = [x0(most), x0(most) + tin.wide * CUBE, FRONT + Math.max(deep, 0.15) * CUBE]
    const y = COUNTER + 0.05
    for (const [wall, x] of [
      [left, from - 0.01],
      [right, to + 0.01],
    ] as const) {
      wall.place(x, y, (FRONT + far) / 2)
      wall.scale(0.016, 0.09, far - FRONT + 0.03)
    }
    front.place((from + to) / 2, COUNTER + 0.025, FRONT - 0.012)
    front.scale(to - from + 0.04, 0.035, 0.016) // low, so that the front row can be seen
    back.place((from + to) / 2, y, far + 0.012)
    back.scale(to - from + 0.04, 0.09, 0.016)
    const mostDeep = order.begun + depths(order)[1]
    marks.forEach((mark, at) => {
      const [across, row] = [Math.floor(at / 5), at % 5]
      mark.visible(across < most && row < mostDeep)
      mark.place(from + (across + 0.5) * CUBE, COUNTER + 0.008, FRONT + (row + 0.5) * CUBE)
    })
  }
  // What has been handed out, so that it goes with the mice when the screen is turned.
  let handed: readonly [Tin, number, number] | null = null
  const give = (tin: Tin, served: number, t: number) => {
    handed = [tin, served, t]
    popped = null
    for (let n = 0; n < served; n += 1) {
      const cube = cake[n]!.all
      // One sets off after another, so that they can be counted out.
      const start = (n / served) * 0.5
      const go = Math.min(1, Math.max(0, (t - start) / 0.5))
      const [fx, fy, fz] = place(order!, n, tin.wide)
      const [mx, my, mz] = layout.mouse(n, order!.mice)
      const grown = n % FAMILY === 0
      const size = 1 - (1 - PORTION * MOUSE * (grown ? 1 : SMALL)) * go
      const over = my + MOUSE * (grown ? 0.3 : 0.19)
      cube.place(fx + (mx + along - fx) * go, fy + (over - fy) * go + Math.sin(go * Math.PI) * 0.35, fz + (mz - fz) * go)
      cube.scale(size, size, size)
    }
  }
  // The cube that has just come out, which swells and settles.
  let popped: { cube: Block; t: number } | null = null
  const bake = (tin: Tin, count: number) => {
    handed = null
    popped = null
    cake.forEach(({ all }, n) => {
      const there = n < count
      all.visible(there)
      if (!there) return
      all.place(...place(order!, n, tin.wide))
      all.scale(1, 1, 1)
      paint(n, Math.floor(n / tin.wide) % ICINGS.length)
    })
  }
  const fence = (order: Order) => {
    const [wide, deep] = [order.box_wide, order.box_deep || order.most_deep]
    const [from, to, far] = [x0(order.most_wide), x0(order.most_wide) + wide * CUBE, FRONT + deep * CUBE]
    const [left, right, front, back] = boxed as [Block, Block, Block, Block]
    for (const wall of boxed) wall.visible(wide > 0)
    // A box that is only so wide has no end to it.
    back.visible(order.box_deep > 0)
    for (const [wall, x] of [
      [left, from - 0.03],
      [right, to + 0.03],
    ] as const) {
      wall.place(x, COUNTER + 0.03, (FRONT + far) / 2)
      wall.scale(0.02, 0.05, far - FRONT + 0.07)
    }
    for (const [wall, z] of [
      [front, FRONT - 0.035],
      [back, far + 0.035],
    ] as const) {
      wall.place((from + to) / 2, COUNTER + 0.018, z)
      wall.scale(to - from + 0.08, 0.025, 0.02)
    }
  }
  const set = (tin: Tin) => {
    walls(order!, tin)
    fence(order!)
    levers.wide.shows(tin.wide)
    levers.deep.shows(tin.deep)
    // A lever that cannot move is not there.
    for (const [which, [low, high]] of [
      [levers.wide, widths(order!)],
      [levers.deep, depths(order!)],
    ] as const)
      which.all.visible(low < high)
    // Before the handle is pulled only the rows already baked are there.
    bake(tin, order!.kind === 'finish' ? order!.wide * order!.begun : 0)
  }
  const arrange = () => {
    levers.wide.all.place(...layout.wide)
    levers.deep.all.place(...layout.deep)
    handle.place(...layout.handle)
    ledge.visible(layout === TALL)
    ticket.block.place(...layout.ticket)
    baker.place(...layout.batch)
    goat.place(...layout.goat)
    if (order) {
      // Ahead of the last mouse of the front row: the whole queue, but for a phone's, which doubles back after a family.
      const [x] = layout.mouse((layout === TALL ? Math.min(FAMILY, order.mice) : order.mice) - 1, order.mice)
      lead().place(x + layout.lead, 0, layout.mouse(0, order.mice)[2])
      lead().scale(layout.big, layout.big, layout.big)
    }
    mice.forEach(({ all }, n) => {
      all.visible(n < (order?.mice ?? 0))
      if (!order || n >= order.mice) return
      all.place(...layout.mouse(n, order.mice))
      const size = MOUSE * (n % FAMILY ? SMALL : 1)
      all.scale(size, size, size)
    })
    if (handed) give(...handed)
  }
  const stand = (x: number) => {
    along = x
    line.place(x, 0, 0)
  }
  const walkTo = (t: number) => {
    stand(-((1 - t) ** 2) * 2.6)
    lead().turn(t < 1 ? 90 : 180)
  }
  const look = (to: Look, seconds = 0) => {
    looking = to
    room.look(fitted(to === 'tin' ? layout.view : layout.party, room.shape()), seconds)
  }

  return {
    room,
    welcome: (next, tin) => {
      const was = order
      order = next
      ordered = next.mice
      fed = 0
      goat.scale(1, 1, 1)
      goat.visible(false)
      // Somebody new walks in; after a miss, or the same cake over again, they are there already.
      if (next !== was) {
        arrived = 0
        after = 'idle'
        moves.customer = { clip: 'walk', t: 0 }
      } else moves.customer = { clip: 'idle', t: 0 }
      walkTo(arrived)
      for (const [kind, who] of Object.entries(customers)) who.visible(kind === (next.box_wide ? 'penguin' : 'hedgehog'))
      // Nothing is left half worked from the order before.
      for (const [thing, move] of worked) thing.pose(move.clip, 0)
      worked.clear()
      for (const { body } of mice) body.place(0, 0, 0)
      ticket.redraw()
      arrange()
      set(tin)
    },
    set,
    bake: (tin, count) => {
      bake(tin, count)
      popped = count > 0 ? { cube: cake[count - 1]!.all, t: 0 } : null
      if (count > 0) puffs.burst({ at: place(order!, count - 1, tin.wide), colour: '#fff3dc', count: 3, size: 0.035, speed: 0.3 })
    },
    give,
    pull: (lever, by = 1) => {
      if (lever) worked.set(levers[lever].model, { clip: by > 0 ? 'up' : 'down', t: 0, seconds: 0.3 })
      else worked.set(crank, { clip: 'pull', t: 0, seconds: 1.2 })
    },
    feed: (tin, first, t) => {
      popped = null
      const over = Math.max(0, tin.wide * rows(order!, tin) - first)
      goat.visible(over > 0)
      const [gx, , gz] = layout.goat
      for (let n = first; n < first + over; n += 1) {
        const { all } = cake[n]!
        const [fx, fy, fz] = place(order!, n, tin.wide)
        all.place(fx + (gx - fx) * t, fy + (0.8 - fy) * t + Math.sin(t * Math.PI) * 0.6, fz + (gz - fz) * t)
        all.visible(t < 1)
      }
      fed = t * over
      goat.scale(1 + fed * 0.03, 1 + fed * 0.008, 1 + fed * 0.05)
    },
    leave: t => {
      // Off they all go to the right, each mouse with its cube.
      stand(t * t * 3.2)
      lead().turn(90)
      moves.customer = { clip: 'walk', t: moves.customer.t }
      if (handed) give(...handed)
    },
    jam: (tin, t) => {
      // It bumps on the box and will not go.
      for (let n = 0; n < tin.wide * tin.deep; n += 1) {
        const [x, y, z] = place(order!, n, tin.wide)
        cake[n]!.all.place(x, y + Math.abs(Math.sin(t * Math.PI * 4)) * 0.06 * (1 - t), z)
      }
    },
    cheer: t => {
      // Only those who have cake hop.
      for (const [n, { body }] of mice.entries())
        body.place(0, n < (handed?.[1] ?? 0) ? Math.abs(Math.sin(t * 9 + n)) * 0.05 * (1 - t) : 0, 0)
    },
    act: (who, move) => {
      if (who === 'customer' && arrived < 1) after = move
      else moves[who] = { clip: move, t: 0 }
    },
    hush: () => {
      after = 'idle'
      for (const who of ['batch', 'customer'] as const) if (moves[who].clip === 'talk') moves[who] = { clip: 'idle', t: 0 }
    },
    look,
    step: dt => {
      if (popped) {
        popped.t = Math.min(1, popped.t + dt / 0.25)
        const swell = 1 + Math.sin(popped.t * Math.PI) * 0.22
        popped.cube.scale(swell, swell, swell)
        if (popped.t === 1) popped = null
      }
      const now = room.shape()
      if (now !== shape) {
        shape = now
        layout = now < UPRIGHT ? TALL : BROAD
        arrange()
        look(looking)
      }
      puffs.step(dt)
      for (const [thing, move] of worked) {
        move.t += dt / move.seconds
        const over = move.t >= 1
        thing.pose(move.clip, over ? 0 : move.t)
        if (over) worked.delete(thing)
      }
      if (arrived < 1 && order) {
        arrived = Math.min(1, arrived + dt / 1.6)
        walkTo(arrived)
        if (arrived === 1) moves.customer = { clip: after, t: 0 }
      }
      for (const who of ['batch', 'goat', 'customer'] as const) {
        const move = moves[who]
        move.t += dt / (move.clip === 'idle' ? 5 : move.clip === 'walk' ? 1 : 2.4)
        if (move.t >= 1) {
          move.t %= 1
          if (move.clip !== 'talk' && move.clip !== 'walk') move.clip = 'idle'
        }
        if (who !== 'customer') people[who].pose(move.clip, move.t)
        else if (order) lead().pose(move.clip, move.t)
      }
    },
    spots: () => {
      const knobs = (name: 'wide' | 'deep', [x, y, z]: Place): Spot[] => [
        [`${name}-up`, [x, y + 0.365, z], [0.24, 0.2]],
        [`${name}-down`, [x, y + 0.105, z], [0.24, 0.2]],
      ]
      const [hx, hy, hz] = layout.handle
      return [
        ...knobs('wide', layout.wide),
        ...knobs('deep', layout.deep),
        ['handle', [hx, hy + 0.3, hz], [0.3, 0.55]],
        ['batch', [layout.batch[0], 1.2, layout.batch[2]], [0.6, 0.8]],
        ['ticket', layout.ticket, [0.6, 0.34]],
        ['tin', [0, COUNTER + 0.1, FRONT + 0.3], [0.7, 0.3]],
      ]
    },
  }
}
