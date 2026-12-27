// Ten progressive starter requests for The Silly Theatre:
// 1–4: big-picture fill-in-the-blank (ages 3–4, no reading or punctuation needed)
// 5–6: inline pictures + words
// 7–8: words only (hover or tap to hear)
// 9–10: free-build joining words & rainy-day check
// Uses the shared declarative `TheatreRequestOut` / `TheatreGoal` schema served by `src/strata_game/silly_theatre.py`.
import type { TheatreGoal, TheatreRequestOut } from '../../api'
import type { Script } from './parser'

export const BLANK = '_'

const goal = (kind: TheatreGoal['kind'], overrides: Partial<TheatreGoal> = {}): TheatreGoal => ({
  kind,
  actor: null,
  verb: null,
  mood: null,
  adverb: null,
  colour: null,
  prop: null,
  connector: null,
  ...overrides,
})

export const REQUESTS: readonly TheatreRequestOut[] = [
  {
    id: 'pick-animal',
    title: 'Pick the animal',
    ask: 'Let the frog jump!',
    skill: 'Pictures: who',
    given: ['the', BLANK, 'jump'],
    deck: ['bear', 'frog', 'duck', 'cat'],
    hints: 'pictures',
    goal: goal('actor-verb', { actor: 'frog', verb: 'jump' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'make-sad',
    title: 'Make the bear sad',
    ask: 'Make the bear sad!',
    skill: 'Pictures: feelings',
    given: ['the', 'bear', 'is', BLANK],
    deck: ['happy', 'sad', 'angry', 'surprised'],
    hints: 'pictures',
    goal: goal('mood', { actor: 'bear', mood: 'sad' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'pick-action',
    title: 'What do they do?',
    ask: 'Make the duck dance!',
    skill: 'Pictures: actions',
    given: ['the', 'duck', BLANK],
    deck: ['jump', 'dance', 'sleep', 'sing'],
    hints: 'pictures',
    goal: goal('actor-verb', { actor: 'duck', verb: 'dance' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'who-and-what',
    title: 'Who and what?',
    ask: 'Make the cat sleep!',
    skill: 'Pictures: two blanks',
    given: ['the', BLANK, BLANK],
    deck: ['bear', 'frog', 'duck', 'cat', 'jump', 'dance', 'sleep'],
    hints: 'pictures',
    goal: goal('actor-verb', { actor: 'cat', verb: 'sleep' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'how-fast',
    title: 'Slow, fast, loud, quiet',
    ask: 'Make the frog jump slowly!',
    skill: 'How it moves',
    given: ['the', 'frog', 'jump', BLANK],
    deck: ['slowly', 'quickly', 'loudly', 'quietly'],
    hints: 'mixed',
    goal: goal('adverb', { actor: 'frog', verb: 'jump', adverb: 'slowly' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'describe-and-wear',
    title: 'A blue hat',
    ask: 'Give the duck a blue hat to wear!',
    skill: 'Colour and prop',
    given: ['the', 'duck', 'wear', 'a', BLANK, BLANK],
    deck: ['red', 'blue', 'hat', 'crown'],
    hints: 'mixed',
    goal: goal('colour-wear', { actor: 'duck', colour: 'blue', prop: 'hat' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'read-and-pick',
    title: 'Read the words!',
    ask: 'Make the bear happy!',
    skill: 'Reading words (hover to hear)',
    given: ['the', 'bear', 'is', BLANK],
    deck: ['happy', 'sad', 'angry', 'surprised'],
    hints: 'words',
    goal: goal('mood', { actor: 'bear', mood: 'happy' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'silly-wear',
    title: 'A silly hat',
    ask: 'What happens if the cat wears something silly to eat?',
    skill: 'Reading: real-world facts',
    given: ['the', 'cat', 'wear', 'the', BLANK],
    deck: ['hat', 'cake', 'apple', 'glasses'],
    hints: 'words',
    goal: goal('silly-hat', { actor: 'cat' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'join-and',
    title: 'Two things at once',
    ask: 'Use "and" so two actors perform together.',
    skill: 'Joining with and',
    given: [],
    deck: ['the', 'bear', 'duck', 'dance', 'sing', 'and'],
    hints: 'words',
    goal: goal('connector', { connector: 'and' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'weather-check',
    title: 'Rainy day',
    ask: 'Make someone use something useful when it rains.',
    skill: 'Check: when it rains',
    given: [],
    deck: ['the', 'a', 'an', 'duck', 'penguin', 'dragon', 'hold', 'wear', 'umbrella', 'hat', 'when', 'if', 'it-rains'],
    hints: 'words',
    goal: goal('rain-umbrella'),
    weather: 'rainy',
    is_check: true,
  },
]

export function matchRequest(request: TheatreRequestOut, script: Script, outcomes: readonly string[]): boolean {
  const { goal: g } = request
  switch (g.kind) {
    case 'actor-verb':
      return script.clauses.some(c => c.subject.word.id === g.actor && c.verb?.id === g.verb)
    case 'mood':
      return script.clauses.some(c => c.subject.word.id === g.actor && c.mood === g.mood)
    case 'adverb':
      return script.clauses.some(c => c.subject.word.id === g.actor && c.verb?.id === g.verb && c.adverb === g.adverb)
    case 'colour-wear':
      return script.clauses.some(
        c => c.subject.word.id === g.actor && c.verb?.id === 'wear' && c.object?.word.id === g.prop && c.object.colour === g.colour,
      )
    case 'silly-hat':
      return outcomes.includes('silly-hat') && script.clauses.some(c => c.subject.word.id === g.actor)
    case 'chair-weight':
      return outcomes.includes('squash')
    case 'connector':
      return script.connector === g.connector && script.clauses.length >= 2
    case 'because-mood':
      return (
        script.connector === 'because' &&
        script.clauses.length >= 2 &&
        (script.clauses[0]?.mood === 'sad' || script.clauses[0]?.mood === 'surprised')
      )
    case 'rain-umbrella':
      return (
        (script.connector === 'when' || script.connector === 'if') &&
        script.clauses.some(c => c.rainCondition) &&
        script.clauses.some(c => c.object?.word.id === 'umbrella') &&
        outcomes.includes('dry')
      )
  }
}
