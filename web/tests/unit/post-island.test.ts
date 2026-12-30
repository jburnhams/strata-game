import { createApp, createManualClock } from '@ignifx/core'
import { describe, expect, it, vi } from 'vite-plus/test'
import { openBlockScene } from '../../src/engine'
import made from '../../src/mocks/post-island-runs.json'
import { type Card, ifAt, leftOf, type Level, LEVELS, loopAt, maxCards, run, solve, unplayed } from '../../src/games/post-island/rules'
import data from '../../src/games/post-island/levels.json'
import { opening } from '../../src/chapters/words'
import { CHAPTERS } from '../../src/games/post-island/chapters'
import { MODELS, TREES } from '../../src/games/post-island/assets'
import { buildIsland, waiting } from '../../src/games/post-island/scene'
import { ENDINGS, SEA, tell, tickling } from '../../src/games/post-island/story'
import { answerTo, filled, outcomeOf, outcomesFor } from '../../src/games/post-island/reading'
import { ask, ending, guessed, LINES, NOT_YET } from '../../src/games/post-island/words'

const level = (id: string) => LEVELS.find(found => found.id === id)!
const cards = (words: string) => words.split(' ') as Card[]
const small = (map: string[], more: Partial<Level> = {}): Level => ({
  id: 'small',
  name: 'Small',
  cards: 'point',
  facing: 'right',
  map,
  given: [],
  kind: 'deliver',
  ...more,
})

describe('a plank', () => {
  it('stays as she laid it, whichever way she turns after', () => {
    const story = tell(run(small(['SpP.', '...G', '...H'], { cards: 'point' }), cards('right right right down')))
    const at = (index: number) => story.sample(story.starts[index]! + 0.01)
    expect(at(1).laid).toEqual({})
    for (const index of [2, 3, 4]) expect(at(index)).toMatchObject({ done: '(2,0)', laid: { '(2,0)': 90 } })
  })
})

