// The Silly Theatre's requests made by hand, in five chapters (`chapters.json`): pictures and a gap; more to choose, with words
// beside the pictures; words only (hover or tap to hear); joining two actors; why and when.
// Uses the shared declarative `TheatreRequestOut` / `TheatreGoal` schema served by `src/strata_game/silly_theatre.py`.
import type { TheatreGoal, TheatreRequestOut } from '../../api'
import type { ChapterLevel } from '../../chapters'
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

/** A request made by hand, in its chapter. */
export type Level = TheatreRequestOut & ChapterLevel

type Rest = Omit<TheatreRequestOut, 'id' | 'title' | 'weather' | 'is_check'> & Partial<Pick<Level, 'weather' | 'is_check' | 'bonus'>>

const level = (chapter: string, id: string, title: string, rest: Rest): Level => ({
  id,
  title,
  name: title,
  chapter,
  weather: 'sunny',
  is_check: false,
  ...rest,
})

const ANIMALS = ['bear', 'frog', 'duck', 'cat']
const MOODS = ['happy', 'sad', 'angry', 'surprised']

/** Four in each chapter, and a bonus one. What is asked comes from the same few lines as the server's, so all of it has a voice. */
export const LEVELS: readonly Level[] = [
  level('curtain', 'pick-animal', 'Pick the animal', {
    ask: 'Let the frog jump!',
    skill: 'Pictures: who',
    given: ['the', BLANK, 'jump'],
    deck: ANIMALS,
    hints: 'pictures',
    goal: goal('actor-verb', { actor: 'frog', verb: 'jump' }),
  }),
  level('curtain', 'make-sad', 'Make the bear sad', {
    ask: 'Make the bear sad!',
    skill: 'Pictures: feelings',
    given: ['the', 'bear', 'is', BLANK],
    deck: MOODS,
    hints: 'pictures',
    goal: goal('mood', { actor: 'bear', mood: 'sad' }),
  }),
  level('curtain', 'pick-action', 'What do they do?', {
    ask: 'Make the duck dance!',
    skill: 'Pictures: actions',
    given: ['the', 'duck', BLANK],
    deck: ['jump', 'dance', 'sleep', 'sing'],
    hints: 'pictures',
    goal: goal('actor-verb', { actor: 'duck', verb: 'dance' }),
  }),
  level('curtain', 'out-walking', 'Out for a walk', {
    ask: 'Let the cat walk!',
    skill: 'Pictures: who',
    given: ['the', BLANK, 'walk'],
    deck: ['duck', 'bear', 'cat', 'frog'],
    hints: 'pictures',
    goal: goal('actor-verb', { actor: 'cat', verb: 'walk' }),
  }),
  level('curtain', 'surprise-frog', 'Boo to a frog', {
    bonus: true,
    ask: 'Make the frog surprised!',
    skill: 'Pictures: feelings',
    given: ['the', 'frog', 'is', BLANK],
    deck: MOODS,
    hints: 'pictures',
    goal: goal('mood', { actor: 'frog', mood: 'surprised' }),
  }),
  level('how', 'who-and-what', 'Who and what?', {
    ask: 'Make the cat sleep!',
    skill: 'Pictures: two blanks',
    given: ['the', BLANK, BLANK],
    deck: [...ANIMALS, 'jump', 'dance', 'sleep'],
    hints: 'pictures',
    goal: goal('actor-verb', { actor: 'cat', verb: 'sleep' }),
  }),
  level('how', 'how-fast', 'Slow, fast, loud, quiet', {
    ask: 'Make the frog jump slowly!',
    skill: 'How it moves',
    given: ['the', 'frog', 'jump', BLANK],
    deck: ['slowly', 'quickly', 'loudly', 'quietly'],
    hints: 'mixed',
    goal: goal('adverb', { actor: 'frog', verb: 'jump', adverb: 'slowly' }),
  }),
  level('how', 'describe-and-wear', 'A blue hat', {
    ask: 'Give the duck a blue hat to wear!',
    skill: 'Colour and prop',
    given: ['the', 'duck', 'wear', 'a', BLANK, BLANK],
    deck: ['red', 'blue', 'hat', 'crown'],
    hints: 'mixed',
    goal: goal('colour-wear', { actor: 'duck', colour: 'blue', prop: 'hat' }),
  }),
  level('how', 'sing-loudly', 'Sing up, bear', {
    ask: 'Make the bear sing loudly!',
    skill: 'How it sounds',
    given: ['the', 'bear', 'sing', BLANK],
    deck: ['quietly', 'slowly', 'loudly', 'quickly'],
    hints: 'mixed',
    goal: goal('adverb', { actor: 'bear', verb: 'sing', adverb: 'loudly' }),
  }),
  level('how', 'red-crown', 'King penguin', {
    bonus: true,
    ask: 'Give the penguin a red crown to wear!',
    skill: 'Colour and prop',
    given: ['the', 'penguin', 'wear', 'a', BLANK, BLANK],
    deck: ['blue', 'hat', 'red', 'crown'],
    hints: 'mixed',
    goal: goal('colour-wear', { actor: 'penguin', colour: 'red', prop: 'crown' }),
  }),
  level('read', 'read-and-pick', 'Read the words!', {
    ask: 'Make the bear happy!',
    skill: 'Reading words (hover to hear)',
    given: ['the', 'bear', 'is', BLANK],
    deck: MOODS,
    hints: 'words',
    goal: goal('mood', { actor: 'bear', mood: 'happy' }),
  }),
  level('read', 'silly-wear', 'A silly hat', {
    ask: 'What happens if the cat wears something silly to eat?',
    skill: 'Reading: real-world facts',
    given: ['the', 'cat', 'wear', 'the', BLANK],
    deck: ['hat', 'cake', 'apple', 'glasses'],
    hints: 'words',
    goal: goal('silly-hat', { actor: 'cat' }),
  }),
  level('read', 'read-who', 'Who will dance?', {
    ask: 'Let the duck dance!',
    skill: 'Reading words (hover to hear)',
    given: ['the', BLANK, 'dance'],
    deck: ANIMALS,
    hints: 'words',
    goal: goal('actor-verb', { actor: 'duck', verb: 'dance' }),
  }),
  level('read', 'too-heavy', 'Too heavy!', {
    ask: 'Pick a heavy animal to squash the chair!',
    skill: 'Reading: size and weight',
    given: ['the', BLANK, 'sit', 'on', 'the', 'chair'],
    deck: ['frog', 'elephant', 'duck'],
    hints: 'words',
    goal: goal('chair-weight'),
  }),
  level('read', 'silly-fox', 'A snack for a hat', {
    bonus: true,
    ask: 'What happens if the fox wears something silly to eat?',
    skill: 'Reading: real-world facts',
    given: ['the', 'fox', 'wear', 'the', BLANK],
    deck: ['glasses', 'hat', 'crown', 'apple'],
    hints: 'words',
    goal: goal('silly-hat', { actor: 'fox' }),
  }),
  level('two', 'join-and', 'Two things at once', {
    ask: 'Use "and" so two actors perform together.',
    skill: 'Joining with and',
    given: [],
    deck: ['the', 'bear', 'duck', 'dance', 'sing', 'and'],
    hints: 'words',
    goal: goal('connector', { connector: 'and' }),
  }),
  level('two', 'but-fox', 'Big surprise!', {
    ask: 'Use "but" for a surprise contrast!',
    skill: 'Contrast with but',
    given: [],
    deck: ['the', 'frog', 'fox', 'sleep', 'sing', 'loudly', 'but'],
    hints: 'words',
    goal: goal('connector', { connector: 'but' }),
  }),
  level('two', 'and-cat', 'A frog and a cat', {
    ask: 'Use "and" so two actors perform together.',
    skill: 'Joining with and',
    given: [],
    deck: ['the', 'frog', 'cat', 'jump', 'walk', 'and'],
    hints: 'words',
    goal: goal('connector', { connector: 'and' }),
  }),
  level('two', 'but-dragon', 'Do not wake the dragon', {
    ask: 'Use "but" for a surprise contrast!',
    skill: 'Contrast with but',
    given: [],
    deck: ['the', 'dragon', 'cat', 'sleep', 'sing', 'loudly', 'but'],
    hints: 'words',
    goal: goal('connector', { connector: 'but' }),
  }),
  level('two', 'and-penguin', 'Everybody dance', {
    bonus: true,
    ask: 'Use "and" so two actors perform together.',
    skill: 'Joining with and',
    given: [],
    deck: ['the', 'fox', 'penguin', 'elephant', 'dance', 'jump', 'and'],
    hints: 'words',
    goal: goal('connector', { connector: 'and' }),
  }),
  level('why', 'because-bear', 'Why did it happen?', {
    ask: 'Use "because" to show why an actor is sad or surprised.',
    skill: 'Cause and effect (because)',
    given: [],
    deck: ['the', 'a', 'bear', 'is', 'sad', 'surprised', 'because', 'drop', 'cake', 'balloon'],
    hints: 'words',
    goal: goal('because-mood'),
  }),
  level('why', 'weather-check', 'Rainy day', {
    ask: 'Make someone use something useful when it rains.',
    skill: 'Check: when it rains',
    given: [],
    deck: ['the', 'a', 'an', 'duck', 'penguin', 'dragon', 'hold', 'wear', 'umbrella', 'hat', 'when', 'if', 'it-rains'],
    hints: 'words',
    goal: goal('rain-umbrella'),
    weather: 'rainy',
    is_check: true,
  }),
  level('why', 'because-frog', 'Oh dear, frog', {
    ask: 'Use "because" to show why an actor is sad or surprised.',
    skill: 'Cause and effect (because)',
    given: [],
    deck: ['the', 'a', 'frog', 'is', 'sad', 'surprised', 'because', 'drop', 'cake', 'balloon'],
    hints: 'words',
    goal: goal('because-mood'),
  }),
  level('why', 'rain-fox', 'Still raining', {
    ask: 'Make someone use something useful when it rains.',
    skill: 'When it rains',
    given: [],
    deck: ['the', 'a', 'an', 'bear', 'fox', 'frog', 'hold', 'wear', 'umbrella', 'hat', 'when', 'if', 'it-rains'],
    hints: 'words',
    goal: goal('rain-umbrella'),
    weather: 'rainy',
  }),
  level('why', 'because-penguin', 'Poor penguin', {
    bonus: true,
    ask: 'Use "because" to show why an actor is sad or surprised.',
    skill: 'Cause and effect (because)',
    given: [],
    deck: ['the', 'a', 'penguin', 'duck', 'is', 'sad', 'surprised', 'because', 'drop', 'cake', 'balloon'],
    hints: 'words',
    goal: goal('because-mood'),
  }),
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
