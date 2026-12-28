import {
  ArrowBigUpDash,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BrickWall,
  ChevronsDown,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUp,
  type LucideIcon,
  Redo2,
  Repeat,
  RotateCcw,
  RotateCw,
  Split,
  Waves,
} from 'lucide-react'
import { type Card, timesOf } from './rules'

/** The picture of each card. */
export const ICONS: Record<Card, LucideIcon> = {
  up: ArrowUp,
  right: ArrowRight,
  down: ArrowDown,
  left: ArrowLeft,
  forward: ArrowBigUpDash,
  turn_left: RotateCcw,
  turn_right: RotateCw,
  jump: Redo2,
  up_two: ChevronsUp,
  right_two: ChevronsRight,
  down_two: ChevronsDown,
  left_two: ChevronsLeft,
  loop_2: Repeat,
  loop_3: Repeat,
  loop_4: Repeat,
  until: Repeat,
  if_low: Split,
}

/** What a card looks out for, in its corner. */
const LOOKS: Partial<Record<Card, LucideIcon>> = { until: BrickWall, if_low: Waves }

/** What is drawn on a card: its picture, and for a loop how many times or what stops it. */
export function Face({ card, className }: { card: Card; className?: string }) {
  const Icon = ICONS[card]
  const Looks = LOOKS[card]
  const times = Looks ? undefined : timesOf(card)
  return (
    <>
      <Icon aria-hidden className={className} />
      {times && (
        <span aria-hidden data-corner className="absolute end-1 bottom-0 text-lg leading-tight font-bold">
          {times}
        </span>
      )}
      {Looks && <Looks aria-hidden data-corner className="absolute end-0.5 bottom-0.5 size-4!" />}
    </>
  )
}