describe('the rules', () => {
  // Lengths and plans as printed by check_levels.py beside the spec, which is the reference.
  it.each([
    ['green-1', 'right right'],
    ['green-2', 'right right right right'],
    ['green-3', 'right right up up'],
    ['green-4', 'up right right right down'],
    ['village-7', 'forward turn_left turn_left turn_left forward forward'],
    ['village-1', 'forward forward turn_left forward'],
    ['village-2', 'forward turn_left forward turn_right forward'],
    ['village-3', 'forward forward turn_left forward forward'],
  ])('%s has one shortest plan', (id, plan) => {
    expect(solve(level(id))).toEqual(cards(plan))
  })

  it('green-5 needs five cards and can be done two ways round', () => {
    const { routes_at_least: routes } = data.levels.find(found => found.id === 'green-5')!
    expect(solve(level('green-5'))).toHaveLength(5)
    const ways = ['up right right right down', 'down right right right up'].filter(
      way => run(level('green-5'), cards(way)).end === 'delivered',
    )
    expect(ways).toHaveLength(routes!)
  })

  it('green-6 splashes as given and is mended by swapping the last two', () => {
    const { given } = level('green-6')
    const wrong = run(level('green-6'), given)
    expect([wrong.end, wrong.moves.length]).toEqual(['splash', 3])
    expect(run(level('green-6'), [given[0]!, given[1]!, given[3]!, given[2]!]).end).toBe('delivered')
  })

  it('has squares for the quickest way and no more, where they are counted', () => {
    const counted = LEVELS.filter(found => found.squares)
    expect(counted).toHaveLength(3)
    for (const one of counted) expect(solve({ ...one, squares: 0 })).toHaveLength(one.squares!)
    const over = run(level('green-10'), cards('right up up right right'))
    expect(ending(level('green-10'), over)).toBe('That way needs more squares than you have. Look for a quicker way.')
    expect(LINES).toContain(ending(level('green-10'), over))
    for (const { puzzles } of made.runs) for (const { puzzle } of puzzles) expect(LINES).toContain(ask(puzzle as Level))
  })

  it('takes cards from a hand, and wants them all played where it says so', () => {
    const hand = cards('right right right up down')
    const all = small(['T.T..', 'S..GH', '~T.~.'], { hand, use_all: true })
    expect(leftOf(all, cards('right up'))).toEqual(cards('right right down'))
    expect(leftOf(all, cards('left'))).toEqual(hand)
    expect([unplayed(all, cards('right right right')), unplayed(all, hand)]).toEqual([true, false])
    expect(solve(all)).toHaveLength(5)
    expect(solve({ ...all, use_all: false })).toEqual(cards('right right right'))
    expect(solve({ ...all, hand: cards('right right') })).toBeNull()
    for (const line of [NOT_YET, ask(all), ask({ ...all, use_all: false }), ask({ ...all, stops: 'AB' })]) expect(LINES).toContain(line)
  })

  it('says what matters on the island rather than that there are cards to spare', () => {
    const hand = cards('right right right right up')
    const some = small(['T.T..', 'S..GH', '~T.~.'], { hand, stacks: true })
    expect(ask(some)).toMatch(/^You have more cards than you need\./)
    expect(ask({ ...some, map: ['TRT..', 'S..GH'] })).toMatch(/^Keep away from the dragon/)
    expect(ask({ ...some, stops: 'AB', in_order: true })).toMatch(/^Take the parcels in this order/)
    expect(ask({ ...some, compass: true })).toMatch(/^These cards are from where Tuppence is looking/)
  })

  it('has stacks from the hand of cards on, and room for no more than the strip holds', () => {
    const from = CHAPTERS.findIndex(({ id }) => id === 'hand')
    for (const one of LEVELS) {
      expect([one.id, one.stacks === true]).toEqual([one.id, CHAPTERS.findIndex(({ id }) => id === one.chapter) > from])
      if (one.hand?.length && !one.use_all) expect(maxCards(one)).toBeLessThanOrEqual(12)
    }
    expect(maxCards(level('village-3'))).toBe(8)
  })

  it('green-12 goes to the wrong door as given, and one card mends it', () => {
    const wrong = run(level('green-12'), level('green-12').given)
    expect(ending(level('green-12'), wrong)).toBe('That is the red door. The parcel is for the blue door.')
    expect(LINES).toContain(ending(level('green-12'), wrong))
    expect(run(level('green-12'), cards('left left up')).end).toBe('delivered')
  })

  it.each([
    ['', 'stopped short', 'The cards ran out, and she is not on the blue doormat yet.'],
    ['up', 'bump', 'Bump! She fell off the edge of the island. The parcel goes to the blue doormat.'],
  ])('keeps to the colour asked for: %s', (plan, end, said) => {
    const blue = small(['AS.B'], { answer: 'B' })
    const found = run(blue, plan ? cards(plan) : [])
    expect([found.end, ending(blue, found)]).toEqual([end, said])
    expect(LINES).toContain(said)
  })

  it('green-7 stops at the door it says', () => {
    expect(run(level('green-7'), level('green-7').given).end).toBe('delivered')
    expect(level('green-7').answer).toBe('D')
  })

  it.each([
    ['STG', 'forward', 'T', 'A tree was in the way.'],
    ['SH.G', 'jump', 'H', 'A house was in the way.'],
    ['S.LG', 'jump', 'L', 'A log was in the way.'],
    ['SLXG', 'jump', 'X', 'The gate was shut.'],
    ['SG', 'turn_left forward', 'edge', 'She fell off the edge of the island.'],
  ])('%s: %s bumps against %s', (row, plan, hit, said) => {
    const one = small([row], { cards: 'turn', jump: true })
    const bump = run(one, cards(plan))
    expect(bump.moves.at(-1)!.hit).toBe(hit)
    expect(ending(one, bump)).toBe(`Bump! ${said} The parcel goes to the red doormat.`)
    expect(LINES).toContain(ending(one, bump))
  })

  it('has a clip for every line, each once', () => {
    const plans = ['right', 'right right', 'right right right']
    const said = plans.map(plan => ending(small(['S.G~']), run(small(['S.G~']), cards(plan))))
    expect(new Set(said).size).toBe(3)
    for (const line of [...said, ...LEVELS.map(ask)]) expect(LINES).toContain(line)
    expect(new Set(LINES).size).toBe(LINES.length)
  })

  it.each([
    [{}, 'right left left', 'delivered', 'Every parcel delivered!'],
    [{}, 'left', 'stopped short', 'The cards ran out, and there are still parcels to deliver.'],
    [{}, 'left right right right', 'stopped short', 'Every parcel is delivered, but she walked on. Stop on the last doormat.'],
    [{}, 'up', 'bump', 'Bump! She fell off the edge of the island. Every coloured doormat gets a parcel.'],
    [{ in_order: true }, 'right left left', 'delivered', 'Every parcel delivered!'],
    [{ in_order: true }, 'left right', 'too soon', 'Not the red door yet! The blue door comes first.'],
    [{ in_order: true }, 'up', 'bump', 'Bump! She fell off the edge of the island. Remember which door comes first.'],
  ])('with doors to visit %o, %s is %s', (order, plan, end, said) => {
    const both = small(['ASB.'], { stops: 'BA', ...order })
    const found = run(both, cards(plan))
    expect([found.end, ending(both, found)]).toEqual([end, said])
    expect(LINES).toContain(said)
    expect(LINES).toContain(ask(both))
  })

  it('comes in chapters, each with at least four deliveries of more than one kind, and in the map maker’s order', () => {
    expect(CHAPTERS.map(({ id }) => id)).toEqual(made.runs[0]!.chapters.map(({ id }) => id))
    expect([...new Set(LEVELS.map(({ chapter }) => chapter))]).toEqual(CHAPTERS.map(({ id }) => id))
    CHAPTERS.forEach((chapter, at) => {
      const { id, show, plan } = chapter
      const own = LEVELS.filter(one => one.chapter === id)
      expect(own.filter(({ bonus }) => bonus)).toHaveLength(1)
      expect(own.filter(({ bonus }) => !bonus).length).toBeGreaterThanOrEqual(4)
      // A chapter of building has more than one kind of thing to do. One for reading is all plans to read, and so is the
      // first, which starts with the plainest building.
      const reading = own.every(one => one.kind === 'predict')
      if (!reading && id !== 'start')
        expect(new Set(own.map(one => one.kind + Boolean(one.stops) + Boolean(one.squares))).size).toBeGreaterThan(1)
      expect(LINES).toContain(opening(chapter, at))
      // The little show ends as it should: only where something going wrong is the point does it.
      expect(run(show, plan).end).toBe(
        ({ danger: 'caught', happens: 'splash', spot: 'splash' } as Record<string, string>)[id] ?? 'delivered',
      )
    })
  })

  it.each(LEVELS.map(one => [one.id, one] as const))('%s can be done, and a plan to mend cannot', (_id, one) => {
    expect(solve(one)).not.toBeNull()
    // A plan to read may go wrong, where that is what is asked.
    const reads = one.kind === 'predict' && !['works', 'end', 'card', 'extra'].includes(one.asks!)
    if (reads || one.kind !== 'predict') expect(run(one, one.given).end === 'delivered').toBe(reads)
  })

  it('stops at a bump, and at the edge of the island', () => {
    const tree = run(small(['STG']), cards('right right'))
    expect([tree.end, tree.moves.length, tree.place.x]).toEqual(['bump', 1, 0])
    expect(run(small(['S.G']), cards('up')).end).toBe('bump')
  })

  it('does not deliver by passing over the mat, or with no cards', () => {
    expect(run(small(['SG.']), cards('right right')).end).toBe('stopped short')
    expect(run(small(['SG']), []).end).toBe('stopped short')
  })

  it('knows when no plan will do', () => {
    expect(solve(small(['S~G']))).toBeNull()
  })
})

