// The living hedge: a continuous leafy body with no sign of the cells it stands on, leaves stirring in the wind, a robin
// hopping along the top and butterflies. Near leaves are Etch's sprigs (or bunches made here), far ones a few broad leaves.
import { etchCanopyUrl, etchModelUrl } from '../../api'
import { type BlockScene, lowSpec, type MeshData, readGlb, readPicture, type Scatter, type Skin } from '../../engine'
import { body, bunch, random, skylit, type Sprig, sprigs, stand, tallness, textured, type Walls } from './hedge-shape'
import { isOpen, type Level } from './rules'

type Colour = readonly [number, number, number]

type Kind = {
  /** Etch's model of it, and which variant. */
  readonly etch: readonly [name: string, variant: string]
  /** How many sprigs in a hundred are this. */
  readonly share: number
  /** Metres across its model when it is drawn in full; `WIDE` unless said. Flowers are smaller than sprigs of leaves. */
  readonly across?: number
  /** The leaves' colours, in linear light, for the bunches made here. */
  readonly colours: readonly Colour[]
}

const KINDS: readonly Kind[] = [
  {
    etch: ['hedge leaves', ''],
    share: 31,
    colours: [
      [0.09, 0.3, 0.04],
      [0.16, 0.45, 0.07],
    ],
  },
  {
    etch: ['hedge leaves', 'broad'],
    share: 27,
    colours: [
      [0.05, 0.2, 0.035],
      [0.1, 0.32, 0.05],
    ],
  },
  {
    etch: ['hedge leaves', 'willow'],
    share: 22,
    colours: [
      [0.28, 0.5, 0.07],
      [0.42, 0.62, 0.12],
    ],
  },
  {
    etch: ['hedge leaves', 'copper'],
    share: 7,
    colours: [
      [0.23, 0.07, 0.025],
      [0.32, 0.14, 0.02],
    ],
  },
  {
    etch: ['hedge clump', ''],
    share: 3,
    across: 0.34,
    colours: [
      [0.06, 0.22, 0.035],
      [0.14, 0.38, 0.06],
    ],
  },
  {
    etch: ['hedge blossom', ''],
    share: 6,
    across: 0.13,
    colours: [
      [0.85, 0.72, 0.76],
      [0.8, 0.4, 0.55],
      [0.08, 0.27, 0.05],
    ],
  },
  {
    etch: ['hedge berries', ''],
    share: 4,
    across: 0.15,
    colours: [
      [0.45, 0.012, 0.01],
      [0.3, 0.008, 0.03],
      [0.05, 0.19, 0.03],
    ],
  },
]

const BUTTERFLIES = ['butterfly', 'monarch butterfly'] as const
const CREATURES = [...BUTTERFLIES, 'robin'] as const

/** Metres across a sprig, as made here and as Etch's are stretched to. */
const WIDE = 0.26
/** Sprigs nearer the camera than this many metres are drawn in full. */
const NEAR = 6
/** The leaves are moved this often, in seconds. */
const STEP = 1 / 45

/** Every model the hedge asks Etch for, at both the detail a quick device gets and a slow one's. */
export const hedgeUrls = () => [
  ...KINDS.flatMap(({ etch: [name, variant] }) => ['tiny', 'speck'].map(detail => etchModelUrl(name, variant, detail))),
  ...CREATURES.map(name => etchModelUrl(name)),
  etchCanopyUrl(CANOPY),
  etchCanopyUrl(CANOPY, true),
]

export type Hedge = {
  readonly live: (seconds: number) => void
}

function skyward(normals: Float32Array): Float32Array {
  const out = new Float32Array(normals.length)
  for (let i = 0; i < normals.length; i += 3) out.set(skylit(normals[i]!, normals[i + 1]!, normals[i + 2]!), i)
  return out
}

/** A few of the colours a sprig is painted in, for the far leaves that take its place. */
function coloursOf({ colours }: MeshData): Colour[] {
  const vertices = colours.length / 4
  return [0.1, 0.3, 0.5].map(share => {
    const at = Math.floor(vertices * share) * 4
    return [colours[at]!, colours[at + 1]!, colours[at + 2]!]
  })
}

/** Etch's sprig, stretched to the size the hedge is planted for, or null when there is none to be had. */
async function fromEtch({ etch: [name, variant], across = WIDE }: Kind): Promise<MeshData | null> {
  try {
    const found = await fetch(new URL(etchModelUrl(name, variant, lowSpec() ? 'speck' : 'tiny'), document.baseURI))
    if (!found.ok) return null
    const mesh = readGlb(await found.arrayBuffer())
    let wide = 0
    for (let i = 0; i < mesh.positions.length; i += 3) wide = Math.max(wide, Math.abs(mesh.positions[i]!), Math.abs(mesh.positions[i + 2]!))
    return {
      ...mesh,
      positions: mesh.positions.map(v => (v * (across / 2)) / wide),
      // Lit as the far leaves are, mostly from the sky, so the change from one to the other does not show.
      normals: skyward(mesh.normals),
      // A little brighter than made, as in a hedge they shade one another.
      colours: mesh.colours.map((c, i) => (i % 4 === 3 ? c : Math.min(1, c * 1.5))),
    }
  } catch {
    return null // no Etch, or a file that will not read: the bunches made here are a good hedge by themselves
  }
}

/** The leaves the body's own texture is heaped from: the green sprigs. */
const CANOPY = ['hedge leaves', 'hedge leaves:broad', 'hedge leaves:willow']

async function picture(url: string) {
  const found = await fetch(new URL(url, document.baseURI))
  if (!found.ok) throw new Error(`No picture at ${url}.`)
  return readPicture(await found.blob())
}

