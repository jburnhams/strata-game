// Every line the maze says, whole, so each has its clip.
import { chapterLines } from '../../chapters'
import { CHAPTERS } from './chapters'

export const LESSON = {
  maze: 'This is the maze. The treasure is in it.',
  arrow: 'Press an arrow to walk.',
  go: 'Now find the treasure!',
} as const

export const SAY = {
  look: 'Have a good look. Then press go.',
  walk: 'Find the treasure.',
  wall: 'That way is a hedge.',
  mud: 'Splash! Mud. Back you go.',
  found: 'You found the treasure!',
  locked: 'The gate is locked. Find the key first.',
  key: 'You got the key! The gate is open.',
} as const

export const LINES: readonly string[] = [...Object.values(LESSON), ...Object.values(SAY), ...chapterLines(CHAPTERS)]