describe('plans to read', () => {
  const read = LEVELS.filter(one => one.kind === 'predict')

  it('brings in one question at a time, the easiest first, each new one in a chapter of its own', () => {
    const asked = (id: string) => new Set(read.filter(one => one.chapter === id).map(({ asks }) => asks))
    const first = [...new Set(read.map(({ asks }) => asks))]
    // Which door she stops at is easy to get, so it is met first.
    expect(first).toEqual(['door', 'works', 'end', 'gap', 'miss', 'card', 'extra'])
    expect([asked('start'), asked('parcels'), asked('hand')]).toEqual([new Set(['door']), new Set(['door']), new Set()])
    for (const [id, asks] of [
      ['works', 'works'],
      ['happens', 'end'],
      ['missing', 'gap'],
      ['leftout', 'miss'],
      ['spot', 'card'],
      ['extra', 'extra'],
    ])
      expect(read.filter(one => one.chapter === id && one.asks === asks).length).toBeGreaterThanOrEqual(3)
    // Neither yes nor no is always right, nor any one ending or door.
    for (const asks of ['works', 'end', 'miss', 'door', 'gap', 'extra']) {
      expect(new Set(read.filter(one => one.asks === asks).map(answerTo)).size).toBeGreaterThan(1)
    }
  })

  it('has an answer that can be given, in every level and every fresh map', () => {
    const fresh = made.runs.flatMap(({ puzzles }) => puzzles.map(({ puzzle }) => puzzle as Level)).filter(({ kind }) => kind === 'predict')
    for (const one of [...read, ...fresh]) {
      const [answer, found] = [answerTo(one), run(one, one.given)]
      if (one.asks === 'end') expect(outcomesFor(one)).toContain(answer)
      if (one.asks === 'card')
        expect([one.id, ['splash', 'bump', 'caught'].includes(found.end), Number(answer) > 0]).toEqual([one.id, true, true])
      if (one.asks === 'gap') {
        // Only one of the cards will do, and whatever comes of the others can be said.
        const runs = one.choices!.map(card => [card, run(one, filled(one, card))] as const)
        expect([one.id, runs.filter(([, { end }]) => end === 'delivered').map(([card]) => card)]).toEqual([one.id, [answer]])
        for (const [card, went] of runs) expect(LINES).toContain(guessed(one, card === answer, went))
        continue
      }
      if (one.asks === 'miss') {
        expect([one.id, found.end]).toEqual([one.id, 'delivered'])
        expect(one.stops).not.toContain(answer)
        // She never so much as crosses that mat.
        expect(found.moves.map(({ to }) => one.map[to.y]![to.x])).not.toContain(answer)
      }
      for (const line of [ask(one), guessed(one, true, found), guessed(one, false, found)]) expect(LINES).toContain(line)
    }
  })

  it.each([
    ['S.G', 'right right', 'works', 'yes', 'You read it right! She gets there.'],
    ['S.G', 'right', 'works', 'no', 'You read it right! The cards run out before she gets there.'],
    ['S.G', 'up', 'works', 'no', 'You read it right! She falls off the island.'],
    ['S~G', 'right right', 'end', 'splash', 'You read it right! She goes in the water.'],
    ['S.T', 'right right', 'end', 'bump', 'You read it right! Something is in the way.'],
    ['S.R', 'right right', 'end', 'caught', 'You read it right! Something nasty gets her.'],
    ['S.T', 'right right left', 'card', '1', 'You read it right! It goes wrong at card 2.'],
  ] as const)('%s with %s: %s is %s', (map, plan, asks, answer, said) => {
    const one = small([map], { kind: 'predict', asks, given: cards(plan) })
    const found = run(one, one.given)
    expect([answerTo(one), guessed(one, true, found)]).toEqual([answer, said])
    expect(guessed(one, false, found)).toBe(said.replace('You read it right!', 'Not this time.'))
  })

  it('says when she stops at another door than the one asked about', () => {
    const one = small(['ASB'], { kind: 'predict', asks: 'works', answer: 'B', given: cards('left') })
    expect(ask(one)).toBe('Follow the cards with your finger. Will Tuppence get to the blue doormat? Press Yes or No.')
    expect(guessed(one, true, run(one, one.given))).toBe('You read it right! She stops at another door.')
    expect(outcomeOf(run(one, []))).toBe('short') // with no cards at all
  })
})

