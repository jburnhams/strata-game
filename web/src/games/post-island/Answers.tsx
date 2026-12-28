import { BrickWall, Check, Flame, Footprints, House, type LucideIcon, Waves, X } from 'lucide-react'
import type { CSSProperties } from 'react'
import { type Guessable, outcomesFor } from './reading'
import type { Level } from './rules'
import { DOOR_COLOURS, type DoorMark, DOORS } from './scene'
import { OUTCOME_NAMES, YES_NO } from './words'

/** The colour of a door, with words that show up on it. */
export const paint = (mark: string) => ({ backgroundColor: DOOR_COLOURS[mark], color: mark === 'C' ? '#1c1917' : '#ffffff' })

const PICTURES: Record<Guessable, LucideIcon> = { there: House, short: Footprints, splash: Waves, bump: BrickWall, caught: Flame }

type Choice = { readonly id: string; readonly name: string; readonly picture?: LucideIcon; readonly style?: CSSProperties }

/** What there is to choose from. Where the answer is a card, it is one of the plan's own. */
function choicesFor(level: Level): readonly Choice[] {
  if (level.asks === 'card') return []
  if (level.asks === 'works')
    return [
      { id: 'yes', name: YES_NO[0], picture: Check, style: { backgroundColor: '#15803d', color: '#ffffff' } },
      { id: 'no', name: YES_NO[1], picture: X, style: { backgroundColor: '#b91c1c', color: '#ffffff' } },
    ]
  if (level.asks === 'end') return outcomesFor(level).map(id => ({ id, name: OUTCOME_NAMES[id], picture: PICTURES[id] }))
  return (Object.keys(DOORS) as DoorMark[]).map(mark => ({ id: mark, name: DOORS[mark], style: paint(mark) }))
}

const GROUPS = { door: 'Which door?', miss: 'Which door?', works: 'Yes or no?', end: 'What will happen?' }

/** The answers to a question about a plan, each a button. */
export function Answers({
  level,
  guess,
  wide,
  onAnswer,
}: {
  level: Level
  guess: string | null
  wide: boolean
  onAnswer: (id: string) => void
}) {
  if (!level.asks || level.asks === 'card') return null
  return (
    <div
      role="group"
      aria-label={GROUPS[level.asks]}
      className={`flex flex-wrap gap-3 ${wide ? 'col-start-1 col-end-3 row-start-3 landscape:col-end-2 landscape:col-start-2 landscape:row-end-4 landscape:row-start-2 landscape:min-h-0 landscape:flex-col landscape:flex-nowrap landscape:justify-center landscape:gap-1' : ''}`}
    >
      {choicesFor(level).map(({ id, name, picture: Picture, style }) => (
        <button
          key={id}
          type="button"
          aria-pressed={guess === id}
          onClick={() => onAnswer(id)}
          style={style}
          className={`flex min-w-32 flex-1 cursor-pointer items-center justify-center gap-2 rounded-control outline-offset-2 aria-pressed:ring-4 aria-pressed:ring-foreground aria-pressed:ring-offset-2 [&>svg]:size-7 [&>svg]:shrink-0 ${
            // Five answers have to fit down the side of a phone held sideways, still big enough to press.
            style
              ? `min-h-16 type-title ${wide ? 'landscape:min-h-11' : ''}`
              : `min-h-14 border-2 border-border bg-background px-2 text-foreground ${wide ? 'type-body-sm font-bold landscape:min-h-11' : 'type-heading'}`
          }`}
        >
          {Picture && <Picture aria-hidden />}
          {name}
        </button>
      ))}
    </div>
  )
}
