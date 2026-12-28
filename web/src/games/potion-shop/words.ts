// Everything Potion Shop says. What is said is about the potion, never about the person.
import type { Order, Thing } from './rules'

/** "Six scoops of cloud, please!" in the pieces it is asked in. */
export function asks(order: Order): string {
  const wants = order.parts.map(({ thing, asked }) => `${spoken(asked)} of ${thing}`)
  const warm = order.warmth === null ? '' : `, at ${order.warmth} degrees`
  return `${capital(wants.join(' and '))}${warm}, please!`
}

/** What Bramble says as she pours it herself. */
export const watch = (order: Order) => `Watch. ${asks(order).replace(', please!', '.')}`

const PARTS: Readonly<Record<string, number>> = { quarter: 4, third: 3, fifth: 5 }
const COUNTS = ['a', 'two', 'three', 'four', 'five']

/** A part that is asked for as a fraction, as so many of so many equal slices of a pie. Any other has none. */
export function slices(asked: string): readonly [count: number, of: number] | null {
  if (asked.startsWith('half ')) return [1, 2]
  if (asked === 'a full jug') return [2, 2] // on the jug where it is learnt that two halves are the whole
  const [, count, part] = /^(\w+) (quarter|third|fifth)s? of /.exec(asked) ?? []
  return part ? [COUNTS.indexOf(count!) + 1, PARTS[part]!] : null
}

/** Units as they are said. */
export const spoken = (text: string) => text.replace(/\bml\b/, 'millilitres')

/** An order in the pieces it is recorded in, so that a few hundred clips say every order there is. */
export const phrases = (text: string) =>
  text.split(
    /(?<=^Watch\.) |(?<=please!) | (?=of (?:giggles|moonlight|wobble|thunder|rainbow|cloud|feathers|echo)\b|and \d(?!\d* on the)|at \d|please)/,
  )

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const NAMES: Record<Thing, string> = {
  giggles: 'Giggles',
  moonlight: 'Moonlight',
  wobble: 'Wobble',
  thunder: 'Thunder',
  rainbow: 'Rainbow',
  cloud: 'Cloud',
  feathers: 'Feathers',
  echo: 'Echo',
}

/** What a thing in the shop is called when it is pressed or a mouse rests on it, for players who cannot read. */
export const CALLED = {
  ladle: 'The ladle. It takes some out.',
  dragon: 'The dragon. He makes it warmer.',
  penguin: 'The penguin. She makes it colder.',
  lever: 'The lever. Pull it when the potion is ready.',
  bramble: 'Help from Bramble.',
  bottle: 'A bottle.',
  book: 'A book.',
  cactus: 'A cactus.',
} as const

/** What Bramble says once everyone in a run is served, and the shop is there to play in. */
export const SERVED = 'Everybody is served! Now mix anything you like, just for fun.'

/** And what she says when that is all somebody came for. */
export const MIX = 'Mix anything you like, just for fun.'

export const COLD = ['F-f-frosty.', 'I think my potion has gone solid.']
export const HOT = ['A little warm, that one.', 'I have met your ceiling.']

export const HAPPY = ['Exactly what I asked for.', 'Oh, that is lovely.', 'Perfect. I feel ridiculous.', 'I shall tell everybody.']

/** What a customer has to say about too little and too much. */
export const GRUMBLES: Record<Thing, { readonly little: readonly string[]; readonly much: readonly string[] }> = {
  cloud: {
    little: ['Was that it? I hopped.', 'I nearly floated. Nearly.'],
    much: ['I would like to come down now.', 'I did say less than that.'],
  },
  giggles: { little: ['Hm.', 'That was only half funny.'], much: ['Oh, stop! My tummy!', 'Too funny. Far too funny.'] },
  moonlight: {
    little: ['Only one ear is glowing.', 'I am a bit dim.'],
    much: ['Who put the lights out?', 'I can see through my eyelids.'],
  },
  wobble: { little: ['My knee did something.', 'Barely a jiggle.'], much: ['Is it the floor, or is it me?', 'Make the walls stop.'] },
  thunder: { little: ['Pardon me.', 'That was a burp.'], much: ['My hat! Has anyone seen my hat?', 'I did not ask for weather.'] },
  rainbow: {
    little: ['One stripy toe. Thank you.', 'I can hardly see any stripes.'],
    much: ['It is on the walls.', 'I have gone over the edges.'],
  },
  feathers: { little: ['One feather. How grand.', 'I am still mostly me.'], much: ['I appear to be a cushion.', 'I cannot find my feet.'] },
  echo: { little: ['Hello? Hello?', 'It only said it twice.'], much: ['Which one of us is paying?', 'There are too many of me.'] },
}
