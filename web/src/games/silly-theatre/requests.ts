// Ten progressive 1-line audience requests for The Silly Theatre (plus Act 10 unpractised check).
// Act 1 starts pre-loaded without a full stop so the player sees the missing-stop loop immediately.
// Later requests show focused tile decks (fading help), while Free Stage opens all ~44 words.
import type { Script } from './parser'

export type RequestSpec = {
  readonly id: string
  readonly title: string
  readonly ask: string
  readonly skill: string
  readonly given: readonly string[]
  readonly deck: readonly string[]
  readonly isCheck?: boolean
  readonly weather?: 'sunny' | 'rainy'
  readonly match: (script: Script, outcomes: readonly string[]) => boolean
}

export const REQUESTS: readonly RequestSpec[] = [
  {
    id: 'full-stop',
    title: 'Finish the sentence',
    ask: 'The bear keeps jumping! Put a full stop at the end.',
    skill: 'Sentence end (.)',
    given: ['the', 'bear', 'jump'],
    deck: ['the', 'bear', 'jump', '.', '!', '?'],
    match: script => script.ending === '.' && script.clauses.some(c => c.subject.word.id === 'bear'),
  },
  {
    id: 'make-sad',
    title: 'Make the bear sad',
    ask: 'Make the bear sad, then finish with a full stop.',
    skill: 'Describing feelings',
    given: ['the', 'bear', 'is'],
    deck: ['the', 'bear', 'is', 'happy', 'sad', 'angry', '.'],
    match: script => script.ending === '.' && script.clauses.some(c => c.subject.word.id === 'bear' && c.mood === 'sad'),
  },
  {
    id: 'how-fast',
    title: 'Slow down or speed up',
    ask: 'Make the frog jump slowly.',
    skill: 'Adverbs (-ly)',
    given: ['the', 'frog'],
    deck: ['the', 'frog', 'jump', 'walk', 'slowly', 'quickly', '.'],
    match: script =>
      script.ending === '.' && script.clauses.some(c => c.subject.word.id === 'frog' && c.verb?.id === 'jump' && c.adverb === 'slowly'),
  },
  {
    id: 'describe-and-wear',
    title: 'A blue hat',
    ask: 'Give the duck a blue hat to wear.',
    skill: 'Expanded noun phrase',
    given: [],
    deck: ['the', 'duck', 'wear', 'red', 'blue', 'hat', 'crown', '.'],
    match: script =>
      script.ending === '.' &&
      script.clauses.some(
        c => c.subject.word.id === 'duck' && c.verb?.id === 'wear' && c.object?.word.id === 'hat' && c.object.colour === 'blue',
      ),
  },
  {
    id: 'silly-wear',
    title: 'A silly hat',
    ask: 'What happens if the cat wears something silly to eat?',
    skill: 'Real-world affordances',
    given: ['the', 'cat', 'wear'],
    deck: ['the', 'cat', 'wear', 'hat', 'cake', 'apple', 'glasses', '.'],
    match: (_script, outcomes) => outcomes.includes('silly-hat'),
  },
  {
    id: 'big-crash',
    title: 'Too heavy!',
    ask: 'Make a tiny or big animal sit on the chair.',
    skill: 'Size and weight',
    given: [],
    deck: ['the', 'elephant', 'frog', 'big', 'tiny', 'sit', 'chair', '.'],
    match: (_script, outcomes) => outcomes.includes('squash') || outcomes.includes('comfy-seat'),
  },
  {
    id: 'join-and',
    title: 'Two things at once',
    ask: 'Use "and" so two actors perform together.',
    skill: 'Joining with and',
    given: [],
    deck: ['the', 'bear', 'duck', 'dance', 'sing', 'and', '.'],
    match: script => script.connector === 'and' && script.clauses.length >= 2,
  },
  {
    id: 'join-but',
    title: 'Big surprise!',
    ask: 'Use "but" and end with an exclamation mark.',
    skill: 'Contrast (but) and !',
    given: [],
    deck: ['the', 'frog', 'robot', 'sleep', 'sing', 'loudly', 'but', '!'],
    match: script => script.connector === 'but' && script.clauses.length >= 2 && script.ending === '!',
  },
  {
    id: 'because-drop',
    title: 'Why did it happen?',
    ask: 'Use "because" to show why an actor is sad or surprised.',
    skill: 'Subordination (because)',
    given: [],
    deck: ['the', 'bear', 'is', 'sad', 'surprised', 'because', 'drop', 'cake', 'balloon', '.'],
    match: script =>
      script.connector === 'because' &&
      script.clauses.length >= 2 &&
      script.ending !== 'none' &&
      (script.clauses[0]?.mood === 'sad' || script.clauses[0]?.mood === 'surprised'),
  },
  {
    id: 'weather-check',
    title: 'Final check: rainy day',
    ask: 'Make someone use something useful when it rains.',
    skill: 'Unpractised check (when/if)',
    isCheck: true,
    weather: 'rainy',
    given: [],
    deck: ['the', 'duck', 'pirate', 'queen', 'wear', 'umbrella', 'hat', 'when', 'if', 'it-rains', '.'],
    match: (script, outcomes) =>
      (script.connector === 'when' || script.connector === 'if') &&
      script.clauses.some(c => c.rainCondition) &&
      script.clauses.some(c => c.object?.word.id === 'umbrella') &&
      outcomes.includes('dry'),
  },
]
