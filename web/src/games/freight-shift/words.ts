// What is said and shown. Every sentence is a clip of its own, so that a line is joined from a few of them.
import type { Job } from './rules'

/** What each piece of cargo is called. */
export const CALLED: Record<string, string> = {
  piano: 'piano',
  'chaise-sofa': 'long red sofa',
  'corner-desk': 'corner desk',
  'corner-counter': 'cake counter',
  'curly-seat': 'curly seat',
  'stage-plane': 'aeroplane',
  canoe: 'canoe',
  bench: 'bench',
  'long-bench': 'long bench',
  sofa: 'sofa',
  'corner-seat': 'yellow corner seat',
  'corner-seat-b': 'green corner seat',
  crate: 'crate',
  'tea-chest': 'tea chest',
  harp: 'harp',
  'bread-trolley': 'bread trolley',
  wardrobe: 'wardrobe',
  'rolled-rug': 'rug',
  'trunk-mask': 'mask trunk',
  'trunk-drum': 'drum trunk',
  'trunk-crown': 'crown trunk',
}

export const PLACES: Record<string, string> = { theatre: 'theatre', bakery: 'bakery', school: 'school' }

export const ALL_IN = 'Can you get it all in?'
export const INTO_THE_VAN = 'Then press Dispatch.'
export const firstStop = (place: string) => `First stop, the ${PLACES[place]}.`
export const asks = (job: Job) => (job.stops.length ? `${firstStop(job.stops[0]!)} ${ALL_IN}` : ALL_IN)

export const waiting = (cargo: string) => `The ${CALLED[cargo]} still has to travel.`
export const inTheWay = (cargo: string) => `The ${CALLED[cargo]} is in the way.`
export const stuck = (cargo: string, place: string) => `The ${CALLED[cargo]} cannot get out at the ${PLACES[place]}.`
export const goes = (cargo: string) => `Try the ${CALLED[cargo]} here.`
export const NO_ROOM = 'It will not go there.'
export const GRUMBLES = ['Oi! You forgot something!', 'I am not driving off without that!', 'Hey! What about this one?'] as const
export const MISHAPS = ['Ouch! Mind the furniture!', 'Whoops! Not on the cab!'] as const
export const LOOK = 'Look at the space that is left.'

export const RIGHT = ['All aboard. Off it goes!', 'A neat load. Lovely.', 'That is how to pack a van!'] as const

/** A line in its sentences, each of which has its own clip. */
export const phrases = (text: string) => text.split(/(?<=[.!?])\s+/)