/** Etch's foliage texture, or null when there is none to be had: the body is then plain dark green, as under deep leaves. */
async function skinFromEtch(): Promise<Skin | null> {
  try {
    // One after the other: Etch makes both maps for the first, and has the second ready.
    const colour = await picture(etchCanopyUrl(CANOPY))
    return { colour, relief: await picture(etchCanopyUrl(CANOPY, true)) }
  } catch {
    return null
  }
}

export function plantHedge(scene: BlockScene, grid: Level['grid']): Hedge {
  const side = grid.length
  // Cells run east and north from the low corner, as `toWorld` puts them.
  const walls: Walls = (column, row) =>
    column >= 0 && row >= 0 && column < side && row < side && !isOpen(grid, { x: column, y: side - 1 - row })
  const origin = -side / 2
  const shape = body(walls, side, origin)
  const solid = scene.surface(shape)
  void skinFromEtch().then(skin => {
    if (skin && !solid.entity.isDestroyed) solid.dress(textured(shape), skin)
  })

  const all = sprigs(walls, side, origin)
  const pick = random(side * 331 + all.length)
  const planted: Sprig[][] = KINDS.map(() => [])
  for (const sprig of all) {
    let share = pick() * 100
    // Kinds grow in patches rather than one of each all over.
    const patch = Math.sin(sprig.x * 1.9) + Math.cos(sprig.z * 1.6)
    const kind = KINDS.findIndex(each => (share -= each.share) < 0)
    planted[patch > 1.1 && kind < 3 ? 2 : kind]!.push(sprig)
  }

  const swaying = KINDS.map((kind, n) => {
    const places = planted[n]!
    if (!places.length) return null
    const matrices = stand(places, new Float32Array(places.length * 16), 0)
    let drawn: Scatter | null = null
    // Drawn once, when it is known what with: taking sprigs away to put others in their place upsets the renderer.
    void fromEtch(kind).then(mesh => {
      // The level may have been left while it loaded.
      if (solid.entity.isDestroyed) return
      const near = mesh ?? bunch(20, kind.across ?? WIDE, kind.colours, n + 1)
      // Far off, a few broad leaves in the same colours.
      const far = bunch(9, (kind.across ?? WIDE) * 1.2, mesh ? coloursOf(mesh) : kind.colours, n + 11)
      drawn = scene.scatter(near, matrices, { far, beyond: NEAR })
    })
    return { places, matrices, moved: () => drawn?.moved() }
  }).filter(each => each !== null)

  const creature = random(side * 17 + 5)
  const perches: (readonly [number, number])[] = []
  for (let column = 0; column < side; column += 1) {
    for (let row = 0; row < side; row += 1) if (walls(column, row)) perches.push([origin + column + 0.5, origin + row + 0.5])
  }
  const somewhere = () => perches[Math.floor(creature() * perches.length)]!
  const fliers = Array.from({ length: Math.min(6, Math.floor(side / 2)) }, (_, n) => {
    const [x, z] = somewhere()
    const block = scene.model(etchModelUrl(BUTTERFLIES[n % 2]!), {
      scale: 2,
      instead: on => {
        for (const wing of [-1, 1])
          scene.add('ball', { colour: n % 2 ? '#f57c00' : '#fff176', at: [wing * 0.035, 0, 0], size: [0.07, 0.008, 0.05], on })
      },
    })
    return { block, x, z, phase: creature() * 10 }
  })
  const robins = Array.from({ length: Math.min(perches.length, 3, Math.ceil(side / 5)) }, () => {
    const [x, z] = somewhere()
    const block = scene.model(etchModelUrl('robin'), {
      scale: 1.9,
      // Each hops in its own time, so each needs its own moves.
      unique: true,
      instead: on => {
        scene.add('ball', { colour: '#6d4c41', at: [0, 0.07, 0], size: [0.11, 0.11, 0.15], on })
        scene.add('ball', { colour: '#d84315', at: [0, 0.065, 0.045], size: [0.08, 0.08, 0.07], on })
      },
    })
    return { block, x, z, phase: creature() * 10 }
  })

  let seconds = 0
  let due = 0
  let turn = 0
  const creatures = () => {
    for (const { block, x, z, phase } of fliers) {
      const t = seconds * 0.45 + phase
      const [dx, dz] = [Math.sin(t) * 0.8 + Math.sin(t * 2.3) * 0.2, Math.cos(t * 0.8) * 0.8]
      block.place(x + dx, tallness(x, z) + 0.2 + 0.12 * Math.sin(t * 3.1), z + dz)
      block.turn((Math.atan2(Math.cos(t), -Math.sin(t * 0.8)) * 180) / Math.PI, 0, Math.sin(seconds * 17 + phase) * 25)
    }
    for (const { block, x, z, phase } of robins) {
      // Still a while, then a short hop and a turn about.
      const beat = (seconds + phase) % 3
      const hop = beat < 0.4 ? Math.sin((beat / 0.4) * Math.PI) : 0
      block.place(x, tallness(x, z) - 0.02 + hop * 0.12, z)
      block.turn(Math.floor((seconds + phase) / 3) * 137 + phase * 40)
      block.pose('hop', Math.min(1, beat / 0.4))
    }
  }
  creatures()

  return {
    live: dt => {
      seconds += dt
      creatures()
      due -= dt
      if (due > 0) return
      due = STEP
      if (!swaying.length) return
      // One kind at a turn, which spreads the work: a big maze has some thousands of sprigs.
      const { places, matrices, moved } = swaying[(turn = (turn + 1) % swaying.length)]!
      stand(places, matrices, seconds)
      moved()
    },
  }
}
