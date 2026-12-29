// All spoken lines and short picture labels for Turn the Day (speech goes through `Narration`).
import { chapterLines } from '../../chapters'
import { CHAPTERS, LEVELS } from './chapters'

export const JOB_LABELS: Readonly<Record<string, string>> = {
  'The bakery opens': 'Bakery',
  'The milk comes': 'Milk',
  'The owl goes to bed': 'Owl sleeps',
  Breakfast: 'Breakfast',
  'The post goes out': 'Post',
  'School starts': 'School in',
  'The market opens': 'Market',
  'The library opens': 'Library',
  'The band practises': 'Band',
  'The ducks are fed': 'Ducks',
  Lunch: 'Lunch',
  'The train goes': 'Train',
  'The ferry sails': 'Ferry',
  'School ends': 'School out',
  Football: 'Football',
  Tea: 'Tea',
  'The show starts': 'Show',
  'Bath time': 'Bath',
  'The street lamps come on': 'Lamps',
  Bedtime: 'Bedtime',
  'The owl gets up': 'Owl wakes',
}

/** What a button that turns the clock by so many minutes is called aloud. */
export const stepName = (minutes: number, later: boolean) =>
  `${minutes === 60 ? 'An hour' : `${minutes} minutes`} ${later ? 'later' : 'earlier'}`
const STEP_NAMES = [1, 5, 15, 30, 60].flatMap(minutes => [stepName(minutes, false), stepName(minutes, true)])

export const FIXED_LINES: readonly string[] = [
  'Turn the clock and hang each bell. Then pull the lever.',
  'Every bell rang right on time!',
  'Fix the loose bells and pull again.',
  'One bell swung loose. Mend it and pull again.',
  'The snail is the short hand for the hour. The hare is the long hand for the minutes.',
  'Check where the short hand just left from.',
  'Count how long it is to the next o’clock.',
  'Right clock face! Now pick morning or evening.',
  'That is when the first bell rings. Now count on from there.',
  'Check the arrow on the chain: before or after?',
  'Dot has hung every bell. Pull the lever to watch the day!',
  'All bells look ready — pull the lever!',
  'What a lovely day!',
  'Free day! Ring any bell at any time.',
  // Buttons, said as they are pressed.
  'Town',
  'Bakery',
  'Potion Shop',
  'Sunrise',
  'Sunset',
  'Sky',
  'Try again',
  ...STEP_NAMES,
  'Save it again',
  'Play',
  'Pause',
  'Again!',
  'Next day',
  'Plan another day',
  'Mend loose bells',
  'Pull the lever',
  'Ask Dot',
  'Hang the bell',
  'Take the bell off',
  'The bakery opens: warm bread for everyone!',
  'The bakery opens: too dark and empty — the baker is cross!',
  'The bakery opens: hungry customers queuing outside — it’s still shut!',
  'Free day',
  ...chapterLines(CHAPTERS),
  ...new Set(LEVELS.flatMap(({ bells }) => bells.map(({ says }) => says))),
]
