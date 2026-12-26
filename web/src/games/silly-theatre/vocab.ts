// Curated ~44-word starter vocabulary for The Silly Theatre.
// Every word maps cleanly onto a visible stage effect or a real `strata-taxonomy` / `strata-etch` concept.

export type WordKind = 'actor' | 'prop' | 'verb' | 'adjective' | 'adverb' | 'connector' | 'structure' | 'punctuation'
export type VerbTense = 'present' | 'past' | 'progressive'

export type WordDef = {
  readonly id: string
  readonly label: string
  readonly kind: WordKind
  /** Taxonomy / Etch concept name when the word denotes an entity on stage. */
  readonly concept?: string
  /** Verb forms shown on stage and when the player switches tense. */
  readonly forms?: Readonly<Record<VerbTense, string>>
  readonly mood?: 'happy' | 'sad' | 'angry' | 'surprised'
  readonly size?: 'big' | 'tiny'
  readonly colour?: 'red' | 'blue'
}

export const ACTORS: readonly WordDef[] = [
  { id: 'bear', label: 'bear', kind: 'actor', concept: 'bear' },
  { id: 'frog', label: 'frog', kind: 'actor', concept: 'frog' },
  { id: 'duck', label: 'duck', kind: 'actor', concept: 'duck' },
  { id: 'cat', label: 'cat', kind: 'actor', concept: 'cat' },
  { id: 'elephant', label: 'elephant', kind: 'actor', concept: 'elephant' },
  { id: 'robot', label: 'robot', kind: 'actor', concept: 'robot' },
  { id: 'pirate', label: 'pirate', kind: 'actor', concept: 'pirate' },
  { id: 'queen', label: 'queen', kind: 'actor', concept: 'queen' },
]

export const PROPS: readonly WordDef[] = [
  { id: 'hat', label: 'hat', kind: 'prop', concept: 'top hat' },
  { id: 'crown', label: 'crown', kind: 'prop', concept: 'crown' },
  { id: 'glasses', label: 'glasses', kind: 'prop', concept: 'glasses' },
  { id: 'umbrella', label: 'umbrella', kind: 'prop', concept: 'umbrella' },
  { id: 'cake', label: 'cake', kind: 'prop', concept: 'shortcake' },
  { id: 'apple', label: 'apple', kind: 'prop', concept: 'apple' },
  { id: 'balloon', label: 'balloon', kind: 'prop', concept: 'balloon' },
  { id: 'chair', label: 'chair', kind: 'prop', concept: 'chair' },
  { id: 'bicycle', label: 'bicycle', kind: 'prop', concept: 'bicycle' },
  { id: 'drum', label: 'drum', kind: 'prop', concept: 'drum' },
]

export const VERBS: readonly WordDef[] = [
  { id: 'walk', label: 'walks', kind: 'verb', forms: { present: 'walks', past: 'walked', progressive: 'is walking' } },
  { id: 'jump', label: 'jumps', kind: 'verb', forms: { present: 'jumps', past: 'jumped', progressive: 'is jumping' } },
  { id: 'dance', label: 'dances', kind: 'verb', forms: { present: 'dances', past: 'danced', progressive: 'is dancing' } },
  { id: 'sleep', label: 'sleeps', kind: 'verb', forms: { present: 'sleeps', past: 'slept', progressive: 'is sleeping' } },
  { id: 'sit', label: 'sits', kind: 'verb', forms: { present: 'sits', past: 'sat', progressive: 'is sitting' } },
  { id: 'sing', label: 'sings', kind: 'verb', forms: { present: 'sings', past: 'sang', progressive: 'is singing' } },
  { id: 'eat', label: 'eats', kind: 'verb', forms: { present: 'eats', past: 'ate', progressive: 'is eating' } },
  { id: 'wear', label: 'wears', kind: 'verb', forms: { present: 'wears', past: 'wore', progressive: 'is wearing' } },
  { id: 'ride', label: 'rides', kind: 'verb', forms: { present: 'rides', past: 'rode', progressive: 'is riding' } },
  { id: 'drop', label: 'drops', kind: 'verb', forms: { present: 'drops', past: 'dropped', progressive: 'is dropping' } },
]

