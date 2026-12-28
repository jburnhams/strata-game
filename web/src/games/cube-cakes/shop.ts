// The Corner Bakery as this game sees it: the tin with its levers on the counter, the cake that comes out of it, and the mice.
// The room itself is the shared one (../../bakery). Metres; x to the right, z towards the back wall, the floor at 0.
import { batch, furnish, type Placing, shell } from '../../bakery'
import { type Block, type Board, fitted, type Framed, openPuffs, type Room, type RoomOptions, type Spot } from '../../engine'
import { etchModelUrl } from '../../api'
import { GOAT, piece } from './assets'
import { depths, type Order, rows, type Tin, widths } from './rules'

type Place = readonly [x: number, y: number, z: number]

/** One cube of cake, each way. */
const CUBE = 0.15
/** The bakery's counter stands this much lower here than in the plan, so that the tin and Batch can be seen over it. */
const SUNK = 0.24
const COUNTER = 0.96 - SUNK
/** A box holds 2 × 2 × 2 cubes, which is a family's share: a grown mouse and up to seven little ones. */
const FAMILY = 8
/** A little one beside a grown mouse. */
const SMALL = 0.55
/** The tin's front left corner stays put, and its right and back sides slide. */
const FRONT = 0.5
const MOST_CUBES = 30
const MOST_MICE = 12
const BOXES = Math.ceil(MOST_MICE / FAMILY)
/** Everything further back than this z is out of focus, so that the shelves do not take the eye. */
const SHARP = 2.3
/** Each of the bread shelf's boards, and what lies along it. The shelf is the plan's, turned round. */
const LOAVES: readonly (readonly [y: number, wares: readonly string[]])[] = [
  [0.5, ['bread', 'baguette bread', 'bread', 'bagel', 'bread']],
  [1.13, ['bagel', 'bread', 'croissant', 'bread', 'baguette bread']],
  [1.81, ['bread', 'croissant', 'bread', 'bagel', 'bread']],
]
const SHELF = { x: 1.9, z: 2.8 } as const
/** Each row its own sponge and icing, so that the rows can be seen in the cake. Colour is never the only sign: see `top`. */
const SPONGES = ['#f2c56b', '#e8a15a', '#f2c56b', '#e8a15a', '#f2c56b', '#e8a15a'] as const
const ICINGS = ['#f6a5c0', '#a8d8a0', '#b9c4ee', '#ffd98a', '#e4b3e6', '#9fdcd6'] as const

type Layout = {
  readonly view: Framed
  readonly party: Framed
  readonly wide: Place
  readonly deep: Place
  readonly handle: Place
  readonly mouse: (n: number, of: number) => Place
  readonly ticket: Place
  readonly batch: Place
  /** Where the goat stands when there is cake left over. */
  readonly goat: Place
}

/** How wide a family of this many is, from the grown one's ear to the last little one's. */
const across = (size: number) => 0.15 + (size - 1) * 0.095

/** Mouse `n` of `of`: in families, the grown one first and its little ones after it, the families side by side. */
const inFamilies =
  (y: number, z: number) =>
  (n: number, of: number): Place => {
    const families = Math.ceil(of / FAMILY)
    const family = Math.floor(n / FAMILY)
    const widthOf = (f: number) => across(Math.min(FAMILY, of - f * FAMILY))
    const gap = 0.12
    const all = Array.from({ length: families }, (_, f) => widthOf(f)).reduce((sum, w) => sum + w, gap * (families - 1))
    let left = -all / 2
    for (let f = 0; f < family; f += 1) left += widthOf(f) + gap
    const k = n % FAMILY
    return [left + (k === 0 ? 0.075 : 0.15 + (k - 1) * 0.095 + 0.0475), y, z]
  }

