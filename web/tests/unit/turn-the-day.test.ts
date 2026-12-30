import { describe, expect, it, vi } from 'vite-plus/test'
import { playBellNote, soundUrls } from '../../src/games/turn-the-day/assets'
import { CHAPTERS, LEVELS } from '../../src/games/turn-the-day/chapters'
import { helpFor } from '../../src/games/turn-the-day/help'
import {
  type Day,
  formatClock,
  judge,
  jumpHour,
  late,
  looseBells,
  slip,
  spokenTime,
  stepTime,
  toggleHalf,
} from '../../src/games/turn-the-day/rules'
import { planOutcome, tellDay } from '../../src/games/turn-the-day/story'
import { FIXED_LINES } from '../../src/games/turn-the-day/words'
import made from '../../src/mocks/turn-the-day-runs.json'
import { TURN_THE_DAY_TOWN } from '../../src/town'

describe('Turn the Day rules parity with Python', () => {
  it('matches every judged row in turn-the-day-runs.json', () => {
    for (const row of made.judged) {
      const run = made.runs[row.level - 1]!
      const day = run.puzzles[row.day]!.puzzle as unknown as Day
      expect(judge(day, row.plan)).toEqual(row.late)
      expect(day.bells.map((_b, idx) => slip(day, idx, row.plan))).toEqual(row.slips)
    }
  })

  it('handles looseBells, stepTime, jumpHour, toggleHalf, formatClock, and spokenTime', () => {
    const chain: Day = {
      id: 'c',
      name: 'Chain',
      bells: [
        { job: 'Breakfast', says: 'Breakfast is at eight.', answer: 480, ask: 'at', ticket: '', to: null, gap: 0 },
        { job: 'The market opens', says: 'Market an hour after breakfast.', answer: 540, ask: 'after', ticket: '', to: 0, gap: 60 },
      ],
      step: 30,
      halves: false,
      start: 0,
      steps: 2,
    }
    expect(looseBells(chain, [540, 600])).toEqual([0])
    expect(looseBells(chain, [480, 480])).toEqual([1])
    expect(late(chain, chain.bells[0]!, 480)).toBe(0)
    expect(stepTime(0, -1, 30)).toBe(1410)
    expect(stepTime(690, 1, 30)).toBe(720)
    expect(stepTime(1410, 1, 30)).toBe(0)
    expect(jumpHour(0, -1)).toBe(1380)
    expect(jumpHour(660, 1)).toBe(720)
    expect(jumpHour(1380, 1)).toBe(0)
    expect(toggleHalf(480)).toBe(1200)
    expect(toggleHalf(1200)).toBe(480)
    expect(formatClock(0, true)).toBe('12:00 am')
    expect(formatClock(720, true)).toBe('12:00 pm')
    expect(formatClock(1165, true)).toBe('7:25 pm')
    expect(formatClock(480, false)).toBe('8:00')
    expect(spokenTime(480)).toBe("eight o'clock")
    expect(spokenTime(495)).toBe('quarter past eight')
    expect(spokenTime(492)).toBe('12 minutes past eight')
    expect(spokenTime(525)).toBe('quarter to nine')
    expect(spokenTime(528)).toBe('12 minutes to nine')
  })

  it('covers all edge branches of helpFor', () => {
    const d: Day = {
      id: 'h',
      name: 'Help',
      bells: [
        { job: 'Breakfast', says: 'Breakfast at eight.', answer: 480, ask: 'at', ticket: '', to: null, gap: 0 },
        { job: 'Tea', says: 'Tea at four.', answer: 240, ask: 'at', ticket: '', to: null, gap: 0 },
      ],
      step: 30,
      halves: true,
      start: 0,
      steps: 1,
    }
    expect(helpFor(d, [480, 240], 1).say).toBe('All bells look ready — pull the lever!')
    expect(helpFor(d, [480, 300], 1).say).toContain('One bell')
    expect(helpFor(d, [540, 300], 1).say).toContain('2 bells')
    expect(helpFor(d, [1200, 240], 2).visual).toBe('sun_moon')
    expect(helpFor(d, [60, 240], 2).visual).toBe('none')
    expect(helpFor(d, [540, 240], 3).demoTime).toBe(480)
    expect(helpFor(d, [540, 240], 4).solvedPlan).toEqual([480, 240])
  })

  it('classifies outcomes and builds pure rewindable story sequences', () => {
    const d: Day = {
      id: 's',
      name: 'Story',
      bells: [
        { job: 'The bakery opens', says: 'a', answer: 420, ask: 'at', ticket: '', to: null, gap: 0 },
        { job: 'School starts', says: 'b', answer: 540, ask: 'at', ticket: '', to: null, gap: 0 },
        { job: 'The ferry sails', says: 'c', answer: 660, ask: 'at', ticket: '', to: null, gap: 0 },
        { job: 'The show starts', says: 'd', answer: 1140, ask: 'at', ticket: '', to: null, gap: 0 },
        { job: 'Football', says: 'e', answer: 900, ask: 'at', ticket: '', to: null, gap: 0 },
      ],
      step: 5,
      halves: true,
      start: 360,
      steps: 1,
    }
    const rightOutcomes = planOutcome(d, [420, 540, 660, 1140, 900], TURN_THE_DAY_TOWN)
    expect(rightOutcomes.every(o => o.kind === 'right')).toBe(true)
    const rightStory = tellDay(d, [420, 540, 660, 1140, 900], TURN_THE_DAY_TOWN)
    expect(rightStory.sample(0).headline).toBe('The bakery opens: warm bread for everyone!')
    expect(rightStory.sample(0).beat.stage).toMatchObject({ placeId: 'bakery', mode: 'on_time' })
    expect(rightStory.sample(4.8).beat.walker?.mood).toBe('walk')
    expect(rightStory.sample(6.8).beat.walker?.mood).toBe('pleased')
    expect(rightStory.sample(rightStory.duration).headline).toBe('Every bell rang right on time!')

    const wrongOutcomes = planOutcome(d, [420, 560, 480, 420, 565], TURN_THE_DAY_TOWN)
    expect(wrongOutcomes.map(o => o.kind)).toEqual(['right', 'clash', 'early', 'clash', 'clash'])
    const lateWrong = planOutcome({ ...d, halves: false }, [420, 560, 660, 1140, 960], TURN_THE_DAY_TOWN)
    expect(lateWrong.map(o => o.kind)).toEqual(['right', 'late', 'right', 'right', 'late'])
    // When halves=false, bells entered in the opposite half replay in the intended half and chronological order.
    const books: Day = {
      id: 'time-books',
      name: 'Milk and books',
      bells: [
        { job: 'The milk comes', says: 'a', answer: 420, ask: 'at', ticket: '', to: null, gap: 0 },
        { job: 'The library opens', says: 'b', answer: 600, ask: 'at', ticket: '', to: null, gap: 0 },
      ],
      step: 60,
      halves: false,
      start: 0,
      steps: 1,
    }
    const booksStory = tellDay(books, [1140, 600], TURN_THE_DAY_TOWN)
    expect(booksStory.sample(0).outcomes.map(o => [o.kind, o.rung])).toEqual([
      ['right', 420],
      ['right', 600],
    ])
    expect(booksStory.sample(0).headline).toBe('The milk comes: right on time!')
    // Two bells hung on the same face hour (2:00) resolve 12 hours apart (2 am and 2 pm) so they must not clash.
    expect(planOutcome(books, [120, 120], TURN_THE_DAY_TOWN).map(o => [o.kind, o.rung])).toEqual([
      ['early', 120],
      ['late', 840],
    ])
    const wrongHalf = planOutcome(d, [420, 540, 660, 420 + 0, 900], TURN_THE_DAY_TOWN)
    expect(wrongHalf[3]!.kind).toBe('clash')
    const pureWrongHalf = planOutcome(d, [420, 540, 660, 300, 900], TURN_THE_DAY_TOWN)
    expect(pureWrongHalf[3]!.kind).toBe('wrong_half')

    const wrongStory = tellDay(d, [420, 560, 480, 300, 900], TURN_THE_DAY_TOWN)
    expect(wrongStory.sample(wrongStory.duration).headline).toBe('Fix the loose bells and pull again.')
    expect(wrongStory.sample(2.0).beat.walker?.mood).toBe('startled')
    expect(wrongStory.sample(4.2).beat.stage).toMatchObject({ placeId: 'bakery', mode: 'on_time' })
    expect(wrongStory.sample(9.0).beat.walker?.mood).toBe('yawn')
    expect(wrongStory.sample(11.2).beat.walker?.mood).toBe('grumpy')
    expect(wrongStory.sample(wrongStory.duration).beat.walker?.mood).toBe('grumpy')

    const earlyBakery = tellDay({ ...d, bells: [d.bells[0]!] }, [300], TURN_THE_DAY_TOWN)
    expect(earlyBakery.sample(0).beat.stage).toMatchObject({ placeId: 'bakery', mode: 'too_early' })
    expect(earlyBakery.sample(0).headline).toBe('The bakery opens: nobody is awake yet, so Batch waves and eats a bun!')

    const lateBakery = tellDay({ ...d, bells: [d.bells[0]!] }, [540], TURN_THE_DAY_TOWN)
    expect(lateBakery.sample(0).beat.stage).toMatchObject({ placeId: 'bakery', mode: 'too_late' })
    expect(lateBakery.sample(0).headline).toBe('The bakery opens: hungry customers queuing outside — Batch is dozing!')

    const wrongHalfBakery = tellDay({ ...d, bells: [d.bells[0]!] }, [1140], TURN_THE_DAY_TOWN)
    expect(wrongHalfBakery.sample(0).beat.stage).toMatchObject({ placeId: 'bakery', mode: 'wrong_half' })
    expect(wrongHalfBakery.sample(0).headline).toBe('The bakery opens: wrong half of the day — everyone is yawning!')

    // Midnight (rung=0) on the 7am bakery puzzle is wrong_half AND early (offBy=-420), so feedback stays too_early.
    const earlyWrongHalfBakery = tellDay({ ...d, bells: [d.bells[0]!] }, [0], TURN_THE_DAY_TOWN)
    expect(earlyWrongHalfBakery.sample(0).outcomes[0]!.kind).toBe('wrong_half')
    expect(earlyWrongHalfBakery.sample(0).beat.stage).toMatchObject({ placeId: 'bakery', mode: 'too_early' })
    expect(earlyWrongHalfBakery.sample(0).headline).toBe('The bakery opens: nobody is awake yet, so Batch waves and eats a bun!')

    const clashBakery = tellDay({ ...d, bells: [d.bells[0]!, d.bells[1]!] }, [540, 540], TURN_THE_DAY_TOWN)
    expect(clashBakery.sample(0).beat.stage).toMatchObject({ placeId: 'bakery', mode: 'clash' })
    expect(clashBakery.sample(0).headline).toBe('The bakery opens: buns everywhere — one thing at a time!')

    const potionBell: Day = {
      ...d,
      bells: [{ job: 'The potion shop opens', says: 'p', answer: 540, ask: 'at', ticket: '', to: null, gap: 0 }],
    }
    expect(tellDay(potionBell, [540], TURN_THE_DAY_TOWN).sample(0).headline).toBe('The potion shop opens: glowing brews for everyone!')
    expect(tellDay(potionBell, [300], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The potion shop opens: puff! That potion wasn’t quite settled yet!',
    )
    expect(tellDay(potionBell, [660], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The potion shop opens: the shutters are down and Bramble is dozing!',
    )
    expect(tellDay(potionBell, [1260], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The potion shop opens: moonlight brews are floating outside the jar!',
    )
    const clashPotion = tellDay({ ...d, bells: [potionBell.bells[0]!, d.bells[1]!] }, [545, 545], TURN_THE_DAY_TOWN)
    expect(clashPotion.sample(0).headline).toBe('The potion shop opens: too many sparkles at once!')

    const squareBell: Day = {
      ...d,
      bells: [{ job: 'The street lamps come on', says: 's', answer: 1140, ask: 'at', ticket: '', to: null, gap: 0 }],
    }
    expect(tellDay(squareBell, [1140], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The street lamps come on: Wick lights all four lamps right on the chime!',
    )
    expect(tellDay(squareBell, [1140], TURN_THE_DAY_TOWN).cuesIn(0, 4.8)).toContain('rabbitCheer')
    expect(tellDay(squareBell, [960], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The street lamps come on: the sun is still up, so Wick yawns and saves the oil!',
    )
    expect(tellDay(squareBell, [960], TURN_THE_DAY_TOWN).cuesIn(0, 4.8)).toContain('rabbitYawn')
    expect(tellDay(squareBell, [1260], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The street lamps come on: mind your toes in the dark — Wick lights them quick!',
    )
    expect(tellDay(squareBell, [420], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The street lamps come on: midday lamps? The moths are terribly confused!',
    )
    expect(tellDay(squareBell, [420], TURN_THE_DAY_TOWN).sample(0).beat.stage).toMatchObject({ placeId: 'square', mode: 'wrong_half' })
    expect(tellDay(squareBell, [420], TURN_THE_DAY_TOWN).cuesIn(0, 4.8)).toContain('miss')
    const clashSquare = tellDay({ ...d, bells: [squareBell.bells[0]!, d.bells[1]!] }, [960, 960], TURN_THE_DAY_TOWN)
    expect(clashSquare.sample(0).headline).toBe('The street lamps come on: flickering wildly — one bell at a time!')
    expect(clashSquare.cuesIn(0, 4.8)).toContain('miss')

    const marketBell: Day = {
      ...d,
      bells: [{ job: 'The market opens', says: 'm', answer: 480, ask: 'at', ticket: '', to: null, gap: 0 }],
    }
    expect(tellDay(marketBell, [480], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The market opens: fresh crates and happy shoppers for Gideon!',
    )
    expect(tellDay(marketBell, [480], TURN_THE_DAY_TOWN).cuesIn(0, 4.8)).toContain('goatCheer')
    expect(tellDay(marketBell, [300], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The market opens: empty crates and a big yawn from Gideon!',
    )
    expect(tellDay(marketBell, [300], TURN_THE_DAY_TOWN).cuesIn(0, 4.8)).toContain('goatYawn')
    expect(tellDay(marketBell, [600], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The market opens: shoppers tapping their feet while Gideon dozes!',
    )
    expect(tellDay(marketBell, [1200], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The market opens: late-night carrots under the stall lamp!',
    )
    const clashMarket = tellDay({ ...d, bells: [marketBell.bells[0]!, d.bells[1]!] }, [485, 485], TURN_THE_DAY_TOWN)
    expect(clashMarket.sample(0).headline).toBe('The market opens: tumbling carrots everywhere!')

    const bandBell: Day = {
      ...d,
      bells: [{ job: 'The band practises', says: 'b', answer: 660, ask: 'at', ticket: '', to: null, gap: 0 }],
    }
    expect(tellDay(bandBell, [660], TURN_THE_DAY_TOWN).sample(0).headline).toBe('The band practises: Percy leads a grand brass tune!')
    expect(tellDay(bandBell, [660], TURN_THE_DAY_TOWN).cuesIn(0, 4.8)).toContain('penguinCheer')
    expect(tellDay(bandBell, [540], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The band practises: too early — Percy yawns alone on the deck!',
    )
    expect(tellDay(bandBell, [780], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The band practises: Duck and Hedgehog are waiting while Percy naps!',
    )
    // Wrong half works in both AM->PM (+720) and PM->AM (-720) directions.
    expect(tellDay(bandBell, [1380], TURN_THE_DAY_TOWN).sample(0).beat.stage).toMatchObject({ placeId: 'bandstand', mode: 'wrong_half' })
    expect(tellDay(bandBell, [1380], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The band practises: wrong half of the day — everyone yawns in tempo!',
    )
    const pmBandBell: Day = {
      ...d,
      bells: [{ job: 'The band practises', says: 'b', answer: 870, ask: 'at', ticket: '', to: null, gap: 0 }],
    }
    expect(tellDay(pmBandBell, [150], TURN_THE_DAY_TOWN).sample(0).beat.stage).toMatchObject({ placeId: 'bandstand', mode: 'wrong_half' })
    expect(tellDay(pmBandBell, [150], TURN_THE_DAY_TOWN).cuesIn(0, 4.8)).toContain('miss')
    const clashBand = tellDay({ ...d, bells: [bandBell.bells[0]!, d.bells[1]!] }, [690, 690], TURN_THE_DAY_TOWN)
    expect(clashBand.sample(0).headline).toBe('The band practises: Kip booted a football right through the band!')
    expect(clashBand.cuesIn(0, 4.8)).toContain('frogGiggle')

    const trainBell: Day = {
      ...d,
      bells: [{ job: 'The train goes', says: 't', answer: 840, ask: 'at', ticket: '', to: null, gap: 0 }],
    }
    expect(tellDay(trainBell, [840], TURN_THE_DAY_TOWN).sample(0).headline).toBe('The train goes: all aboard with Cinder right on time!')
    expect(tellDay(trainBell, [840], TURN_THE_DAY_TOWN).cuesIn(0, 4.8)).toContain('dragonCheer')
    expect(tellDay(trainBell, [600], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The train goes: the platform is empty, so Cinder lets out a smoky yawn!',
    )
    expect(tellDay(trainBell, [600], TURN_THE_DAY_TOWN).cuesIn(0, 4.8)).toContain('dragonYawn')
    expect(tellDay(trainBell, [960], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The train goes: hurry, Rusty and Edd just missed the whistle!',
    )
    expect(tellDay(trainBell, [120], TURN_THE_DAY_TOWN).sample(0).beat.stage).toMatchObject({ placeId: 'station', mode: 'wrong_half' })
    expect(tellDay(trainBell, [120], TURN_THE_DAY_TOWN).sample(0).headline).toBe(
      'The train goes: wrong half of the day — sleepy passengers on the platform!',
    )
    expect(tellDay(trainBell, [120], TURN_THE_DAY_TOWN).cuesIn(0, 4.8)).toContain('miss')
    const earlyTrainBell: Day = {
      ...d,
      bells: [{ job: 'The train goes', says: 't', answer: 385, ask: 'at', ticket: '', to: null, gap: 0 }],
    }
    expect(tellDay(earlyTrainBell, [1105], TURN_THE_DAY_TOWN).sample(0).beat.stage).toMatchObject({
      placeId: 'station',
      mode: 'wrong_half',
    })
    const clashTrain = tellDay({ ...d, bells: [trainBell.bells[0]!, d.bells[1]!] }, [900, 900], TURN_THE_DAY_TOWN)
    expect(clashTrain.sample(0).headline).toBe('The train goes: buffers banging — hold the signal!')
    expect(clashTrain.cuesIn(0, 4.8)).toContain('miss')

    const freeStory = tellDay(d, [420, 420, 420, 420, 420], TURN_THE_DAY_TOWN, true)
    expect(freeStory.sample(0).headline).toBe('The bakery opens: warm bread for everyone!')
    expect(freeStory.sample(5.0).headline).toContain('ding dong!')
    expect(freeStory.sample(0).outcomes.some(o => o.kind === 'clash')).toBe(true)
    expect(freeStory.sample(freeStory.duration).headline).toBe('What a lovely day!')
    expect(freeStory.sample(freeStory.duration).beat.walker?.mood).toBe('pleased')
  })

  it('builds sound URLs and plays notes gracefully with or without AudioContext', () => {
    expect(soundUrls().lever).toContain('/api/etch/v1/sounds/best.wav')
    expect(soundUrls().rabbitCheer).toContain('name=rabbit&action=cheer')
    expect(soundUrls().goatYawn).toContain('name=goat&action=yawn')
    expect(soundUrls().penguinCheer).toContain('name=penguin&action=cheer')
    expect(soundUrls().frogGiggle).toContain('name=frog&action=giggle')
    expect(soundUrls().dragonCheer).toContain('name=dragon&action=cheer')
    expect(soundUrls().dragonYawn).toContain('name=dragon&action=yawn')
    playBellNote('C4', true)
    playBellNote('C4', false)

    const close = vi.fn(() => Promise.reject(new Error('closed')))
    const hook: { onended: (() => void) | null } = { onended: null }
    class FakeCtx {
      currentTime = 0
      destination = {}
      createOscillator() {
        return {
          type: '',
          frequency: { value: 0 },
          connect() {
            return this
          },
          start() {},
          stop() {},
          set onended(fn: () => void) {
            hook.onended = fn
          },
        }
      }
      createGain() {
        return {
          gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {
            return this
          },
        }
      }
      close = close
    }
    vi.stubGlobal('AudioContext', FakeCtx)
    playBellNote('Z9', false)
    hook.onended?.()
    expect(close).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
})

describe('Turn the Day chapters', () => {
  it('has days made by hand that work out, each chapter with one to show', () => {
    for (const day of LEVELS) {
      const plan = day.bells.map(({ answer }) => answer)
      expect(planOutcome(day, plan, TURN_THE_DAY_TOWN).every(({ kind }) => kind === 'right')).toBe(true)
    }
    for (const { id, show } of CHAPTERS) expect(LEVELS.find(level => level.id === show.id)!.chapter).toBe(id)
    expect(FIXED_LINES.filter(line => line.length > 200)).toEqual([])
  })
})