export const ADJECTIVES: readonly WordDef[] = [
  { id: 'big', label: 'big', kind: 'adjective', size: 'big' },
  { id: 'tiny', label: 'tiny', kind: 'adjective', size: 'tiny' },
  { id: 'happy', label: 'happy', kind: 'adjective', mood: 'happy' },
  { id: 'sad', label: 'sad', kind: 'adjective', mood: 'sad' },
  { id: 'angry', label: 'angry', kind: 'adjective', mood: 'angry' },
  { id: 'surprised', label: 'surprised', kind: 'adjective', mood: 'surprised' },
  { id: 'red', label: 'red', kind: 'adjective', colour: 'red' },
  { id: 'blue', label: 'blue', kind: 'adjective', colour: 'blue' },
]

export const ADVERBS: readonly WordDef[] = [
  { id: 'slowly', label: 'slowly', kind: 'adverb' },
  { id: 'quickly', label: 'quickly', kind: 'adverb' },
  { id: 'loudly', label: 'loudly', kind: 'adverb' },
  { id: 'quietly', label: 'quietly', kind: 'adverb' },
]

export const STRUCTURE: readonly WordDef[] = [
  { id: 'the', label: 'the', kind: 'structure' },
  { id: 'is', label: 'is', kind: 'structure', forms: { present: 'is', past: 'was', progressive: 'is' } },
  { id: 'it-rains', label: 'it rains', kind: 'structure', forms: { present: 'it rains', past: 'it rained', progressive: 'it is raining' } },
]

export const CONNECTORS: readonly WordDef[] = [
  { id: 'and', label: 'and', kind: 'connector' },
  { id: 'but', label: 'but', kind: 'connector' },
  { id: 'because', label: 'because', kind: 'connector' },
  { id: 'when', label: 'when', kind: 'connector' },
  { id: 'if', label: 'if', kind: 'connector' },
]

export const PUNCTUATION: readonly WordDef[] = [
  { id: '.', label: '.', kind: 'punctuation' },
  { id: '!', label: '!', kind: 'punctuation' },
  { id: '?', label: '?', kind: 'punctuation' },
]

export const WORDS: readonly WordDef[] = [
  ...ACTORS,
  ...PROPS,
  ...VERBS,
  ...ADJECTIVES,
  ...ADVERBS,
  ...STRUCTURE,
  ...CONNECTORS,
  ...PUNCTUATION,
]

const BY_ID = new Map(WORDS.map(w => [w.id, w]))

export const wordById = (id: string): WordDef | undefined => BY_ID.get(id)

export function displayWord(word: WordDef, tense: VerbTense): string {
  return word.forms ? word.forms[tense] : word.label
}

export const TRAY_GROUPS: readonly { readonly id: string; readonly title: string; readonly words: readonly WordDef[] }[] = [
  { id: 'who', title: 'Who', words: ACTORS },
  { id: 'does', title: 'Does', words: VERBS },
  { id: 'what', title: 'What', words: PROPS },
  { id: 'describe', title: 'Describe', words: [...ADJECTIVES, ...ADVERBS] },
  { id: 'join', title: 'Join & .!?', words: [...STRUCTURE, ...CONNECTORS, ...PUNCTUATION] },
]

export const BACKDROPS = ['stage', 'forest', 'park', 'pond'] as const
export type BackdropName = (typeof BACKDROPS)[number]

/** Formats a tile sequence as a readable English sentence with proper capital letter and tight punctuation. */
export function formatSentence(ids: readonly string[], tense: VerbTense): string {
  const parts: string[] = []
  for (const id of ids) {
    const word = BY_ID.get(id)
    if (!word) continue
    const text = displayWord(word, tense)
    if (word.kind === 'punctuation' && parts.length > 0) {
      parts[parts.length - 1] = `${parts[parts.length - 1]}${text}`
    } else {
      parts.push(text)
    }
  }
  const joined = parts.join(' ')
  return joined ? `${joined[0]!.toUpperCase()}${joined.slice(1)}` : ''
}