const BROAD: Layout = {
  view: { from: [0, 2.5, -2.2], at: [0, 0.82, 0.5], fov: 34, across: 2.4, sharpAsFarAs: SHARP },
  party: { from: [0, 2.1, -3], at: [0, 0.82, 0.4], fov: 36, across: 3, sharpAsFarAs: SHARP },
  wide: [0.64, COUNTER, 0.5],
  deep: [-0.64, COUNTER, 0.5],
  handle: [0.94, COUNTER, 0.55],
  mouse: inFamilies(0.42, 0.02),
  ticket: [0, 1.95, 1.3],
  batch: [-0.85, 0, 1.75],
  goat: [1.3, 0, 1.65],
}
const TALL: Layout = {
  view: { from: [0, 2.9, -4.2], at: [0, 1.02, 0.55], fov: 34, across: 1.35, sharpAsFarAs: SHARP },
  party: { from: [0, 2.5, -4.8], at: [0, 1.05, 0.45], fov: 36, across: 1.8, sharpAsFarAs: SHARP },
  wide: [0.3, 0.3, 0.1],
  deep: [-0.3, 0.3, 0.1],
  handle: [0, 0.36, -0.15],
  mouse: inFamilies(1.62, 1.45),
  ticket: [0, 2.18, 1.3],
  batch: [-0.5, 0, 1.75],
  goat: [0.55, 0, 1.75],
}
/** A picture narrower than this is a phone held upright. */
const UPRIGHT = 0.8

export const ROOM: RoomOptions = {
  view: { from: BROAD.view.from, at: BROAD.view.at, fov: BROAD.view.fov },
  dusk: '#d9c3d8',
  duskStrength: 0.7,
  moon: { from: [-4, 3, -3], colour: '#ffe2ad', strength: 2.2 },
  finish: 'icing',
  blur: 2, // the shelves are still to be seen for what they are
}

export type Look = 'tin' | 'party'
export type Person = 'batch' | 'goat'

export type Shop = {
  readonly room: Room
  /** A new order: its mice, its ticket and any cake already begun. */
  readonly welcome: (order: Order, tin: Tin) => void
  readonly set: (tin: Tin) => void
  /** The cake as far as it has come out of the tin: this many cubes, counted row by row. */
  readonly bake: (tin: Tin, cubes: number) => void
  /** The first `served` cubes boxed up, a box for each family, and handed over: `t` of the way through. */
  readonly give: (tin: Tin, served: number, t: number) => void
  /** A lever is turned, or with none named the big handle is pulled. */
  readonly pull: (lever?: keyof Tin, by?: 1 | -1) => void
  /** What is over goes to the goat, who gets rounder. */
  readonly feed: (tin: Tin, first: number, t: number) => void
  readonly cheer: (t: number) => void
  readonly act: (who: Person, move: string) => void
  readonly look: (to: Look, seconds?: number) => void
  readonly step: (dt: number) => void
  readonly spots: () => readonly Spot[]
}

type Mouse = { readonly all: Block; readonly body: Block }

