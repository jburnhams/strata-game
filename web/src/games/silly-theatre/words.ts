// Spoken prompt lines and stitched phrase chunks for The Silly Theatre (`strata-models` via `/api/speech`).
import { REQUESTS } from './requests'
import { type VerbTense, type WordDef, WORDS, displayWord } from './vocab'

export const FREE_STAGE_PROMPT = 'Build any silly sentence, then press Go.'

export const PUNCT_SAY: Readonly<Record<string, string>> = {
  '.': 'full stop',
  '!': 'exclamation mark',
  '?': 'question mark',
}

export const sayWord = (word: WordDef, tense: VerbTense): string => PUNCT_SAY[word.id] ?? displayWord(word, tense)

// Matches the finite pools in `src/strata_game/silly_theatre.py` (verified against `sillyRuns.asks` in unit tests).
const LADDER_ASKS: readonly string[] = [
  ...['bear', 'frog', 'duck', 'cat'].flatMap(actor => ['jump', 'walk', 'dance'].map(verb => `Let the ${actor} ${verb}!`)),
  ...['bear', 'frog', 'duck', 'cat'].flatMap(actor => ['sad', 'happy', 'angry', 'surprised'].map(mood => `Make the ${actor} ${mood}!`)),
  ...['bear', 'frog', 'duck', 'cat'].flatMap(actor => ['jump', 'dance', 'sleep', 'sing'].map(verb => `Make the ${actor} ${verb}!`)),
  ...['frog', 'bear', 'duck', 'fox'].flatMap(actor =>
    [
      ['jump', 'slowly'],
      ['walk', 'quickly'],
      ['sing', 'loudly'],
      ['sing', 'quietly'],
    ].map(([verb, adv]) => `Make the ${actor} ${verb} ${adv}!`),
  ),
  ...['duck', 'bear', 'cat', 'penguin'].flatMap(actor =>
    ['blue', 'red'].flatMap(colour => ['hat', 'crown'].map(prop => `Give the ${actor} a ${colour} ${prop} to wear!`)),
  ),
  ...['cat', 'bear', 'frog', 'fox'].map(actor => `What happens if the ${actor} wears something silly to eat?`),
  'Pick a heavy animal to squash the chair!',
  'Use "and" so two actors perform together.',
  'Use "but" for a surprise contrast!',
  'Use "because" to show why an actor is sad or surprised.',
  'Make someone use something useful when it rains.',
]

const CONTROL_LINES =
  'Games,Requests,Levels,Free stage,Back,Next,Easier,Harder,New set,Next level,Earlier,Later,Take off,Clear,Save it again,Weather,Real-world facts,Now,Before,Happening'.split(
    ',',
  )

/** Whole lines generated at normal edge trimming (`edge = None`). */
export const PROMPT_LINES: readonly string[] = [
  ...new Set([
    ...REQUESTS.map(r => r.ask),
    ...LADDER_ASKS,
    FREE_STAGE_PROMPT,
    'You did it!',
    'Not quite — try again!',
    'Hmm… is that a question?',
    ...Object.values(PUNCT_SAY),
    ...CONTROL_LINES,
  ]),
]

const PROMPT_SET = new Set(PROMPT_LINES)
const TENSES: readonly VerbTense[] = ['present', 'past', 'progressive']

function buildPhraseLines(): readonly string[] {
  const out = new Set<string>()
  const add = (text: string) => {
    out.add(text.trim().toLowerCase().replace(/\s+/g, ' '))
  }

  for (const w of WORDS) {
    if (w.kind === 'punctuation') continue
    for (const t of TENSES) add(displayWord(w, t))
  }

  const actors = WORDS.filter(w => w.kind === 'actor').map(w => w.label)
  const props = WORDS.filter(w => w.kind === 'prop').map(w => w.label)
  const sizes = WORDS.filter(w => w.size).map(w => w.label)
  const colours = WORDS.filter(w => w.colour).map(w => w.label)
  const moods = WORDS.filter(w => w.mood).map(w => w.label)
  const adverbs = WORDS.filter(w => w.kind === 'adverb').map(w => w.label)
  const verbForms = [...new Set(WORDS.filter(w => w.kind === 'verb').flatMap(w => TENSES.map(t => displayWord(w, t))))]

  for (const a of actors) {
    add(`the ${a}`)
    add(`${a} is`)
    add(`${a} was`)
    for (const sz of sizes) {
      add(`${sz} ${a}`)
      add(`the ${sz} ${a}`)
    }
    for (const c of colours) {
      add(`${c} ${a}`)
      add(`the ${c} ${a}`)
    }
    for (const m of moods) add(`the ${m} ${a}`)
  }
  for (const p of props) {
    add(`the ${p}`)
    for (const sz of sizes) {
      add(`${sz} ${p}`)
      add(`the ${sz} ${p}`)
    }
    for (const c of colours) {
      add(`${c} ${p}`)
      add(`the ${c} ${p}`)
    }
  }
  for (const m of moods) {
    add(`is ${m}`)
    add(`was ${m}`)
  }
  for (const v of verbForms) {
    for (const adv of adverbs) add(`${v} ${adv}`)
  }
  return [...out]
}

/** Stitched phrase chunks generated with tight silence trimming (`edge = 0.02`). */
export const PHRASE_LINES: readonly string[] = buildPhraseLines()

const PHRASE_SET = new Set(PHRASE_LINES)

// Longest vocab tokens first so multi-word forms ("it is raining", "is jumping") match as single tokens.
const TOKENS: readonly string[] = [
  ...new Set(WORDS.filter(w => w.kind !== 'punctuation').flatMap(w => TENSES.map(t => displayWord(w, t).toLowerCase()))),
].sort((a, b) => b.length - a.length)

function tokenizeVocab(text: string): string[] | null {
  const words = text
    .toLowerCase()
    .replace(/[.!?]+$/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return null
  const out: string[] = []
  let i = 0
  while (i < words.length) {
    let matched: string | null = null
    for (const tok of TOKENS) {
      const parts = tok.split(' ')
      if (i + parts.length <= words.length && parts.every((p, off) => words[i + off] === p)) {
        matched = tok
        i += parts.length
        break
      }
    }
    if (!matched) return null
    out.push(matched)
  }
  return out
}

/** Splits prompts whole, pure-vocab sentences into greedy 3/2/1-token chunks, and other prose by sentence. */
export function splitTheatreSpeech(text: string): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []
  if (PROMPT_SET.has(trimmed)) return [trimmed]
  const tokens = tokenizeVocab(trimmed)
  if (tokens) {
    const chunks: string[] = []
    let i = 0
    while (i < tokens.length) {
      let took = 1
      for (const k of [3, 2]) {
        if (i + k <= tokens.length) {
          const candidate = tokens.slice(i, i + k).join(' ')
          if (PHRASE_SET.has(candidate)) {
            chunks.push(candidate)
            took = k
            break
          }
        }
      }
      if (took === 1) chunks.push(tokens[i]!)
      i += took
    }
    return chunks
  }
  return trimmed
    .split(/(?<=[.!?])\s+/)
    .map(part => part.trim())
    .filter(Boolean)
}