describe('big steps and loops', () => {
  const row = '.'.repeat(15)
  const open = small([...Array<string>(7).fill(row), '.......S.......', ...Array<string>(7).fill(row)])
  const doing = (one: Level, plan: string) =>
    run(one, cards(plan)).moves.map(({ card, at, pass }) => `${at} ${card}${pass ? ` ${pass}` : ''}`)
  const line = small(['S...G'])

  it('takes a big step as two, either of which can go wrong', () => {
    expect(doing(open, 'up_two right')).toEqual(['0 up', '0 up', '1 right'])
    expect(run(line, cards('right_two right_two')).end).toBe('delivered')
    const wet = run(small(['S.~.G']), cards('right_two right'))
    expect([wet.end, wet.moves.length, wet.moves.at(-1)!.at]).toEqual(['splash', 2, 0])
  })

  it('goes round a loop with the card or cards after it', () => {
    expect(doing(open, 'loop_2 right up')).toEqual(['1 right 1', '1 right 2', '2 up'])
    expect(doing({ ...open, body: 2 }, 'down loop_2 right up_two')).toEqual(
      '2 right 1,3 up 1,3 up 1,2 right 2,3 up 2,3 up 2'.split(',').toSpliced(0, 0, '0 down'),
    )
    expect(doing({ ...open, body: 2 }, 'loop_3 right')).toEqual(['1 right 1', '1 right 2', '1 right 3']) // not full yet
    expect(doing(open, 'loop_4')).toEqual([])
    expect(doing(open, 'loop_2 loop_3 up right')).toHaveLength(7) // one in another
    expect(run(line, cards('loop_4 right')).end).toBe('delivered')
  })

  it('knows which squares go with a loop', () => {
    const where = (one: Level, plan: string) => [0, 1, 2, 3, 4].map(index => loopAt(one, cards(plan), index))
    expect(where(line, 'up loop_2 up')).toEqual([undefined, 1, 1, undefined, undefined])
    expect(where({ ...line, body: 2 }, 'up loop_2')).toEqual([undefined, 1, 1, 1, undefined])
    expect(where({ ...line, body: 2 }, 'loop_2 loop_3 up up right')).toEqual([0, 0, 0, 0, 0]) // one in another
  })

  it('says what the purple card does, and has a clip for it', () => {
    const hand = cards('right loop_4')
    for (const one of [
      { ...line, hand, use_all: true },
      { ...line, hand },
      { ...line, hand, body: 2, stops: 'AB' },
      { ...line, kind: 'predict', asks: 'door', given: hand } as Level,
    ]) {
      expect(ask(one)).toContain('The purple card')
      expect(LINES).toContain(ask(one))
    }
    expect(ask({ ...line, hand: cards('right right_two') })).not.toContain('purple')
  })

  it.each([
    ['S...T', 'until right', 'stopped short', 3],
    ['S...', 'until right', 'stopped short', 3], // the edge is in the way too
    ['S..~', 'until right', 'splash', 3], // water is not
    ['S.GH', 'until right', 'delivered', 2],
    ['S..', 'until', 'stopped short', 0],
    ['S..', 'until left', 'stopped short', 0],
  ])('goes on until something is in the way: %s with %s', (map, plan, end, x) => {
    const found = run(small([map]), cards(plan))
    expect([found.end, found.place.x]).toEqual([end, x])
  })

  it('stops going round and round where nothing will stop her', () => {
    const spin = small(['S..'], { cards: 'turn' })
    expect(run(spin, cards('until turn_left')).moves).toHaveLength(4)
    expect(run(spin, cards('until loop_2 turn_left')).moves).toHaveLength(4)
  })

  it('looks ahead, and does one card or the other', () => {
    const hop = (map: string, plan: string) => doing(small([map], { cards: 'turn', jump: true }), plan)
    expect(hop('S.~.L.GH', 'until if_low jump forward')).toEqual(['3 forward 1', '2 jump 2', '2 jump 3', '3 forward 4'])
    expect(hop('S.~.', 'if_low jump forward if_low jump forward')).toEqual(['2 forward', '4 jump'])
    expect(hop('S~..', 'if_low forward')).toEqual(['1 forward']) // the second card is not there yet
    expect(hop('S...', 'if_low forward')).toEqual([])
  })

  it('knows which squares go with an if, in a loop or not', () => {
    const where = (plan: string) => [0, 1, 2, 3, 4].map(index => ifAt(line, cards(plan), index))
    expect(where('until if_low jump')).toEqual([undefined, 1, 1, 1, undefined])
    expect([0, 1, 2, 3, 4].map(index => loopAt(line, cards('until if_low jump'), index))).toEqual([0, 0, 0, 0, undefined])
  })

  it('says what the orange card does, and what stops the purple one', () => {
    const said = ask({ ...line, hand: cards('jump forward if_low until') })
    expect(said).toMatch(/^The orange card looks ahead\. /)
    const on = ask({ ...line, hand: cards('right until') })
    expect(on).toMatch(/^The purple card keeps on doing the next card, until something is in the way\. /)
    for (const one of [said, on]) expect(LINES).toContain(one)
  })
})

describe('jumps, logs and gates', () => {
  it.each([
    ['SLG', 'forward', 'bump', 0],
    ['SLG', 'jump', 'delivered', 2],
    ['S~G', 'jump', 'delivered', 2],
    ['S.~G', 'jump', 'splash', 2],
    ['STG', 'jump', 'bump', 0],
    ['S.LG', 'jump', 'bump', 0],
    ['SXG', 'forward', 'bump', 0],
    ['SXG', 'jump', 'bump', 0],
    ['SoXG', 'forward forward forward', 'delivered', 3],
    ['So.XG', 'jump forward', 'bump', 2], // over the button is not on it
  ])('%s with %s is a %s', (map, plan, end, x) => {
    const found = run(small([map], { cards: 'turn', jump: true }), cards(plan))
    expect([found.end, found.place.x]).toEqual([end, x])
  })

  it.each([
    ['SRG', 'jump', 'caught', 1, 'The dragon got her! Find a way round.'],
    ['SrRG', 'forward jump', 'delivered', 3, 'Delivered!'],
    ['SrRFG', 'forward jump', 'caught', 3, 'Ouch, that is hot! Find a way round.'],
    ['SPpG', 'forward', 'caught', 1, 'She fell down the hole! Fetch the plank first.'],
    ['SPG', 'jump', 'delivered', 2, 'Delivered!'],
    ['SmMG', 'forward forward forward', 'delivered', 3, 'Delivered!'],
    ['SfmMFG', 'forward forward forward jump', 'delivered', 5, 'Delivered!'],
  ])('%s with %s is %s', (map, plan, end, x, said) => {
    const one = small([map], { cards: 'turn', jump: true })
    const found = run(one, cards(plan))
    expect([found.end, found.place.x, ending(one, found)]).toEqual([end, x, said])
    expect(LINES).toContain(said)
  })

  it.each([
    ['SRG', 'Keep away from the dragon, and take the parcel to the red doormat.'],
    ['SRPG', 'Keep away from anything nasty, and take the parcel to the red doormat.'],
    ['SfFRG', 'Fetch the bucket to put out the fire. Then take the parcel to the red doormat.'],
    ['SfFrRG', 'Fetch the feather to tickle the dragon and the bucket to put out the fire. Then take the parcel to the red doormat.'],
  ])('%s asks: %s', (map, said) => {
    expect(ask(small([map]))).toBe(said)
    expect(LINES).toContain(said)
  })

  it('agrees with the map maker about every map it made', { timeout: 60_000 }, () => {
    for (const { level: number, map, shortest, plan, end, place } of made.played) {
      const one = made.runs[number - 1]!.puzzles[map]!.puzzle as Level
      // The cards of a plan to follow are not ones to pick from, so there may be others that are quicker.
      if (one.kind !== 'predict') expect(solve(one)).toHaveLength(shortest)
      const found = run(one, plan as Card[])
      expect([one.id, found.end, found.place]).toEqual([one.id, end, place])
    }
  })
})