function mouse(room: Room): Mouse {
  const all = room.group()
  const body = room.group(all)
  room.model(piece('mouse'), {
    on: body,
    at: [0, 0, 0.03],
    turn: 180,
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

export function openCakeShop(room: Room): Shop {
  const placing: Placing = { at: [0, 0, 0], turned: true, clear: ['bakery_counter'] }
  shell(room, placing, false)
  furnish(room, { ...placing, sunk: { bakery_counter: SUNK } })
  room.lamp({ at: [-1.6, 2.4, -0.6], colour: '#ffd9a0', strength: 7, reach: 7 })
  room.lamp({ at: [1.8, 2.2, 1.6], colour: '#ffc4d8', strength: 4, reach: 6 })
  const puffs = openPuffs(room)

  for (const [y, wares] of LOAVES)
    wares.forEach((ware, n) => {
      room.model(etchModelUrl(ware), {
        at: [SHELF.x + (n - 2) * 0.37, y, SHELF.z],
        turn: 180 + (n % 2 ? 20 : -15),
        scale: ware === 'baguette bread' ? 0.95 : 1.4,
        instead: on => room.add('ball', { on, colour: '#c78b46', at: [0, 0.07, 0], size: [0.3, 0.14, 0.2] }),
      })
    })

  const baker = batch(room, BROAD.batch, 180)
  // Out of sight until there is cake left over.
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
  const people = { batch: baker, goat }
  const moves: Record<Person, { clip: string; t: number }> = {
    batch: { clip: 'idle', t: 0 },
    goat: { clip: 'idle', t: 0.6 },
  }
  let fed = 0

  // The tin: a marked floor, two sides that stay and two that slide.
  const marks: Block[] = []
  for (let across = 0; across < 5; across += 1)
    for (let back = 0; back < 5; back += 1)
      marks.push(room.add('box', { colour: (across + back) % 2 ? '#9aa1ab' : '#c3c9d1', at: [0, 0, 0], size: [CUBE, 0.006, CUBE] }))
  const side = () => room.add('box', { colour: '#8f97a3', at: [0, 0, 0], size: [1, 1, 1] })
  const [left, right, front, back] = [side(), side(), side(), side()]

  const cake = Array.from({ length: MOST_CUBES }, (_, n) => {
    const all = room.group()
    const sponge = SPONGES.map(colour => room.add('box', { on: all, colour, at: [0, CUBE * 0.36, 0], size: [0.138, 0.108, 0.138] }))
    const top = ICINGS.map((colour, row) => {
      const icing = room.group(all)
      room.add('box', { on: icing, colour, at: [0, CUBE * 0.79, 0], size: [0.142, 0.026, 0.142] })
      // A different shape on each row's icing.
      const mark = (['ball', 'post', 'cone', 'box', 'ball', 'post'] as const)[row]!
      room.add(mark, { on: icing, colour: '#fff6e6', at: [0, CUBE * 0.93, 0], size: [0.034, 0.03, 0.034] })
      return icing
    })
    all.visible(false)
    return { all, sponge, top, n }
  })
  const paint = (n: number, row: number) => {
    cake[n]!.sponge.forEach((part, i) => part.visible(i === row))
    cake[n]!.top.forEach((part, i) => part.visible(i === row))
  }

  const mice = Array.from({ length: MOST_MICE }, () => mouse(room))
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
  const ledge = room.add('box', { colour: '#8c5f3b', at: [0, 0.27, 0.06], size: [0.86, 0.05, 0.22] })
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
  // The mice sit on their bench, not in the air in front of the counter.
  const bench = room.group()
  room.model(piece('mouse-bench'), {
    on: bench,
    at: [0, 0, 0],
    turn: 180,
    instead: on => {
      room.add('box', { on, colour: '#c46b7c', at: [0, 0.1, 0], size: [1.68, 0.06, 0.18] })
      for (const x of [-0.72, 0.72]) room.add('box', { on, colour: '#8c5f3b', at: [x, 0.035, 0], size: [0.08, 0.07, 0.14] })
    },
  })

  // What is being worked: the handle or a lever, with its move and how far through it is.
  const worked = new Map<ReturnType<Room['model']>, { clip: string; t: number; seconds: number }>()

  const boxes = Array.from({ length: BOXES }, () => {
    const all = room.group()
    // The plain box is a floor, a low rim at the back and sides, and a lid that comes down as it shuts.
    let lid: Block | null = null
    const model = room.model(piece('cake-box'), {
      on: all,
      at: [0, 0, 0],
      turn: 180,
      unique: true,
      instead: on => {
        const pink = '#f3a9bd'
        room.add('box', { on, colour: pink, at: [0, 0.005, 0], size: [0.34, 0.01, 0.34] })
        room.add('box', { on, colour: pink, at: [0, 0.04, -0.17], size: [0.34, 0.08, 0.01] })
        for (const x of [-0.17, 0.17]) room.add('box', { on, colour: pink, at: [x, 0.04, 0], size: [0.01, 0.08, 0.34] })
        lid = room.add('box', { on, colour: pink, at: [0, 0.09, 0], size: [0.35, 0.02, 0.35] })
        lid.visible(false)
      },
    })
    const close = (shut: number) => {
      model.pose('open', 0.999 * (1 - shut))
      lid?.visible(shut > 0)
      lid?.place(0, 0.09 + (1 - shut) * 0.4, 0)
    }
    all.visible(false)
    return { all, close }
  })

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
  // What is in boxes, so that it goes with the mice when the screen is turned.
  let handed: readonly [Tin, number, number] | null = null
  const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)))
  const give = (tin: Tin, served: number, t: number) => {
    handed = [tin, served, t]
    const filled = part(t, 0, 0.45)
    const shut = part(t, 0.45, 0.6)
    const sent = part(t, 0.65, 1)
    boxes.forEach(({ all, close }, f) => {
      const share = Math.max(0, Math.min(FAMILY, served - f * FAMILY))
      all.visible(share > 0)
      if (!share) return
      // Filled in the air in front of the counter, then down to stand before its family's grown one.
      const [mx, my, mz] = layout.mouse(f * FAMILY, order!.mice)
      const from: Place = [mx + 0.12, COUNTER + 0.12, FRONT - 0.3]
      const to: Place = [mx - 0.14, my - 0.02, mz - 0.08]
      const x = from[0] + (to[0] - from[0]) * sent
      const y = from[1] + (to[1] - from[1]) * sent + Math.sin(sent * Math.PI) * 0.2
      const z = from[2] + (to[2] - from[2]) * sent
      const size = 1 - 0.65 * sent
      all.place(x, y, z)
      all.scale(size, size, size)
      close(shut)
      for (let k = 0; k < share; k += 1) {
        const n = f * FAMILY + k
        const cube = cake[n]!.all
        // Once the lid is shut they are not to be seen.
        cube.visible(shut < 1)
        const go = part(filled, (k / share) * 0.6, (k / share) * 0.6 + 0.4)
        const [fx, fy, fz] = place(order!, n, tin.wide)
        const slot: Place = [x + ((k % 2) - 0.5) * 0.152, y + 0.012 + Math.floor(k / 4) * 0.15, z + (Math.floor(k / 2) % 2) * 0.152 - 0.151]
        cube.place(fx + (slot[0] - fx) * go, fy + (slot[1] - fy) * go + Math.sin(go * Math.PI) * 0.35, fz + (slot[2] - fz) * go)
      }
    })
  }
  const unbox = () => {
    handed = null
    for (const { all } of boxes) all.visible(false)
  }
  const bake = (tin: Tin, count: number) => {
    unbox()
    cake.forEach(({ all }, n) => {
      const there = n < count
      all.visible(there)
      if (!there) return
      all.place(...place(order!, n, tin.wide))
      all.scale(1, 1, 1)
      paint(n, Math.floor(n / tin.wide) % ICINGS.length)
    })
  }
  const set = (tin: Tin) => {
    walls(order!, tin)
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
    const [, seat, along] = layout.mouse(0, 1)
    bench.place(0, seat - 0.13, along)
    mice.forEach(({ all }, n) => {
      all.visible(n < (order?.mice ?? 0))
      if (!order || n >= order.mice) return
      all.place(...layout.mouse(n, order.mice))
      const size = n % FAMILY ? SMALL : 1
      all.scale(size, size, size)
    })
    if (handed) give(...handed)
  }
  const look = (to: Look, seconds = 0) => {
    looking = to
    room.look(fitted(to === 'tin' ? layout.view : layout.party, room.shape()), seconds)
  }

  return {
    room,
    welcome: (next, tin) => {
      order = next
      ordered = next.mice
      fed = 0
      goat.scale(1, 1, 1)
      goat.visible(false)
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
      if (count > 0) puffs.burst({ at: place(order!, count - 1, tin.wide), colour: '#fff3dc', count: 3, size: 0.035, speed: 0.3 })
    },
    give,
    pull: (lever, by = 1) => {
      if (lever) worked.set(levers[lever].model, { clip: by > 0 ? 'up' : 'down', t: 0, seconds: 0.3 })
      else worked.set(crank, { clip: 'pull', t: 0, seconds: 1.2 })
    },
    feed: (tin, first, t) => {
      const count = cake.filter((_, n) => n >= first && n < tin.wide * rows(order!, tin))
      // Up it comes from behind the counter.
      const [gx, gy, gz] = layout.goat
      goat.visible(true)
      goat.place(gx, gy - Math.max(0, 1 - t * 4), gz)
      for (const { all, n } of count) {
        const [fx, fy, fz] = place(order!, n, tin.wide)
        const [mx, my, mz] = [gx, gy + 0.95, gz - 0.2]
        all.place(fx + (mx - fx) * t, fy + (my - fy) * t + Math.sin(t * Math.PI) * 0.6, fz + (mz - fz) * t)
        all.visible(t < 1)
      }
      fed = t * count.length
      goat.scale(1 + fed * 0.03, 1 + fed * 0.008, 1 + fed * 0.05)
    },
    cheer: t => {
      // Only those who have cake hop.
      for (const [n, { body }] of mice.entries())
        body.place(0, n < (handed?.[1] ?? 0) ? Math.abs(Math.sin(t * 9 + n)) * 0.05 * (1 - t) : 0, 0)
    },
    act: (who, move) => {
      moves[who] = { clip: move, t: 0 }
    },
    look,
    step: dt => {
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
      for (const who of ['batch', 'goat'] as const) {
        const move = moves[who]
        const idle = move.clip === 'idle'
        move.t += dt / (idle ? 5 : 2.4)
        // A move is made once, and then they stand quietly again.
        if (move.t >= 1) {
          move.t %= 1
          if (!idle) move.clip = 'idle'
        }
        people[who].pose(move.clip, move.t)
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
      ]
    },
  }
}
