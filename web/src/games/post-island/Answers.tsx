import { Check, DoorClosed, Flame, Footprints, House, Waves, X } from 'lucide-react'
import type { ComponentType, CSSProperties, ReactNode, SVGProps } from 'react'
import { CARD_NAMES } from './cards'
import { Face } from './Face'
import { Fallen } from './Fallen'
import { type Guessable, outcomesFor } from './reading'
import type { Level } from './rules'
import { DOOR_COLOURS, type DoorMark, DOORS } from './scene'
import { OUTCOME_NAMES, YES_NO } from './words'

/** The colour of a door, with words that show up on it. */
export const paint = (mark: string) => ({ backgroundColor: DOOR_COLOURS[mark], color: mark === 'C' ? '#1c1917' : '#ffffff' })

const PICTURES: Record<Guessable, ComponentType<SVGProps<SVGSVGElement>>> = {
  there: House,
  short: Footprints,
  splash: Waves,
  bump: Fallen,
  caught: Flame,
}

type Choice = { readonly id: string; readonly name: string; readonly picture?: ReactNode; readonly style?: CSSProperties }

/** What there is to choose from. */
function choicesFor(level: Level): readonly Choice[] {
  if (level.asks === 'works')
    return [
      { id: 'yes', name: YES_NO[0], picture: <Check aria-hidden />, style: { backgroundColor: '#15803d', color: '#ffffff' } },
      { id: 'no', name: YES_NO[1], picture: <X aria-hidden />, style: { backgroundColor: '#b91c1c', color: '#ffffff' } },
    ]
  if (level.asks === 'end')
    return outcomesFor(level).map(id => {
      const Picture = PICTURES[id]
      return { id, name: OUTCOME_NAMES[id], picture: <Picture aria-hidden /> }
    })
  if (level.asks === 'gap')
    return level.choices!.map(id => {
      // As on the card itself, with how many times for a loop.
      const picture = (
        <span className="relative grid size-[clamp(2rem,9dvh,4rem)] shrink place-items-center [&>svg]:size-full">
          <Face card={id} />
        </span>
      )
      return { id, name: CARD_NAMES[id], picture }
    })
  return (Object.keys(DOORS) as DoorMark[]).map(mark => ({
    id: mark,
    name: DOORS[mark],
    picture: <DoorClosed aria-hidden />,
    style: paint(mark),
  }))
}

const GROUPS = {
  door: 'Which door?',
  miss: 'Which door?',
  works: 'Yes or no?',
  end: 'What will happen?',
  gap: 'Which card is missing?',
}

/** The answers to a question about a plan, each a button. Where the answer is a card, it is one of the plan's own. */
export function Answers({ level, guess, onAnswer }: { level: Level; guess: string | null; onAnswer: (id: string) => void }) {
  if (!level.asks || level.asks === 'card' || level.asks === 'extra') return null
  return (
    <div
      data-teach="answers"
      role="group"
      aria-label={GROUPS[level.asks]}
      className="flex flex-wrap gap-3 col-start-1 col-end-3 row-start-3 landscape:col-end-2 landscape:col-start-2 landscape:row-end-4 landscape:row-start-2 landscape:min-h-0 landscape:flex-col landscape:flex-nowrap landscape:justify-center landscape:gap-1"
    >
      {choicesFor(level).map(({ id, name, picture, style }) => (
        <button
          key={id}
          type="button"
          // Not the number drawn on a loop as well.
          aria-label={name}
          data-say={name}
          aria-pressed={guess === id}
          onClick={() => onAnswer(id)}
          style={style}
          // A big picture with its name small under it: the picture is what is chosen by.
          className={`flex min-h-20 min-w-24 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1 text-center font-bold leading-tight outline-offset-2 type-body-sm aria-pressed:ring-4 aria-pressed:ring-foreground aria-pressed:ring-offset-2 landscape:min-h-0 [&>svg]:size-[clamp(2rem,9dvh,4rem)] [&>svg]:shrink ${
            style ? '' : 'border-2 border-border bg-background text-foreground'
          }`}
        >
          {picture}
          {name}
        </button>
      ))}
    </div>
  )
}