describe('the story', () => {
  it('starts where the robot waits and never jumps', () => {
    for (const one of LEVELS) {
      const story = tell(run(one, one.kind === 'deliver' ? solve(one)! : one.given))
      expect(story.sample(0)).toMatchObject({ x: waiting(one).x, y: waiting(one).y, turn: waiting(one).turn })
      let last = story.sample(0)
      for (let time = 0; time < story.duration; time += 0.01) {
        const pose = story.sample(time)
        expect(Math.hypot(pose.x - last.x, pose.y - last.y)).toBeLessThan(0.1)
        expect(Math.abs(pose.turn - last.turn)).toBeLessThan(15)
        last = pose
      }
    }
  })

  const JUMPS = { cards: 'turn', jump: true } as const
  const plans = {
    delivered: [['SG'], 'right'],
    'stopped short': [['S.G'], 'right'],
    bump: [['STG'], 'right'],
    edge: [['S.G'], 'right left left'],
    splash: [['S~G'], 'right'],
    'too soon': [['BSA'], 'left', { stops: 'AB', in_order: true }],
    R: [['S.RG'], 'right right'],
    F: [['SFG'], 'right'],
    P: [['SPG'], 'right'],
    M: [['SMG'], 'right'],
    trip: [['SLG'], 'right'],
    perch: [['S.LG'], 'jump', JUMPS],
    smack: [['S.TG'], 'jump', JUMPS],
  } as const satisfies Record<keyof typeof ENDINGS, readonly [readonly string[], string, Partial<Level>?]>
  const told = (kind: keyof typeof ENDINGS, go: number) => tell(run(small([...plans[kind][0]], plans[kind][2]), cards(plans[kind][1])), go)
  const each = (Object.keys(ENDINGS) as (keyof typeof ENDINGS)[]).flatMap(kind => ENDINGS[kind].map((_, go) => [kind, go] as const))

  it.each(each)('moves smoothly through ending %s %i', (kind, go) => {
    const story = told(kind, go)
    let last = story.sample(0)
    for (let time = 0; time < story.duration; time += 0.01) {
      const pose = story.sample(time)
      expect(Math.hypot(pose.x - last.x, pose.y - last.y, pose.lift - last.lift)).toBeLessThan(0.25)
      for (const angle of ['turn', 'tilt', 'rock', 'left', 'right'] as const) expect(Math.abs(pose[angle] - last[angle])).toBeLessThan(25)
      last = pose
    }
  })

  it('ends in a different way each go, and comes round again', () => {
    for (const kind of Object.keys(ENDINGS) as (keyof typeof ENDINGS)[]) {
      const ways = ENDINGS[kind].length
      const looks = Array.from({ length: ways }, (_, go) => JSON.stringify(told(kind, go).sample(told(kind, go).duration - 1)))
      expect(new Set(looks).size).toBe(ways)
      expect(told(kind, ways).duration).toBe(told(kind, 0).duration)
    }
  })

  it('jumps into something tall, high up, and ends where she set off', () => {
    for (const [map, contact] of [
      [['S.TG'], 1.4],
      [['ST.G'], 0.4],
      [['S.XG'], 1.4],
    ] as const) {
      ENDINGS.smack.forEach((_, go) => {
        const story = tell(run(small([...map], JUMPS), cards('jump')), go)
        const hit = story.sample(0.7)
        expect(hit.x).toBeCloseTo(contact)
        expect(hit.lift).toBeGreaterThan(0.3)
        expect(Math.abs(story.sample(story.duration).x)).toBeLessThan(0.05)
      })
    }
    const flat = told('smack', 0)
    expect(flat.sample(1.2).flat).toBeLessThan(0.2)
    expect(flat.sample(flat.duration).flat).toBe(1)
  })

  it('lands on a log with a thud', () => {
    for (let go = 0; go < ENDINGS.perch.length; go += 1) expect(told('perch', go).cuesIn(0, 0.7)).toContain('thud')
  })

  it('ends up on top of a log, whether she walked into it or jumped onto it', () => {
    for (const [kind, x] of [
      ['trip', 1],
      ['perch', 2],
    ] as const) {
      const story = told(kind, kind === 'trip' ? 0 : 3)
      const upside = story.sample(0.7 + 3.4 * 0.4)
      expect(upside.x).toBeCloseTo(x)
      expect(Math.abs(upside.tilt - 180)).toBeLessThan(20)
      expect(upside.stars).toBeGreaterThan(0)
    }
  })

  it('has an ending for a plan with no cards too, where she never leaves the start', () => {
    const story = tell(run(small(['S.G']), []))
    expect(story.sample(story.duration)).toMatchObject({ x: 0, y: 0 })
  })

  it('falls on her back after a bump, and off the edge into the sea', () => {
    const bump = told('bump', 0)
    expect(bump.sample(bump.duration - 0.5).tilt).toBeLessThan(-80)
    for (const go of [0, 1]) {
      const fall = told('edge', go)
      expect(fall.sample(fall.duration).lift).toBeLessThan(SEA)
      expect(fall.cuesIn(0, fall.duration)).toEqual(expect.arrayContaining(['scream', 'splash']))
      expect(fall.sample(fall.duration).x).toBeLessThan(-0.5)
    }
  })

  it('deals with each hazard once, and what did it goes when there is no other to do', () => {
    const twice = tell(run(small(['SrRG'], {}), cards('right right left right right')))
    const once = tell(run(small(['Sr.G'], {}), cards('right right left right right')))
    expect(twice.duration - once.duration).toBeCloseTo(3.4)
    expect(twice.cuesIn(0, twice.duration).filter(name => name === 'giggle')).toHaveLength(3)
    expect(twice.sample(0.65)).toMatchObject({ kit: '', taking: 'r' })
    expect(twice.sample(1.5)).toMatchObject({ kit: 'r', foe: '(2,0)', done: '' })
    expect(twice.sample(twice.duration)).toMatchObject({ kit: '', used: 'r', done: '(2,0)' })
  })

  it('tickles a dragon in three places while it laughs harder, and the feather goes', () => {
    const [tummy, side, chin] = [0.2, 0.45, 0.68].map(tickling)
    expect(tummy).toMatchObject({ side: 0, chin: 0 })
    expect(side).toMatchObject({ side: 1, chin: 0 })
    expect(chin).toMatchObject({ side: 0, chin: 1 })
    expect(chin!.laughing).toBeGreaterThan(side!.laughing)
    expect(tickling(1).laughing).toBe(0)
  })

  it('mops from side to side, and the mop goes when the slime has', () => {
    const story = tell(run(small(['SmMG']), cards('right right right')))
    const times = Array.from({ length: 200 }, (_, i) => (i / 200) * story.duration)
    const poses = times.map(time => story.sample(time)).filter(({ foe }) => foe === '(2,0)')
    expect(Math.min(...poses.map(({ rock }) => rock))).toBeLessThan(-8)
    expect(Math.max(...poses.map(({ rock }) => rock))).toBeGreaterThan(8)
    expect(story.cuesIn(0, story.duration).filter(name => name === 'squish')).toHaveLength(4)
    expect(story.sample(story.duration)).toMatchObject({ kit: '', used: 'm', done: '(2,0)' })
  })

  it('keeps a mop for as long as there is slime on the island', () => {
    const told = (map: string[], plan: string) => tell(run(small(map), cards(plan)))
    const both = told(['SmMMG'], 'right right right right')
    const pops = (story: ReturnType<typeof tell>) => story.cuesIn(0, story.duration).filter(name => name === 'pop').length
    expect(both.sample(both.starts[2]! + 0.01)).toMatchObject({ kit: 'm', used: '', done: '(2,0)' })
    expect(both.sample(both.starts[3]! + 0.01)).toMatchObject({ kit: '', used: 'm', done: '(2,0)(3,0)' })
    expect(both.sample(both.duration)).toMatchObject({ kit: '', used: 'm' })
    expect(pops(both)).toBe(2) // as she takes it, and as it goes
    const other = told(['SmMG', '...M'], 'right right right')
    expect(other.sample(other.duration)).toMatchObject({ kit: 'm', used: '' })
    expect(pops(other)).toBe(1)
  })

  it('deals with a dragon and what is behind it in one jump, one after the other', () => {
    const story = tell(run(small(['SfrRFG'], { cards: 'turn', jump: true }), cards('forward forward jump')))
    const seen: string[] = []
    for (let time = 0; time < story.duration; time += 0.05) {
      const { foe } = story.sample(time)
      if (foe && seen.at(-1) !== foe) seen.push(foe)
    }
    expect(seen).toEqual(['(3,0)', '(4,0)'])
    expect(story.sample(story.duration).done).toBe('(3,0)(4,0)')
  })

  it('turns the short way both ways round', () => {
    const map = ['...', '.S.', '..G']
    const left = tell(run(small(map, { facing: 'up' }), cards('left')))
    expect(left.sample(0.7).turn).toBe(-90)
    const right = tell(run(small(map, { facing: 'left' }), cards('up')))
    expect(right.sample(0.7).turn).toBe(360)
  })

  it('leans into a bump and comes back', () => {
    const story = tell(run(small(['STG']), cards('right')))
    expect(story.sample(0.35).x).toBeCloseTo(0.32)
    expect(story.sample(0.35).squash).toBeLessThan(1)
    expect(story.sample(0.7).x).toBe(0)
  })

  it('has a sound for each thing that happens', () => {
    const heard = (map: string[], ...plan: Card[]) => {
      const story = tell(run(small(map), plan))
      return story.cuesIn(0, story.duration)
    }
    expect(heard(['SG'], 'right')).toEqual(['whir', 'bell', 'cheer'])
    expect(heard(['STG'], 'right')).toEqual(['whir', 'bump', 'bump', 'stuck'])
    expect(heard(['S~G'], 'right')).toEqual(['whir', 'splash', 'grumble'])
  })

  it('gives each parcel as she gets there, and the last one at the end', () => {
    const story = tell(run(small(['ASB'], { stops: 'AB' }), cards('left right right')))
    expect(story.sample(0.6)).toMatchObject({ given: '', door: 0 })
    expect(story.sample(1.39)).toMatchObject({ given: '', at: 'A', door: expect.closeTo(1) as number })
    expect(story.sample(1.5)).toMatchObject({ given: 'A', door: 0 })
    expect(story.sample(story.duration)).toMatchObject({ given: 'A', at: 'B', door: 1 })
    expect(story.cuesIn(0, story.duration)).toEqual(['whir', 'bell', 'whir', 'whir', 'bell', 'cheer'])
    // Coming back to a door that has its parcel gives it no other.
    const again = tell(run(small(['ABS'], { stops: 'AB' }), cards('left left right')))
    expect(again.sample(again.duration)).toMatchObject({ given: 'AB' })
  })

  it('jumps high over a log, and opens the gate as she lands on the button', () => {
    const jump = tell(run(small(['SLG'], { cards: 'turn', jump: true }), cards('jump')))
    expect(jump.sample(0.35)).toMatchObject({ x: 1 })
    expect(jump.sample(0.35).lift).toBeCloseTo(0.6)
    const gate = tell(run(small(['SoXG'], { cards: 'turn' }), cards('forward forward forward')))
    expect(gate.sample(0.3).open).toBe(0)
    expect(gate.sample(0.75).open).toBe(1)
    expect(gate.sample(gate.duration).open).toBe(1)
  })

  it('goes under the water, and opens the door at the end', () => {
    const wet = tell(run(small(['S~G']), cards('right')))
    expect(wet.sample(0.9).lift).toBeLessThan(-0.4)
    expect(wet.sample(0.7).splash).toBeGreaterThan(0.5)
    const home = tell(run(small(['SG']), cards('right')))
    expect(home.sample(0.5).door).toBe(0)
    expect(home.sample(home.duration).door).toBe(1)
  })
})

