// Every line the game can say, for any job there is, so that all of it is recorded before anybody hears it.
import { chapterLines } from '../../chapters'
import { CHAPTERS } from './chapters'
import { LESSON } from './lesson'
import {
  ALL_IN,
  CALLED,
  firstStop,
  goes,
  GRUMBLES,
  inTheWay,
  LOOK,
  MISHAPS,
  NO_ROOM,
  PLACES,
  phrases,
  RIGHT,
  stuck,
  waiting,
} from './words'

const cargo = Object.keys(CALLED)
const places = Object.keys(PLACES)

export const PARTS = [
  ...places.map(firstStop),
  ...cargo.flatMap(one => [waiting(one), inTheWay(one), goes(one), ...places.map(place => stuck(one, place))]),
]

export const LINES = [
  ...chapterLines(CHAPTERS),
  ...Object.values(LESSON),
  ALL_IN,
  NO_ROOM,
  LOOK,
  ...RIGHT,
  ...GRUMBLES,
  ...MISHAPS,
].flatMap(phrases)
