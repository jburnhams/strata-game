import type { FallbackToneKind } from 'strata-react/game'
import type { WorldConcept } from '../world'

export type PackId = 'animals' | 'fruit'

export type TierDef = {
  readonly id: string
  readonly name: string
  readonly radius: number
  readonly score: number
  readonly action: string
  readonly fallback: FallbackToneKind
}

export type PackDef = {
  readonly id: PackId
  readonly title: string
  readonly summary: string
  readonly tiers: readonly TierDef[]
}

export const PACKS: Record<PackId, PackDef> = {
  animals: {
    id: 'animals',
    title: 'Animals',
    summary: 'From little mouse up to giant whale',
    tiers: [
      { id: 'mouse', name: 'Mouse', radius: 0.34, score: 2, action: 'squeak', fallback: 'bounce' },
      { id: 'frog', name: 'Frog', radius: 0.42, score: 4, action: 'croak', fallback: 'pop' },
      { id: 'duck', name: 'Duck', radius: 0.5, score: 8, action: 'quack', fallback: 'bounce' },
      { id: 'cat', name: 'Cat', radius: 0.59, score: 16, action: 'meow', fallback: 'chime' },
      { id: 'dog', name: 'Dog', radius: 0.69, score: 32, action: 'bark', fallback: 'bounce' },
      { id: 'pig', name: 'Pig', radius: 0.8, score: 64, action: 'oink', fallback: 'pop' },
      { id: 'sheep', name: 'Sheep', radius: 0.92, score: 128, action: 'bleat', fallback: 'chime' },
      { id: 'cow', name: 'Cow', radius: 1.05, score: 256, action: 'moo', fallback: 'merge' },
      { id: 'lion', name: 'Lion', radius: 1.2, score: 512, action: 'roar', fallback: 'merge' },
      { id: 'bear', name: 'Bear', radius: 1.37, score: 1024, action: 'growl', fallback: 'merge' },
      { id: 'elephant', name: 'Elephant', radius: 1.56, score: 2048, action: 'call', fallback: 'celebrate' },
      { id: 'whale', name: 'Whale', radius: 1.76, score: 4096, action: 'whale-song', fallback: 'celebrate' },
    ],
  },
  fruit: {
    id: 'fruit',
    title: 'Fruit',
    summary: 'From tiny cherry up to big watermelon',
    tiers: [
      { id: 'cherry', name: 'Cherry', radius: 0.34, score: 2, action: 'pop', fallback: 'pop' },
      { id: 'strawberry', name: 'Strawberry', radius: 0.43, score: 4, action: 'pop', fallback: 'bounce' },
      { id: 'grape', name: 'Grape', radius: 0.53, score: 8, action: 'bounce', fallback: 'bounce' },
      { id: 'lemon', name: 'Lemon', radius: 0.64, score: 16, action: 'chime', fallback: 'chime' },
      { id: 'pear', name: 'Pear', radius: 0.76, score: 32, action: 'pop', fallback: 'pop' },
      { id: 'peach', name: 'Peach', radius: 0.89, score: 64, action: 'bounce', fallback: 'bounce' },
      { id: 'apple', name: 'Apple', radius: 1.03, score: 128, action: 'chime', fallback: 'chime' },
      { id: 'coconut', name: 'Coconut', radius: 1.19, score: 256, action: 'bounce', fallback: 'merge' },
      { id: 'pineapple', name: 'Pineapple', radius: 1.37, score: 512, action: 'chime', fallback: 'merge' },
      { id: 'watermelon', name: 'Watermelon', radius: 1.56, score: 1024, action: 'cheer', fallback: 'celebrate' },
    ],
  },
}

export const PACK_LIST: readonly PackDef[] = [PACKS.animals, PACKS.fruit]
export const AVATAR_CHOICES: readonly string[] = ['fox', 'otter', 'owl', 'frog', 'cat', 'duck', 'bear', 'whale']

/** Overlays live `strata-taxonomy` canonical sound actions onto a BoingBox pack while preserving fallback defaults. */
export function resolvePackWithWorld(pack: PackDef, concepts: readonly WorldConcept[]): PackDef {
  if (concepts.length === 0) return pack
  const byName = new Map(concepts.map(c => [c.name.toLowerCase(), c]))
  return {
    ...pack,
    tiers: pack.tiers.map(tier => {
      const sounds = byName.get(tier.id.toLowerCase())?.world?.sound_actions
      const action = sounds?.vocal ?? sounds?.impact ?? tier.action
      return action === tier.action ? tier : { ...tier, action }
    }),
  }
}
