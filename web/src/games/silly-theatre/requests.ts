// Ten progressive 1-line starter audience requests for The Silly Theatre (plus Act 10 unpractised check).
// Uses the shared declarative `TheatreRequestOut` / `TheatreGoal` schema served by `src/strata_game/silly_theatre.py`.
import type { TheatreGoal, TheatreRequestOut } from '../../api'
import type { Script } from './parser'

const goal = (kind: TheatreGoal['kind'], overrides: Partial<TheatreGoal> = {}): TheatreGoal => ({
  kind,
  actor: null,
  verb: null,
  mood: null,
  adverb: null,
  colour: null,
  prop: null,
  connector: null,
  ending: null,
  ...overrides,
})

export const REQUESTS: readonly TheatreRequestOut[] = [
  {
    id: 'full-stop',
    title: 'Finish the sentence',
    ask: 'The bear keeps jumping! Put a full stop at the end.',
    skill: 'Sentence end (.)',
    given: ['the', 'bear', 'jump'],
    deck: ['the', 'bear', 'jump', '.', '!', '?'],
    goal: goal('ending', { actor: 'bear', ending: '.' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'make-sad',
    title: 'Make the bear sad',
    ask: 'Make the bear sad, then finish with a full stop.',
    skill: 'Describing feelings',
    given: ['the', 'bear', 'is'],
    deck: ['the', 'bear', 'is', 'happy', 'sad', 'angry', '.'],
    goal: goal('mood', { actor: 'bear', mood: 'sad', ending: '.' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'how-fast',
    title: 'Slow down or speed up',
    ask: 'Make the frog jump slowly.',
    skill: 'Adverbs (-ly)',
    given: ['the', 'frog'],
    deck: ['the', 'frog', 'jump', 'walk', 'slowly', 'quickly', '.'],
    goal: goal('adverb', { actor: 'frog', verb: 'jump', adverb: 'slowly', ending: '.' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'describe-and-wear',
    title: 'A blue hat',
    ask: 'Give the duck a blue hat to wear.',
    skill: 'Expanded noun phrase',
    given: [],
    deck: ['the', 'duck', 'wear', 'red', 'blue', 'hat', 'crown', '.'],
    goal: goal('colour-wear', { actor: 'duck', colour: 'blue', prop: 'hat', ending: '.' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'silly-wear',
    title: 'A silly hat',
    ask: 'What happens if the cat wears something silly to eat?',
    skill: 'Real-world affordances',
    given: ['the', 'cat', 'wear'],
    deck: ['the', 'cat', 'wear', 'hat', 'cake', 'apple', 'glasses', '.'],
    goal: goal('silly-hat', { actor: 'cat' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'big-crash',
    title: 'Too heavy!',
    ask: 'Make a tiny or big animal sit on the chair.',
    skill: 'Size and weight',
    given: [],
    deck: ['the', 'elephant', 'frog', 'big', 'tiny', 'sit', 'chair', '.'],
    goal: goal('chair-weight'),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'join-and',
    title: 'Two things at once',
    ask: 'Use "and" so two actors perform together.',
    skill: 'Joining with and',
    given: [],
    deck: ['the', 'bear', 'duck', 'dance', 'sing', 'and', '.'],
    goal: goal('connector', { connector: 'and' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'join-but',
    title: 'Big surprise!',
    ask: 'Use "but" and end with an exclamation mark.',
    skill: 'Contrast (but) and !',
    given: [],
    deck: ['the', 'frog', 'fox', 'sleep', 'sing', 'loudly', 'but', '!'],
    goal: goal('connector', { connector: 'but', ending: '!' }),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'because-drop',
    title: 'Why did it happen?',
    ask: 'Use "because" to show why an actor is sad or surprised.',
    skill: 'Subordination (because)',
    given: [],
    deck: ['the', 'bear', 'is', 'sad', 'surprised', 'because', 'drop', 'cake', 'balloon', '.'],
    goal: goal('because-mood'),
    weather: 'sunny',
    is_check: false,
  },
  {
    id: 'weather-check',
    title: 'Final check: rainy day',
    ask: 'Make someone use something useful when it rains.',
    skill: 'Unpractised check (when/if)',
    given: [],
    deck: ['the', 'duck', 'penguin', 'dragon', 'wear', 'umbrella', 'hat', 'when', 'if', 'it-rains', '.'],
    goal: goal('rain-umbrella'),
    weather: 'rainy',
    is_check: true,
  },
]

export function matchRequest(request: TheatreRequestOut, script: Script, outcomes: readonly string[]): boolean {
  const { goal: g } = request
  switch (g.kind) {
    case 'ending':
      return script.ending === g.ending && script.clauses.some(c => c.subject.word.id === g.actor)
    case 'mood':
      return script.ending === g.ending && script.clauses.some(c => c.subject.word.id === g.actor && c.mood === g.mood)
    case 'adverb':
      return (
        script.ending === g.ending &&
        script.clauses.some(c => c.subject.word.id === g.actor && c.verb?.id === g.verb && c.adverb === g.adverb)
      )
    case 'colour-wear':
      return (
        script.ending === g.ending &&
        script.clauses.some(
          c => c.subject.word.id === g.actor && c.verb?.id === 'wear' && c.object?.word.id === g.prop && c.object.colour === g.colour,
        )
      )
    case 'silly-hat':
      return outcomes.includes('silly-hat') && script.clauses.some(c => c.subject.word.id === g.actor)
    case 'chair-weight':
      return outcomes.includes('squash') || outcomes.includes('comfy-seat')
    case 'connector':
      return script.connector === g.connector && script.clauses.length >= 2 && (g.ending === null || script.ending === g.ending)
    case 'because-mood':
      return (
        script.connector === 'because' &&
        script.clauses.length >= 2 &&
        script.ending !== 'none' &&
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
