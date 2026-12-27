// Shared client and physics-derivation helpers for `strata-taxonomy` concept-level world facts.
// Keeps a curated fallback catalogue so interactive games remain playable even when Taxonomy is unreachable.
import type { FallbackToneKind } from 'strata-react/game'

export type WorldPart = {
  readonly concept_id: number
  readonly name: string
  readonly role: string
  readonly count: number | null
}

export type WorldFacts = {
  readonly variant: string
  readonly measure: 'h' | 'l' | 'd' | null
  readonly size_m: number | null
  readonly mass_kg: number | null
  readonly shape_hint: 'sphere' | 'box' | 'hull' | 'compound' | null
  readonly restitution: number | null
  readonly friction: number | null
  readonly typical_materials: readonly string[]
  readonly usual_colours?: readonly string[]
  readonly affordances: readonly string[]
  readonly wear_slot?: 'head' | 'eyes' | 'neck' | 'body' | 'hands' | 'feet' | null
  readonly actions?: readonly string[]
  readonly material_family?: string | null
  readonly density_kg_m3?: number | null
  readonly sound_actions: Readonly<Record<string, string>>
  readonly parts: readonly WorldPart[]
  readonly basis: string
  readonly source: string
}

export type WorldConcept = {
  readonly id: number
  readonly name: string
  readonly heading: string
  readonly category: string
  readonly description: string
  readonly pronunciation: string | null
  readonly world: WorldFacts | null
}

export type DerivedBodySpec = {
  readonly shape: 'circle' | 'box'
  readonly width: number
  readonly height: number
  readonly radius: number
  readonly mass: number
  readonly isStatic: boolean
  readonly restitution: number
  readonly friction: number
}

export type SoundEvent = 'vocal' | 'impact' | 'move' | 'use' | 'ambient'

const DEFAULT_FALLBACK_TONE: Record<SoundEvent, FallbackToneKind> = {
  vocal: 'chime',
  impact: 'bounce',
  move: 'wiggle',
  use: 'pop',
  ambient: 'chime',
}

function makeFacts(
  partial: Pick<WorldFacts, 'measure' | 'size_m' | 'mass_kg' | 'affordances' | 'sound_actions'> &
    Partial<
      Omit<WorldFacts, 'variant' | 'parts' | 'basis' | 'source' | 'measure' | 'size_m' | 'mass_kg' | 'affordances' | 'sound_actions'>
    >,
): WorldFacts {
  return {
    variant: '',
    measure: partial.measure,
    size_m: partial.size_m,
    mass_kg: partial.mass_kg,
    shape_hint: partial.shape_hint ?? null,
    restitution: partial.restitution ?? null,
    friction: partial.friction ?? null,
    typical_materials: partial.typical_materials ?? [],
    usual_colours: partial.usual_colours ?? [],
    affordances: partial.affordances,
    wear_slot: partial.wear_slot ?? null,
    actions: partial.actions ?? [],
    material_family: partial.material_family ?? null,
    density_kg_m3: partial.density_kg_m3 ?? null,
    sound_actions: partial.sound_actions,
    parts: [],
    basis: 'typical',
    source: 'built-in fallback',
  }
}

