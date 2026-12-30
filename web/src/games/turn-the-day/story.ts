// Pure timeline builder turning a planned day into a rewindable `Sequence<DayFrame>`.

import { type Sequence, sequence, type SequenceClip } from '../../engine'
import { type Mood, placeForJob, type StageMode, type TownBeat, type TownDocument } from '../../town'
import { type Day, late, resolveBellTime } from './rules'

export type OutcomeKind = 'right' | 'late' | 'early' | 'wrong_half' | 'clash'

export type BellOutcome = {
  readonly index: number
  readonly job: string
  readonly rung: number
  readonly offBy: number
  readonly kind: OutcomeKind
  readonly placeId: string
  readonly note: string
}

export type DayFrame = {
  readonly activeIndex: number | null
  readonly headline: string
  readonly outcomes: readonly BellOutcome[]
  readonly beat: TownBeat
}

const BADGE_COLOUR: Readonly<Record<OutcomeKind, string>> = {
  right: '#34a853',
  late: '#e08d22',
  early: '#5d86c4',
  wrong_half: '#7a58b8',
  clash: '#d64040',
}

const STAGED_PLACES = new Set(['bakery', 'potion_shop', 'square', 'market_stall', 'bandstand', 'station'])

/** Classify every bell's outcome as pure data (right, late, early, wrong half, or clashing with another bell). */
export function planOutcome(day: Day, plan: readonly number[], town: TownDocument): BellOutcome[] {
  const resolved = plan.map((rung, index) => resolveBellTime(day, day.bells[index]!, rung))
  const clashing = new Set<number>()
  for (let i = 0; i < resolved.length; i += 1) {
    for (let j = i + 1; j < resolved.length; j += 1) {
      if (Math.abs(resolved[i]! - resolved[j]!) <= 10) {
        clashing.add(i)
        clashing.add(j)
      }
    }
  }

  return day.bells.map((bell, index) => {
    const rung = resolved[index]!
    const offBy = late(day, bell, rung)
    const place = placeForJob(town, bell.job)
    let kind: OutcomeKind = 'right'
    if (clashing.has(index) && offBy !== 0) kind = 'clash'
    else if (day.halves && Math.abs(offBy) >= 360) kind = 'wrong_half'
    else if (offBy > 0) kind = 'late'
    else if (offBy < 0) kind = 'early'
    return { index, job: bell.job, rung, offBy, kind, placeId: place.id, note: place.bell_note }
  })
}

const moodOf = (kind: OutcomeKind): Mood => {
  if (kind === 'right') return 'pleased'
  if (kind === 'early') return 'yawn'
  if (kind === 'clash' || kind === 'wrong_half') return 'startled'
  return 'grumpy'
}

const stageModeOf = (o: BellOutcome): StageMode => {
  if (o.kind === 'right') return 'on_time'
  if (o.kind === 'clash') return 'clash'
  if (o.kind === 'wrong_half')
    return o.placeId === 'square' || o.placeId === 'bandstand' || o.placeId === 'station' || o.offBy >= 0 ? 'wrong_half' : 'too_early'
  return o.offBy < 0 ? 'too_early' : 'too_late'
}

const lineFor = (o: BellOutcome): string => {
  if (o.placeId === 'bakery') {
    if (o.kind === 'right') return 'The bakery opens: warm bread for everyone!'
    if (o.kind === 'clash') return 'The bakery opens: buns everywhere — one thing at a time!'
    if (o.kind === 'wrong_half' && o.offBy > 0) return 'The bakery opens: wrong half of the day — everyone is yawning!'
    if (o.offBy < 0) return 'The bakery opens: nobody is awake yet, so Batch waves and eats a bun!'
    return 'The bakery opens: hungry customers queuing outside — Batch is dozing!'
  }
  if (o.placeId === 'potion_shop') {
    if (o.kind === 'right') return 'The potion shop opens: glowing brews for everyone!'
    if (o.kind === 'clash') return 'The potion shop opens: too many sparkles at once!'
    if (o.kind === 'wrong_half' && o.offBy > 0) return 'The potion shop opens: moonlight brews are floating outside the jar!'
    if (o.offBy < 0) return 'The potion shop opens: puff! That potion wasn’t quite settled yet!'
    return 'The potion shop opens: the shutters are down and Bramble is dozing!'
  }
  if (o.placeId === 'square') {
    if (o.kind === 'right') return 'The street lamps come on: Wick lights all four lamps right on the chime!'
    if (o.kind === 'clash') return 'The street lamps come on: flickering wildly — one bell at a time!'
    if (o.kind === 'wrong_half') return 'The street lamps come on: midday lamps? The moths are terribly confused!'
    if (o.offBy < 0) return 'The street lamps come on: the sun is still up, so Wick yawns and saves the oil!'
    return 'The street lamps come on: mind your toes in the dark — Wick lights them quick!'
  }
  if (o.placeId === 'market_stall') {
    if (o.kind === 'right') return 'The market opens: fresh crates and happy shoppers for Gideon!'
    if (o.kind === 'clash') return 'The market opens: tumbling carrots everywhere!'
    if (o.kind === 'wrong_half' && o.offBy > 0) return 'The market opens: late-night carrots under the stall lamp!'
    if (o.offBy < 0) return 'The market opens: empty crates and a big yawn from Gideon!'
    return 'The market opens: shoppers tapping their feet while Gideon dozes!'
  }
  if (o.placeId === 'bandstand') {
    if (o.kind === 'right') return 'The band practises: Percy leads a grand brass tune!'
    if (o.kind === 'clash') return 'The band practises: Kip booted a football right through the band!'
    if (o.kind === 'wrong_half') return 'The band practises: wrong half of the day — everyone yawns in tempo!'
    if (o.offBy < 0) return 'The band practises: too early — Percy yawns alone on the deck!'
    return 'The band practises: Duck and Hedgehog are waiting while Percy naps!'
  }
  if (o.placeId === 'station') {
    if (o.kind === 'right') return 'The train goes: all aboard with Cinder right on time!'
    if (o.kind === 'clash') return 'The train goes: buffers banging — hold the signal!'
    if (o.kind === 'wrong_half') return 'The train goes: wrong half of the day — sleepy passengers on the platform!'
    if (o.offBy < 0) return 'The train goes: the platform is empty, so Cinder lets out a smoky yawn!'
    return 'The train goes: hurry, Rusty and Edd just missed the whistle!'
  }
  if (o.kind === 'right') return `${o.job}: right on time!`
  if (o.kind === 'late') return `${o.job}: running late!`
  if (o.kind === 'early') return `${o.job}: way too early!`
  if (o.kind === 'wrong_half') return `${o.job}: wrong half of the day!`
  return `${o.job}: everything at once!`
}