describe('the island', () => {
  it('moves the sea and what is on it round the island, unless less motion is asked for', async () => {
    vi.stubGlobal('document', { baseURI: 'http://localhost/', querySelector: () => null })
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    vi.spyOn(app.assets, 'loadAsync').mockRejectedValue(new Error('Etch is not reachable.'))
    const scene = openBlockScene(app, () => undefined)
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const where = () => app.world.findAllByName('group').map(group => group.transform.localPosition.x)
    const island = buildIsland(scene, LEVELS[0]!)
    island.show(waiting(LEVELS[0]!))
    const first = where()
    clock.mockReturnValue(9000)
    island.show(waiting(LEVELS[0]!))
    expect(where()).not.toEqual(first)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const still = buildIsland(scene, LEVELS[0]!)
    still.show(waiting(LEVELS[0]!))
    const rest = where()
    clock.mockReturnValue(20_000)
    still.show(waiting(LEVELS[0]!))
    expect(where()).toEqual(rest)
    await Promise.resolve()
    app.dispose()
    clock.mockRestore()
    vi.unstubAllGlobals()
  })

  it('stands many kinds of tree on a strong device, and the two plain ones by turns on a weak one', async () => {
    const wood = { ...LEVELS[0]!, map: LEVELS[0]!.map.map(row => row.replaceAll('.', 'T')) }
    const trees = async () => {
      const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
      const asked: string[] = []
      vi.spyOn(app.assets, 'loadAsync').mockImplementation(url => {
        asked.push(url as string)
        return new Promise(() => undefined) as never
      })
      buildIsland(
        openBlockScene(app, () => undefined),
        wood,
      )
      app.dispose()
      const ids = TREES.map(name => `/instances/${MODELS[name].id}/`)
      return asked.flatMap(url => ids.filter(id => url.includes(id)))
    }
    vi.stubGlobal('document', { baseURI: 'http://localhost/', querySelector: () => null })
    expect(new Set(await trees()).size).toBeGreaterThan(5)
    vi.stubGlobal('location', { search: '?quality=low' })
    const plain = await trees()
    expect(new Set(plain).size).toBe(2)
    for (const [i, id] of plain.slice(0, 4).entries()) if (i) expect(id).not.toBe(plain[i - 1])
    vi.unstubAllGlobals()
  })

  it('leaves the grass and the cliffs bare on a weak device', async () => {
    const [width, near] = [LEVELS[0]!.map[0]!.length, (size: number, want: number) => Math.abs(size - want) < 1e-4]
    /** How many models there are, and layers of earth, which are boxes of a size of their own. */
    const count = async () => {
      const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
      vi.spyOn(app.assets, 'loadAsync').mockReturnValue(new Promise(() => undefined) as never)
      buildIsland(
        openBlockScene(app, () => undefined),
        LEVELS[0]!,
      )
      const sizes = app.world.findAllByName('box').map(box => box.transform.localScale)
      const found = [app.world.findAllByName('model').length, sizes.filter(size => near(size.x, width + 0.02)).length]
      app.dispose()
      return found
    }
    vi.stubGlobal('document', { baseURI: 'http://localhost/', querySelector: () => null })
    const [full, layers] = await count()
    expect(layers).toBe(3)
    vi.stubGlobal('location', { search: '?quality=low' })
    const [bare, none] = await count()
    expect(none).toBe(0)
    expect(full! - bare!).toBeGreaterThan(30) // the plants, stones, boats and wings
    vi.unstubAllGlobals()
  })

  it('builds every level and shows a pose, even with no models to be had', async () => {
    // Bare, so that the only cones are those of plain trees and fires.
    vi.stubGlobal('location', { search: '?quality=low' })
    vi.stubGlobal('document', { baseURI: 'http://game/', querySelector: () => null })
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    vi.spyOn(app.assets, 'loadAsync').mockRejectedValue(new Error('Etch is not reachable.'))
    const scene = openBlockScene(app, () => undefined)
    for (const one of LEVELS) {
      const island = buildIsland(scene, one)
      island.show({ ...waiting(one), door: 1, splash: 1 })
      // Each door has one flag, a box on a group, and so is a house that stands in front of its mat. Building the next level clears the last.
      const doors = one.map.join('').match(/[ABCDG]/g)!.length
      const frames = one.map.flatMap((row, y) =>
        row.split('').filter((tile, x) => tile === 'H' && /[ABCDG]/.test(one.map[y - 1]?.[x] ?? '')),
      )
      const wild = one.map.join('').match(/[RFPMrfpmX]/g) ?? []
      app.step(1 / 60)
      expect(app.world.findAllByName('group')).toHaveLength(doors + Number(Boolean(one.compass)) + frames.length + wild.length + 1) // she is on one too
      // A plain tree has a cone, and a plain fire two.
      await vi.waitFor(() =>
        expect(app.world.findAllByName('cone')).toHaveLength(
          (one.map.join('').match(/T/g) ?? []).length + 2 * wild.filter(tile => tile === 'F').length,
        ),
      )
    }
    // A parcel shows at each door that has one: a parcel's plain box is the only one this small.
    const round = small(['HA.S.BH'], { stops: 'AB' })
    const visits = buildIsland(scene, round)
    visits.show({ ...waiting(round), given: 'A', at: 'B', door: 0.5 })
    const parcels = () =>
      app.world
        .findAllByName('box')
        .filter(found => found.transform.localScale.x === 0.28)
        .map(found => found.parent!.transform.localScale.x)
    await vi.waitFor(() => expect(parcels().slice(-2)).toEqual([1, 0.5]))
    // What she fetched is over her head, and what it dealt with is gone, or up in the air.
    const wild = small(['SrfpmGH', 'RFPM...'], { cards: 'turn' })
    const zoo = buildIsland(scene, wild)
    const standing = () =>
      app.world
        .findAllByName('group')
        .map(({ transform: { localPosition: at, localScale: size } }) => [at.x, at.y, size.y].map(n => +n.toFixed(2)))
    const high = () => standing().filter(([, y, size]) => y! > 0.9 && size! > 0).length
    const calm = waiting(wild)
    zoo.show(calm)
    const low = high()
    zoo.show({ ...calm, kit: 'fmpr' })
    expect(high() - low).toBe(4)
    zoo.show({ ...calm, used: 'fmpr', done: '(0,1)(1,1)(2,1)(3,1)', laid: { '(2,1)': 0 } })
    expect(high() - low).toBe(0) // the plank is down, and the rest is gone, the dragon too
    zoo.show({ ...calm, taking: 'r', taken: 0.9 })
    expect(high() - low).toBe(1)
    // One plank, which goes from over her head to the hole, and lies the way that she faced.
    const plank = () => {
      const [first, ...others] = app.world.findAllByName('box').filter(({ transform }) => transform.localScale.z === 1.02)
      expect(others).toEqual([])
      const { localPosition: at, localRotation: turn } = first!.parent!.transform
      return [at.x, at.y, at.z, 2 * Math.acos(Math.min(1, turn.w)) * (180 / Math.PI)].map(n => +n.toFixed(2))
    }
    const hole = '(2,1)'
    zoo.show({ ...calm, taking: 'p', taken: 0.5 })
    expect(plank()[0]).toBe(-1.5) // half way from its square to her
    zoo.show({ ...calm, kit: 'p', turn: 90 })
    expect(plank()).toEqual([-3, 1.02, 0.5, 90])
    zoo.show({ ...calm, kit: 'p', turn: 90, foe: hole, calm: 0.1 })
    expect(plank()).toEqual([-3, 1.02, 0.5, 90])
    zoo.show({ ...calm, kit: 'p', turn: 90, foe: hole, calm: 0.8 })
    expect(plank()).toEqual([-1, 0.05, -0.5, 90])
    zoo.show({ ...calm, kit: 'p', turn: 0, x: 5, done: hole, laid: { [hole]: 90 } })
    expect(plank()).toEqual([-1, 0.05, -0.5, 90])
    const puffs = () =>
      app.world.findAllByName('ball').filter(({ transform }) => transform.localPosition.y > 0.05 && transform.localScale.x > 0.02).length
    zoo.show(calm)
    const still = puffs()
    for (const [x, key] of ['(0,1)', '(1,1)', '(2,1)', '(3,1)'].entries()) {
      zoo.show({ ...calm, x, foe: key, kit: 'fmpr', calm: 0.5, notice: 1, act: 0.5 })
    }
    zoo.show({ ...calm, foe: '(0,1)', flame: 1, smoke: 0.5 })
    expect(puffs()).toBeGreaterThan(still)
    zoo.show({ ...calm, flame: 1 })
    // A gate goes down into the ground when it opens, and its button goes in.
    const gated = small(['SoLXHG'], { cards: 'turn' })
    const island = buildIsland(scene, gated)
    // A log has the only brown ball as wide as a square.
    await vi.waitFor(() => expect(app.world.findAllByName('ball').some(found => found.transform.localScale.x === 0.9)).toBe(true))
    const heights = () => ['group', 'post'].map(name => app.world.findAllByName(name).map(found => found.transform.localScale.y))
    const shut = heights()
    island.show({ ...waiting(gated), open: 1 })
    const [groups, posts] = heights()
    expect(groups!.filter((height, i) => height < shut[0]![i]! / 10)).toHaveLength(1)
    expect(posts!.filter((height, i) => height < shut[1]![i]!)).toHaveLength(1)
    // The splash at the foot of the cliffs is bigger than one in a pond.
    const drop = () => app.world.findAllByName('ball').at(-1)!.transform
    island.show({ ...waiting(gated), splash: 1 })
    const pond = drop().localScale.x
    expect(drop().position.y).toBeGreaterThan(0.5)
    island.show({ ...waiting(gated), splash: 1, lift: SEA })
    expect(drop().localScale.x).toBeGreaterThan(pond)
    app.dispose()
    vi.unstubAllGlobals()
  }, 30_000) // all the levels, which takes longer than most tests are given on a busy machine
})
