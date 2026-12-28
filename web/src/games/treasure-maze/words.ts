// Every line the maze says, whole, so each has its clip.
import { chapterLines } from '../../chapters'
import { CHAPTERS } from './chapters'

export const LESSON = {
  maze: 'This is Hazel. She hid a treat in the maze, and forgot where!',
  arrow: 'Press an arrow to walk.',
  go: 'Now help Hazel find it!',
} as const

export const SAY = {
  look: 'Have a good look. Then press go.',
  walk: 'Find Hazel’s treat.',
  mud: 'Splash! Mud. Back you go.',
  found: 'You found Hazel’s treat!',
  locked: 'The gate is locked. Find the key first.',
  key: 'You got the key! The gate is open.',
} as const

/** Names said for buttons whose label has a count in it. */
export const SAY_BUTTON = { down: 'Come down', above: 'Look from above' } as const

/** Every button's name, said as it is pressed. */
const BUTTONS = ['Go', 'Up', 'Down', 'Left', 'Right', 'Ahead', 'Turn back', 'Hero’s eyes', 'Sound']

export const LINES: readonly string[] = [
  ...Object.values(LESSON),
  ...Object.values(SAY),
  ...Object.values(SAY_BUTTON),
  ...BUTTONS,
  ...chapterLines(CHAPTERS),
]
