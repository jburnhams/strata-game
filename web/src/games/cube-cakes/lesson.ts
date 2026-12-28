// The first cake, with Pip: it starts with a mistake, so that something funny happens before anything has to be understood.
import type { Step } from '../../tutorial'

export const LESSON = {
  hello: 'Hello! I am Pip, the helpful glove. This is Batch. He bakes all night!',
  mice: 'Three mice want cake. One cube each, please!',
  pull: 'Pull the big handle. Let us see what comes out!',
  one: 'Oh! One cube. Two mice have none.',
  longer: 'Tap here to make the tin longer.',
  again: 'Two. Is that enough? Tap once more.',
  ready: 'One, two, three. A cube for every mouse. Pull the handle!',
  done: 'Ta-da! You baked it just right! If you are ever stuck, tap Batch.',
} as const

/** `baked` is how many cakes have come out of the tin so far, and `wide` where the lever is. The last step is over when the
 * right cake is served, which ends the lesson. */
export function lesson(wide: number, baked: number): readonly Step[] {
  return [
    { say: LESSON.hello, at: 'picture', mood: 'wave' },
    { say: LESSON.mice, at: 'picture' },
    { say: LESSON.pull, at: 'handle', todo: true, over: baked > 0 },
    { say: LESSON.one, at: 'picture' },
    { say: LESSON.longer, at: 'wide-up', todo: true, over: wide >= 2 },
    { say: LESSON.again, at: 'wide-up', todo: true, over: wide >= 3 },
    { say: LESSON.ready, at: 'handle', todo: true, over: false },
  ]
}
