// Dot's 4-stage hint helper, matching the table in `games/turn-the-day/README.md`.

import { type Day, looseBells, slip, type SlipKind, spokenTime } from './rules'

export type VisualHint = 'none' | 'snail_hare' | 'sun_moon' | 'arrow' | 'hour' | 'to_oclock' | 'count_on'

export type HelpAdvice = {
  readonly say: string
  readonly visual: VisualHint
  readonly focusBell: number | null
  readonly demoTime: number | null
  readonly solvedPlan: readonly number[] | null
  readonly helped: boolean
}

const SLIP_ADVICE: Readonly<Record<SlipKind, { readonly say: string; readonly visual: VisualHint }>> = {
  'hands swapped': { say: 'The snail is the short hand for the hour. The hare is the long hand for the minutes.', visual: 'snail_hare' },
  'wrong hour': { say: 'Check where the short hand just left from.', visual: 'hour' },
  'past and to': { say: 'Count how long it is to the next o’clock.', visual: 'to_oclock' },
  'other half of the day': { say: 'Right clock face! Now pick morning or evening.', visual: 'sun_moon' },
  'did not count on': { say: 'That is when the first bell rings. Now count on from there.', visual: 'count_on' },
  'went the wrong way': { say: 'Check the arrow on the chain: before or after?', visual: 'arrow' },
  'follows a wrong one': { say: 'You counted on rightly. Look at the first bell first.', visual: 'none' },
}

export function helpFor(day: Day, plan: readonly number[], stage: number): HelpAdvice {
  const loose = looseBells(day, plan)
  if (loose.length === 0) {
    return {
      say: 'All bells look ready — pull the lever!',
      visual: 'none',
      focusBell: null,
      demoTime: null,
      solvedPlan: null,
      helped: false,
    }
  }
  const first = loose[0]!
  const bell = day.bells[first]!

  if (stage <= 1) {
    return {
      say:
        loose.length === 1
          ? 'One bell swung loose. Mend it and pull again.'
          : `${loose.length} bells swung loose. The right ones stayed on their hooks.`,
      visual: 'none',
      focusBell: first,
      demoTime: null,
      solvedPlan: null,
      helped: false,
    }
  }

  if (stage === 2) {
    const kind = slip(day, first, plan)
    const tip = kind ? SLIP_ADVICE[kind] : { say: `Try checking "${bell.says}" again.`, visual: 'none' as VisualHint }
    return { say: tip.say, visual: tip.visual, focusBell: first, demoTime: null, solvedPlan: null, helped: false }
  }

  if (stage === 3) {
    return {
      say: `Watch Dot turn to ${spokenTime(bell.answer)}. Now hang bell ${first + 1}.`,
      visual: 'none',
      focusBell: first,
      demoTime: bell.answer,
      solvedPlan: null,
      helped: true,
    }
  }

  return {
    say: 'Dot has hung every bell. Pull the lever to watch the day!',
    visual: 'none',
    focusBell: null,
    demoTime: null,
    solvedPlan: day.bells.map(b => b.answer),
    helped: true,
  }
}
