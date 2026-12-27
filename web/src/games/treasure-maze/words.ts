// Every line the maze says, whole, so each has its clip.
import chapters from './chapters.json'

export const CHAPTERS: readonly { readonly id: string; readonly title: string; readonly hint: string }[] = chapters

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
} as const

export const opening = (id: string) => {
  const { title, hint } = CHAPTERS.find(chapter => chapter.id === id)!
  return `${title}. ${hint}`
}

export const LINES: readonly string[] = [...Object.values(LESSON), ...Object.values(SAY), ...CHAPTERS.map(({ id }) => opening(id))]