const cueFor = (o: BellOutcome): string => {
  if (o.kind === 'clash') return o.placeId === 'bandstand' ? 'frogGiggle' : 'miss'
  if (o.placeId === 'bakery') {
    if (o.kind === 'right') return 'bakeryBell'
    if (o.offBy < 0) return 'bakerGiggle'
  }
  if (o.placeId === 'potion_shop') {
    if (o.kind === 'right') return 'potionStir'
    if (o.offBy < 0) return 'potionPop'
  }
  if (o.placeId === 'square') {
    if (o.kind === 'right') return 'rabbitCheer'
    if (o.kind !== 'wrong_half' && o.offBy < 0) return 'rabbitYawn'
  }
  if (o.placeId === 'market_stall') {
    if (o.kind === 'right') return 'goatCheer'
    if (o.offBy < 0) return 'goatYawn'
  }
  if (o.placeId === 'bandstand') {
    if (o.kind === 'right') return 'penguinCheer'
  }
  if (o.placeId === 'station') {
    if (o.kind === 'right') return 'dragonCheer'
    if (o.kind !== 'wrong_half' && o.offBy < 0) return 'dragonYawn'
  }
  return o.kind === 'right' ? `bell:${o.note}` : 'miss'
}

/** Build a pure, rewindable sequence running the town through every bell in chronological order. */
export function tellDay(day: Day, plan: readonly number[], town: TownDocument, free = false): Sequence<DayFrame> {
  const outcomes: BellOutcome[] = planOutcome(day, plan, town)
  const order = [...outcomes].sort((a, b) => a.rung - b.rung)
  const clips: SequenceClip<DayFrame>[] = []
  let prevNode = 'sq_center'
  let prevMinutes = day.start

  for (const item of order) {
    const place = town.places[item.placeId]!
    const staged = STAGED_PLACES.has(place.id)
    const startMin = prevMinutes
    const endMin = item.rung
    const fromNode = prevNode
    clips.push({
      seconds: staged ? 4.8 : 2.2,
      cues: [{ at: 0.45, name: cueFor(item) }],
      pose: progress => ({
        activeIndex: item.index,
        headline: staged ? lineFor(item) : free ? `${item.job}: ding dong!` : lineFor(item),
        outcomes,
        beat: {
          minutes: startMin + (endMin - startMin) * Math.min(1, progress * (staged ? 2.2 : 1.4)),
          focus: place.id,
          ...(staged
            ? { stage: { placeId: place.id, mode: stageModeOf(item), progress } }
            : {
                walker: {
                  fromNode,
                  toNode: place.approach_node_id,
                  progress: Math.min(1, progress * 1.5),
                  mood: progress > 0.65 ? moodOf(item.kind) : 'walk',
                },
                badge: { placeId: place.id, colour: BADGE_COLOUR[item.kind] },
              }),
        },
      }),
    })
    prevNode = place.approach_node_id
    prevMinutes = endMin
  }

  const allRight = outcomes.every(o => o.kind === 'right')
  clips.push({
    seconds: 1.4,
    cues: [{ at: 0.1, name: free || allRight ? 'cheer' : 'retry' }],
    pose: () => ({
      activeIndex: null,
      headline: free ? 'What a lovely day!' : allRight ? 'Every bell rang right on time!' : 'Fix the loose bells and pull again.',
      outcomes,
      beat: {
        minutes: prevMinutes,
        focus: 'overview',
        walker: {
          fromNode: prevNode,
          toNode: prevNode,
          progress: 1,
          mood: free || allRight ? 'pleased' : 'grumpy',
        },
      },
    }),
  })
  return sequence(clips)
}
