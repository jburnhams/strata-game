// The colours and woods that the cargo and the vans come in, so that one job does not look like the last. Nobody picks:
// a job always looks the same, and two alike in it usually do not. The part names are those of strata-etch's `freight` pack,
// which refuses a part a model does not have. A wood is a colour over the model's own grain.
import type { Job, Piece } from './rules'

/** A colour for each part that is not as made. */
export type Finish = Readonly<Record<string, string>>

const [OAK, WALNUT, MAHOGANY, PINE] = ['#c08f55', '#7a4c33', '#96432f', '#dcb67c']

const cloth = (upholstery: string, pillow: string, piping: string): Finish => ({ upholstery, pillow, piping })
const SEATS = [cloth('#b5566a', '#f0c9a4', '#8c3b50'), cloth('#33589c', '#f3dcc0', '#22407a')]
const trunk = [{ panel: '#2f6b52' }, { panel: '#b8642a' }]

/** The other finishes each thing comes in, besides as it was made. */
export const FINISHES: Readonly<Record<string, readonly Finish[]>> = {
  piano: [{ lacquer: '#f1ece0' }, { lacquer: MAHOGANY }],
  'chaise-sofa': [cloth('#2b8a8c', '#ef9a5a', '#1d686b'), cloth('#d99a2b', '#2f7f86', '#b87a1a')],
  'corner-desk': [
    { oak: WALNUT, paint: '#33589c' },
    { oak: MAHOGANY, paint: '#d9a23a' },
  ],
  'corner-counter': [
    { oak: WALNUT, paint: '#a8413c' },
    { oak: PINE, paint: '#5b7a3a' },
  ],
  'curly-seat': SEATS,
  'stage-plane': [
    { paint: '#2f6fb0', canvas: '#f3e6cd' },
    { paint: '#3f8a4a', canvas: '#f2d27a' },
  ],
  canoe: [{ paint: '#b0413e' }, { paint: '#2f6fb0' }],
  bench: [
    { upholstery: '#2f6b52', piping: '#1f4a39', walnut: OAK },
    { upholstery: '#8a5a3c', piping: '#5f3a26', walnut: MAHOGANY },
  ],
  'corner-seat': SEATS,
  'corner-seat-b': SEATS,
  'long-bench': [
    { oak: WALNUT, paint: '#2b3036' },
    { oak: PINE, paint: '#33589c' },
  ],
  sofa: [cloth('#b0413e', '#f3dcc0', '#86302e'), cloth('#6a5aa8', '#f0b83e', '#4d3f80')],
  crate: [{ pine: OAK }, { pine: MAHOGANY }],
  'tea-chest': [
    { ply: OAK, stencil: '#8f2f3f' },
    { ply: PINE, stencil: '#33589c' },
  ],
  harp: [
    { walnut: PINE, cushion: '#8f2f3f' },
    { walnut: MAHOGANY, cushion: '#2f6b52' },
  ],
  'bread-trolley': [
    { grip: '#2f6fb0', cloth: '#f2d27a' },
    { grip: '#3f8a4a', cloth: '#f6b9c4' },
  ],
  wardrobe: [{ paint: '#e9dcc0' }, { paint: '#a8413c' }],
  'rolled-rug': [
    { rug: '#2f6b8a', 'rug-border': '#7a2740' },
    { rug: '#5b7a3a', 'rug-border': '#8a4a2c' },
  ],
  'trunk-mask': trunk,
  'trunk-drum': [{ panel: '#9c2f4a' }, { panel: '#b8642a' }],
  'trunk-crown': trunk,
}

const van = (paint: string, stripe: string): Finish => ({ paint, cream: '#f5ead2', stripe })
/** The vans in the depot's other colours. */
export const LIVERIES: readonly Finish[] = [van('#a8413c', '#f2c14e'), van('#33589c', '#ef8a4a')]

const EVERY = ['paint', 'cream', 'stripe']
/** Which of a livery's parts a piece of the van has; one not listed has none. */
const VAN_PARTS: readonly (readonly [RegExp, readonly string[]])[] = [
  [/^van-(cab-\d|shutter-\d|wall-far(-arch|-blanket)?)$/, EVERY],
  [/^van-wall$/, ['paint']],
  [/^van-wall-arch$/, ['paint', 'stripe']],
  [/^van-wheel$/, ['stripe']],
]

/** A livery as far as this piece can wear it. */
export function worn(stem: string, livery: Finish | null): Finish {
  const parts = livery && VAN_PARTS.find(([shape]) => shape.test(stem))?.[1]
  return parts ? Object.fromEntries(parts.map(part => [part, livery[part]!])) : {}
}

/** The same number for the same words, and a different one more often than not for others. */
const drawn = (words: string) => Array.from(words).reduce((sum, letter) => (Math.imul(sum, 31) + letter.charCodeAt(0)) >>> 0, 7)

/** One of these, or null for as made, the same each time the job is played. */
const one = (of: readonly Finish[], words: string): Finish | null => of[(drawn(words) % (of.length + 1)) - 1] ?? null

export const finishOf = (job: Job, piece: Piece): Finish | null => one(FINISHES[piece.cargo] ?? [], `${job.id} ${piece.id}`)
export const liveryOf = (job: Job): Finish | null => one(LIVERIES, job.id)
