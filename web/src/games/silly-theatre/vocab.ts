// Curated ~44-word starter vocabulary for The Silly Theatre.
// Every word maps cleanly onto a visible stage effect or a real `strata-taxonomy` / `strata-etch` concept,
// and every content word carries a verified Etch SVG picture name for pre-reader tiles.

export type WordKind = 'actor' | 'prop' | 'verb' | 'adjective' | 'adverb' | 'connector' | 'structure' | 'punctuation'
export type VerbTense = 'present' | 'past' | 'progressive'

export type WordDef = {
  readonly id: string
  readonly label: string
  readonly kind: WordKind
  /** Taxonomy / Etch concept name when the word denotes an entity on stage. */
  readonly concept?: string
  /** Verified Etch SVG picture name for pre-reader tiles (defaults to `concept`). */
  readonly picture?: string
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
  { id: 'fox', label: 'fox', kind: 'actor', concept: 'fox' },
  { id: 'penguin', label: 'penguin', kind: 'actor', concept: 'penguin' },
  { id: 'dragon', label: 'dragon', kind: 'actor', concept: 'dragon' },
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
  { id: 'walk', label: 'walks', kind: 'verb', picture: 'walk', forms: { present: 'walks', past: 'walked', progressive: 'is walking' } },
  { id: 'jump', label: 'jumps', kind: 'verb', picture: 'jump', forms: { present: 'jumps', past: 'jumped', progressive: 'is jumping' } },
  { id: 'dance', label: 'dances', kind: 'verb', picture: 'dance', forms: { present: 'dances', past: 'danced', progressive: 'is dancing' } },
  { id: 'sleep', label: 'sleeps', kind: 'verb', picture: 'sleep', forms: { present: 'sleeps', past: 'slept', progressive: 'is sleeping' } },
  { id: 'sit', label: 'sits', kind: 'verb', picture: 'seat', forms: { present: 'sits', past: 'sat', progressive: 'is sitting' } },
  { id: 'sing', label: 'sings', kind: 'verb', picture: 'sing', forms: { present: 'sings', past: 'sang', progressive: 'is singing' } },
  { id: 'eat', label: 'eats', kind: 'verb', picture: 'eat', forms: { present: 'eats', past: 'ate', progressive: 'is eating' } },
  { id: 'wear', label: 'wears', kind: 'verb', picture: 'shirt', forms: { present: 'wears', past: 'wore', progressive: 'is wearing' } },
  { id: 'hold', label: 'holds', kind: 'verb', picture: 'hand', forms: { present: 'holds', past: 'held', progressive: 'is holding' } },
  { id: 'ride', label: 'rides', kind: 'verb', picture: 'bicycle', forms: { present: 'rides', past: 'rode', progressive: 'is riding' } },
  { id: 'drop', label: 'drops', kind: 'verb', picture: 'fall', forms: { present: 'drops', past: 'dropped', progressive: 'is dropping' } },
]

export const ADJECTIVES: readonly WordDef[] = [
  { id: 'big', label: 'big', kind: 'adjective', picture: 'big', size: 'big' },
  { id: 'tiny', label: 'tiny', kind: 'adjective', picture: 'small', size: 'tiny' },
  { id: 'happy', label: 'happy', kind: 'adjective', picture: 'happy', mood: 'happy' },
  { id: 'sad', label: 'sad', kind: 'adjective', picture: 'sad', mood: 'sad' },
  { id: 'angry', label: 'angry', kind: 'adjective', picture: 'angry', mood: 'angry' },
  { id: 'surprised', label: 'surprised', kind: 'adjective', picture: 'surprised', mood: 'surprised' },
  { id: 'red', label: 'red', kind: 'adjective', picture: 'red circle', colour: 'red' },
  { id: 'blue', label: 'blue', kind: 'adjective', picture: 'blue circle', colour: 'blue' },
]

export const ADVERBS: readonly WordDef[] = [
  { id: 'slowly', label: 'slowly', kind: 'adverb', picture: 'slow' },
  { id: 'quickly', label: 'quickly', kind: 'adverb', picture: 'fast' },
  { id: 'loudly', label: 'loudly', kind: 'adverb', picture: 'loudspeaker' },
  { id: 'quietly', label: 'quietly', kind: 'adverb', picture: 'whisper' },
]

export const STRUCTURE: readonly WordDef[] = [
  { id: 'the', label: 'the', kind: 'structure' },
  { id: 'a', label: 'a', kind: 'structure' },
  { id: 'an', label: 'an', kind: 'structure' },
  { id: 'on', label: 'on', kind: 'structure' },
  { id: 'is', label: 'is', kind: 'structure', forms: { present: 'is', past: 'was', progressive: 'is' } },
  {
    id: 'it-rains',
    label: 'it rains',
    kind: 'structure',
    picture: 'cloud with rain',
    forms: { present: 'it rains', past: 'it rained', progressive: 'it is raining' },
  },
]

export const CONNECTORS: readonly WordDef[] = [
  { id: 'and', label: 'and', kind: 'connector', picture: 'link' },
  { id: 'but', label: 'but', kind: 'connector', picture: 'lightning' },
  { id: 'because', label: 'because', kind: 'connector', picture: 'light bulb' },
  { id: 'when', label: 'when', kind: 'connector', picture: 'clock' },
  { id: 'if', label: 'if', kind: 'connector', picture: 'sparkles' },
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

export const wordPicture = (word: WordDef): string | undefined => word.picture ?? word.concept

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