/** Built-in fallback world concepts used immediately and merged underneath live Taxonomy records. */
export const BUILTIN_WORLD_CONCEPTS: readonly WorldConcept[] = [
  {
    id: -1,
    name: 'mouse',
    heading: 'mouse',
    category: 'animals',
    description: 'A tiny furry rodent with a long tail.',
    pronunciation: '/maʊs/',
    world: makeFacts({
      measure: 'l',
      size_m: 0.09,
      mass_kg: 0.02,
      typical_materials: ['fur'],
      affordances: ['living'],
      sound_actions: { vocal: 'squeak' },
    }),
  },
  {
    id: -2,
    name: 'frog',
    heading: 'frog',
    category: 'animals',
    description: 'A small amphibian that jumps and lives near water.',
    pronunciation: '/frɒɡ/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.08,
      mass_kg: 0.05,
      restitution: 0.45,
      affordances: ['living', 'holdable'],
      actions: ['walk', 'jump', 'swim', 'dance', 'sleep', 'sit', 'eat', 'drop', 'wear'],
      sound_actions: { vocal: 'croak', move: 'jump' },
    }),
  },
  {
    id: -3,
    name: 'duck',
    heading: 'duck',
    category: 'animals',
    description: 'A water bird with a flat bill and webbed feet.',
    pronunciation: '/dʌk/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.45,
      mass_kg: 2.5,
      affordances: ['living', 'holdable'],
      actions: ['walk', 'jump', 'swim', 'fly', 'dance', 'sleep', 'sit', 'eat', 'drop', 'wear'],
      sound_actions: { vocal: 'quack', move: 'flap' },
    }),
  },
  {
    id: -4,
    name: 'cat',
    heading: 'cat',
    category: 'animals',
    description: 'A small soft-furred domestic animal.',
    pronunciation: '/kæt/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.35,
      mass_kg: 4.5,
      typical_materials: ['fur'],
      affordances: ['living', 'holdable'],
      actions: ['walk', 'jump', 'dance', 'sleep', 'sit', 'eat', 'drop', 'wear'],
      sound_actions: { vocal: 'meow', move: 'walk' },
    }),
  },
  {
    id: -5,
    name: 'dog',
    heading: 'dog',
    category: 'animals',
    description: 'A friendly domestic animal with four legs.',
    pronunciation: '/dɒɡ/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.6,
      mass_kg: 25,
      typical_materials: ['fur'],
      affordances: ['living'],
      sound_actions: { vocal: 'bark' },
    }),
  },
  {
    id: -6,
    name: 'pig',
    heading: 'pig',
    category: 'animals',
    description: 'A stout farm animal with a flat snout.',
    pronunciation: '/pɪɡ/',
    world: makeFacts({ measure: 'h', size_m: 0.75, mass_kg: 100, affordances: ['living'], sound_actions: { vocal: 'oink' } }),
  },
  {
    id: -7,
    name: 'sheep',
    heading: 'sheep',
    category: 'animals',
    description: 'A woolly farm animal.',
    pronunciation: '/ʃiːp/',
    world: makeFacts({
      measure: 'h',
      size_m: 1.0,
      mass_kg: 70,
      typical_materials: ['wool'],
      affordances: ['living'],
      sound_actions: { vocal: 'bleat' },
    }),
  },
  {
    id: -8,
    name: 'cow',
    heading: 'cow',
    category: 'animals',
    description: 'A large farm animal that gives milk.',
    pronunciation: '/kaʊ/',
    world: makeFacts({ measure: 'h', size_m: 1.5, mass_kg: 600, affordances: ['living'], sound_actions: { vocal: 'moo' } }),
  },
  {
    id: -9,
    name: 'lion',
    heading: 'lion',
    category: 'animals',
    description: 'A big wild cat with a loud roar.',
    pronunciation: '/ˈlaɪən/',
    world: makeFacts({ measure: 'h', size_m: 1.2, mass_kg: 190, affordances: ['living'], sound_actions: { vocal: 'roar' } }),
  },
  {
    id: -10,
    name: 'bear',
    heading: 'bear',
    category: 'animals',
    description: 'A large heavy mammal with thick fur.',
    pronunciation: '/beə/',
    world: makeFacts({
      measure: 'h',
      size_m: 1.5,
      mass_kg: 130,
      typical_materials: ['fur'],
      affordances: ['living'],
      actions: ['walk', 'jump', 'dance', 'sleep', 'sit', 'eat', 'drop', 'wear', 'ride'],
      sound_actions: { vocal: 'growl', move: 'walk' },
    }),
  },
  {
    id: -11,
    name: 'elephant',
    heading: 'elephant',
    category: 'animals',
    description: 'The largest land animal, with a long trunk.',
    pronunciation: '/ˈelɪfənt/',
    world: makeFacts({
      measure: 'h',
      size_m: 3.0,
      mass_kg: 5000,
      affordances: ['living', 'rideable'],
      actions: ['walk', 'dance', 'sleep', 'sit', 'eat', 'drop', 'wear'],
      sound_actions: { vocal: 'call', move: 'thud' },
    }),
  },
  {
    id: -12,
    name: 'apple',
    heading: 'apple',
    category: 'food',
    description: 'A crisp round fruit that grows on trees.',
    pronunciation: '/ˈæpəl/',
    world: makeFacts({
      measure: 'd',
      size_m: 0.08,
      mass_kg: 0.18,
      shape_hint: 'sphere',
      restitution: 0.35,
      affordances: ['edible', 'holdable', 'rollable'],
      sound_actions: { impact: 'pop', use: 'crunch' },
    }),
  },
  {
    id: -13,
    name: 'banana',
    heading: 'banana',
    category: 'food',
    description: 'A long curved yellow fruit.',
    pronunciation: '/bəˈnɑːnə/',
    world: makeFacts({ measure: 'l', size_m: 0.18, mass_kg: 0.12, affordances: ['edible'], sound_actions: { impact: 'pop' } }),
  },
  {
    id: -14,
    name: 'watermelon',
    heading: 'watermelon',
    category: 'food',
    description: 'A large heavy green melon with red flesh inside.',
    pronunciation: '/ˈwɔːtəˌmelən/',
    world: makeFacts({
      measure: 'd',
      size_m: 0.3,
      mass_kg: 6.0,
      shape_hint: 'sphere',
      restitution: 0.25,
      affordances: ['edible', 'rollable'],
      sound_actions: { impact: 'bounce' },
    }),
  },
  {
    id: -15,
    name: 'ball',
    heading: 'ball',
    category: 'toys',
    description: 'A round bouncy toy you can roll or throw.',
    pronunciation: '/bɔːl/',
    world: makeFacts({
      measure: 'd',
      size_m: 0.22,
      mass_kg: 0.45,
      shape_hint: 'sphere',
      restitution: 0.82,
      friction: 0.35,
      typical_materials: ['rubber'],
      affordances: ['rollable'],
      sound_actions: { impact: 'bounce' },
    }),
  },
  {
    id: -16,
    name: 'balloon',
    heading: 'balloon',
    category: 'toys',
    description: 'A very light air-filled bag that floats and drifts slowly.',
    pronunciation: '/bəˈluːn/',
    world: makeFacts({
      measure: 'd',
      size_m: 0.3,
      mass_kg: 0.01,
      shape_hint: 'sphere',
      restitution: 0.9,
      typical_materials: ['rubber'],
      affordances: ['holdable', 'rollable'],
      sound_actions: { impact: 'pop' },
    }),
  },
  {
    id: -17,
    name: 'feather',
    heading: 'feather',
    category: 'nature',
    description: 'A very light soft plume from a bird.',
    pronunciation: '/ˈfeðə/',
    world: makeFacts({
      measure: 'l',
      size_m: 0.25,
      mass_kg: 0.005,
      restitution: 0.05,
      friction: 0.8,
      affordances: [],
      sound_actions: { move: 'wiggle' },
    }),
  },
  {
    id: -18,
    name: 'table',
    heading: 'table',
    category: 'furniture',
    description: 'A flat top held up by legs for putting things on.',
    pronunciation: '/ˈteɪbəl/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.75,
      mass_kg: 0,
      shape_hint: 'box',
      friction: 0.7,
      typical_materials: ['wood'],
      affordances: ['support_surface', 'immovable'],
      sound_actions: { impact: 'bounce' },
    }),
  },
  {
    id: -19,
    name: 'chair',
    heading: 'chair',
    category: 'furniture',
    description: 'A seat with a back and four legs.',
    pronunciation: '/tʃeə/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.9,
      mass_kg: 6.0,
      shape_hint: 'box',
      typical_materials: ['wood'],
      affordances: ['support_surface'],
      sound_actions: { impact: 'break' },
    }),
  },
  {
    id: -20,
    name: 'box',
    heading: 'box',
    category: 'furniture',
    description: 'A hollow container with sides and a bottom.',
    pronunciation: '/bɒks/',
    world: makeFacts({
      measure: 'l',
      size_m: 0.5,
      mass_kg: 1.5,
      shape_hint: 'box',
      typical_materials: ['cardboard'],
      affordances: ['container', 'openable'],
      sound_actions: { impact: 'pop' },
    }),
  },
  {
    id: -21,
    name: 'pencil',
    heading: 'pencil',
    category: 'toys',
    description: 'A thin wooden stick used for drawing and writing.',
    pronunciation: '/ˈpensəl/',
    world: makeFacts({
      measure: 'l',
      size_m: 0.18,
      mass_kg: 0.02,
      shape_hint: 'box',
      typical_materials: ['wood', 'graphite'],
      affordances: ['tool'],
      sound_actions: { impact: 'pop' },
    }),
  },
  {
    id: -22,
    name: 'book',
    heading: 'book',
    category: 'toys',
    description: 'Pages bound inside a cover for reading.',
    pronunciation: '/bʊk/',
    world: makeFacts({
      measure: 'l',
      size_m: 0.25,
      mass_kg: 0.5,
      shape_hint: 'box',
      friction: 0.75,
      typical_materials: ['paper'],
      affordances: ['openable', 'support_surface'],
      sound_actions: { impact: 'bounce' },
    }),
  },
  {
    id: -23,
    name: 'car',
    heading: 'car',
    category: 'vehicles',
    description: 'A wheeled vehicle for travelling on roads.',
    pronunciation: '/kɑː/',
    world: makeFacts({
      measure: 'l',
      size_m: 4.2,
      mass_kg: 1400,
      shape_hint: 'box',
      restitution: 0.15,
      typical_materials: ['metal', 'glass'],
      affordances: ['rideable', 'rollable'],
      sound_actions: { use: 'beep' },
    }),
  },
  {
    id: -24,
    name: 'bicycle',
    heading: 'bicycle',
    category: 'vehicles',
    description: 'A two-wheeled vehicle moved by pedals.',
    pronunciation: '/ˈbaɪsɪkəl/',
    world: makeFacts({
      measure: 'l',
      size_m: 1.05,
      mass_kg: 15,
      shape_hint: 'box',
      typical_materials: ['metal', 'rubber'],
      affordances: ['rideable', 'rollable'],
      sound_actions: { use: 'bell' },
    }),
  },
  {
    id: -25,
    name: 'robot',
    heading: 'robot',
    category: 'toys',
    description: 'A mechanical character that moves and beeps.',
    pronunciation: '/ˈrəʊbɒt/',
    world: makeFacts({
      measure: 'h',
      size_m: 1.2,
      mass_kg: 18,
      typical_materials: ['metal'],
      affordances: [],
      actions: ['walk', 'jump', 'dance', 'sleep', 'sit', 'sing', 'drop', 'wear', 'ride'],
      sound_actions: { vocal: 'beep', move: 'whir', impact: 'thud' },
    }),
  },
  {
    id: -26,
    name: 'pirate',
    heading: 'pirate',
    category: 'people',
    description: 'A cheeky sea adventurer with a hat and eye patch.',
    pronunciation: '/ˈpaɪərət/',
    world: makeFacts({
      measure: 'h',
      size_m: 1.75,
      mass_kg: 75,
      affordances: ['living'],
      actions: ['walk', 'jump', 'dance', 'sleep', 'sit', 'sing', 'eat', 'drop', 'wear', 'ride'],
      sound_actions: { vocal: 'laugh', move: 'walk' },
    }),
  },
  {
    id: -27,
    name: 'queen',
    heading: 'queen',
    category: 'people',
    description: 'A royal ruler wearing a crown.',
    pronunciation: '/kwiːn/',
    world: makeFacts({
      measure: 'h',
      size_m: 1.65,
      mass_kg: 60,
      affordances: ['living'],
      actions: ['walk', 'jump', 'dance', 'sleep', 'sit', 'sing', 'eat', 'drop', 'wear', 'ride'],
      sound_actions: { vocal: 'sing', move: 'walk' },
    }),
  },
  {
    id: -28,
    name: 'top hat',
    heading: 'top hat',
    category: 'clothing',
    description: 'A tall smart hat worn on the head.',
    pronunciation: '/tɒp hæt/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.18,
      mass_kg: 0.15,
      typical_materials: ['fabric'],
      affordances: ['wearable', 'holdable'],
      wear_slot: 'head',
      sound_actions: { impact: 'thud' },
    }),
  },
  {
    id: -29,
    name: 'crown',
    heading: 'crown',
    category: 'clothing',
    description: 'A shiny golden headpiece worn by royalty.',
    pronunciation: '/kraʊn/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.18,
      mass_kg: 0.5,
      typical_materials: ['metal'],
      usual_colours: ['gold', 'silver'],
      affordances: ['wearable', 'holdable'],
      wear_slot: 'head',
      sound_actions: { impact: 'clink' },
    }),
  },
  {
    id: -30,
    name: 'glasses',
    heading: 'glasses',
    category: 'clothing',
    description: 'A pair of lenses worn over the eyes.',
    pronunciation: '/ˈɡlɑːsɪz/',
    world: makeFacts({
      measure: 'l',
      size_m: 0.14,
      mass_kg: 0.03,
      typical_materials: ['glass', 'plastic'],
      affordances: ['wearable', 'holdable'],
      wear_slot: 'eyes',
      sound_actions: { impact: 'clink' },
    }),
  },
  {
    id: -31,
    name: 'umbrella',
    heading: 'umbrella',
    category: 'clothing',
    description: 'A folding canopy held over the head in the rain.',
    pronunciation: '/ʌmˈbrelə/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.9,
      mass_kg: 0.4,
      typical_materials: ['fabric', 'metal'],
      affordances: ['holdable', 'openable', 'tool'],
      wear_slot: 'hands',
      sound_actions: { use: 'open', impact: 'thud' },
    }),
  },
  {
    id: -32,
    name: 'shortcake',
    heading: 'shortcake',
    category: 'food',
    description: 'A sweet layered cake with strawberries and cream.',
    pronunciation: '/ˈʃɔːtkeɪk/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.15,
      mass_kg: 0.15,
      affordances: ['edible', 'holdable'],
      sound_actions: { impact: 'squish', use: 'chew' },
    }),
  },
  {
    id: -33,
    name: 'drum',
    heading: 'drum',
    category: 'toys and music',
    description: 'A round musical instrument you tap with sticks.',
    pronunciation: '/drʌm/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.45,
      mass_kg: 6.0,
      typical_materials: ['wood', 'leather'],
      affordances: ['holdable', 'tool'],
      sound_actions: { use: 'drum', impact: 'drum' },
    }),
  },
  {
    id: -34,
    name: 'fox',
    heading: 'fox',
    category: 'animals',
    description: 'A clever red-furred woodland animal with a bushy tail.',
    pronunciation: '/fɒks/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.7,
      mass_kg: 7.0,
      typical_materials: ['fur'],
      affordances: ['living'],
      actions: ['walk', 'jump', 'dance', 'sleep', 'sit', 'sing', 'eat', 'drop', 'wear'],
      sound_actions: { vocal: 'bark', move: 'walk' },
    }),
  },
  {
    id: -35,
    name: 'penguin',
    heading: 'penguin',
    category: 'animals',
    description: 'A black-and-white seabird that waddles and swims.',
    pronunciation: '/ˈpeŋɡwɪn/',
    world: makeFacts({
      measure: 'h',
      size_m: 0.7,
      mass_kg: 12.0,
      affordances: ['living'],
      actions: ['walk', 'jump', 'swim', 'dance', 'sleep', 'sit', 'sing', 'eat', 'drop', 'wear'],
      sound_actions: { vocal: 'honk', move: 'walk' },
    }),
  },
  {
    id: -36,
    name: 'dragon',
    heading: 'dragon',
    category: 'animals',
    description: 'A big scaly storybook creature with wings and a long tail.',
    pronunciation: '/ˈdræɡən/',
    world: makeFacts({
      measure: 'h',
      size_m: 2.2,
      mass_kg: 450,
      affordances: ['living', 'rideable'],
      actions: ['walk', 'jump', 'fly', 'dance', 'sleep', 'sit', 'sing', 'eat', 'drop', 'wear'],
      sound_actions: { vocal: 'roar', move: 'walk' },
    }),
  },
]

const catalogCache = new Map<string, Promise<readonly WorldConcept[]>>()

export function clearWorldCatalogCache(): void {
  catalogCache.clear()
}

function mergeWithBuiltins(live: readonly WorldConcept[]): readonly WorldConcept[] {
  const byName = new Map<string, WorldConcept>()
  for (const item of BUILTIN_WORLD_CONCEPTS) {
    byName.set(item.name.toLowerCase(), item)
  }
  for (const item of live) {
    if (!item.name) continue
    const key = item.name.toLowerCase()
    const fallback = byName.get(key)
    if (fallback && !item.world) {
      byName.set(key, {
        ...item,
        description: item.description || fallback.description,
        pronunciation: item.pronunciation ?? fallback.pronunciation,
        category: item.category || fallback.category,
        world: fallback.world,
      })
    } else if (item.world) {
      byName.set(key, {
        ...item,
        category: item.category || fallback?.category || 'other',
        description: item.description || fallback?.description || '',
        pronunciation: item.pronunciation ?? fallback?.pronunciation ?? null,
      })
    }
  }
  return [...byName.values()]
}

/** Loads live concepts from `/api/taxonomy/v1/concepts`, merging onto built-in fallback facts on error or missing rows. */
export function loadWorldCatalog(taxonomyBaseUrl: string): Promise<readonly WorldConcept[]> {
  const key = taxonomyBaseUrl.replace(/\/$/, '')
  const cached = catalogCache.get(key)
  if (cached) return cached
  const task = (async (): Promise<readonly WorldConcept[]> => {
    try {
      const response = await fetch(`${key}/v1/concepts`)
      if (!response.ok) {
        catalogCache.delete(key)
        return BUILTIN_WORLD_CONCEPTS
      }
      const data = (await response.json()) as { concepts?: WorldConcept[] }
      if (!Array.isArray(data.concepts)) {
        catalogCache.delete(key)
        return BUILTIN_WORLD_CONCEPTS
      }
      return mergeWithBuiltins(data.concepts)
    } catch {
      catalogCache.delete(key)
      return BUILTIN_WORLD_CONCEPTS
    }
  })()
  catalogCache.set(key, task)
  return task
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** Converts concept-level world facts into safe Rapier 2D body dimensions, mass, and material parameters. */
export function computeBodySpec(concept: WorldConcept, scaleMode: 'toybox' | 'real'): DerivedBodySpec {
  const w = concept.world
  const isStatic = w?.mass_kg === 0 || Boolean(w?.affordances.includes('immovable'))
  const rawSize = w?.size_m ?? 0.5
  const isRound = w?.shape_hint === 'sphere' || w?.measure === 'd'
  const size =
    scaleMode === 'real' ? clamp(rawSize, 0.22, 2.6) : clamp(0.45 + Math.log10(Math.max(0.05, rawSize) * 10 + 1) * 0.36, 0.42, 1.15)
  const rawMass = w?.mass_kg
  const mass = isStatic
    ? 0
    : rawMass !== null && rawMass !== undefined && rawMass > 0
      ? clamp(rawMass, 0.08, 40)
      : Math.max(0.3, size * size * 2)
  const restitution = w?.restitution ?? (isRound ? 0.72 : 0.22)
  const friction = w?.friction ?? (isRound ? 0.35 : 0.58)
  if (isRound) {
    return { shape: 'circle', width: size, height: size, radius: size / 2, mass, isStatic, restitution, friction }
  }
  const width = concept.name === 'table' ? size * 1.65 : concept.name === 'pencil' ? size * 1.2 : size
  const height = concept.name === 'pencil' ? Math.max(0.18, size * 0.28) : size
  return { shape: 'box', width, height, radius: Math.min(width, height) / 2, mass, isStatic, restitution, friction }
}

/** Picks the canonical Etch sound action and WebAudio fallback tone for a concept event. */
export function soundActionFor(concept: WorldConcept, event: SoundEvent): { action: string; fallback: FallbackToneKind } {
  const actions = concept.world?.sound_actions ?? {}
  const chosen = actions[event] ?? actions.vocal ?? actions.impact ?? actions.use ?? actions.move ?? DEFAULT_FALLBACK_TONE[event]
  const fallback: FallbackToneKind =
    chosen === 'bounce' ||
    chosen === 'merge' ||
    chosen === 'pop' ||
    chosen === 'chime' ||
    chosen === 'drop' ||
    chosen === 'wiggle' ||
    chosen === 'celebrate'
      ? chosen
      : DEFAULT_FALLBACK_TONE[event]
  return { action: chosen, fallback }
}

/** Formats mass for the World Inspector using plain British English wording. */
export function formatMass(massKg: number | null | undefined): string {
  if (massKg === null || massKg === undefined) return 'Unknown'
  if (massKg === 0) return 'Fixed (immovable)'
  if (massKg < 1) return `${Math.round(massKg * 1000)} g`
  return `${Number(massKg.toFixed(1))} kg`
}

/** Formats real-world size for the World Inspector. */
export function formatSize(world: WorldFacts | null | undefined): string {
  if (!world || world.size_m === null) return 'Unknown'
  const label = world.measure === 'h' ? 'tall' : world.measure === 'd' ? 'across' : 'long'
  if (world.size_m < 1) return `${Math.round(world.size_m * 100)} cm ${label}`
  return `${Number(world.size_m.toFixed(2))} m ${label}`
}
