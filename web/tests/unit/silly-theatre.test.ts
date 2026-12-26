import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { etchBestSoundUrl, etchPictureMetaUrl, etchPictureUrl, taxonomyColouringUrl } from '../../src/api'
import { FALLBACK_META, loadTheatreAssets, regionPoint, theatreSoundUrls, type TheatreAssets } from '../../src/games/silly-theatre/assets'
import { direct } from '../../src/games/silly-theatre/director'
import { parseScript } from '../../src/games/silly-theatre/parser'
import { REQUESTS } from '../../src/games/silly-theatre/requests'
import { displayWord, formatSentence, wordById } from '../../src/games/silly-theatre/vocab'
import { BUILTIN_WORLD_CONCEPTS, clearWorldCatalogCache } from '../../src/games/world'

const baseAssets: TheatreAssets = {
  world: BUILTIN_WORLD_CONCEPTS,
  metaByName: FALLBACK_META,
  colouringById: {},
  live: false,
}

afterEach(() => {
  vi.unstubAllGlobals()
  clearWorldCatalogCache()
})

describe('api URL helpers for Silly Theatre', () => {
  it('builds picture colour, metadata, sound, and colouring URLs', () => {
    expect(etchPictureUrl('top hat', 128, 'child-vivid', 'blue')).toContain('colour=blue')
    expect(etchPictureMetaUrl('bear', 'child-vivid')).toContain('/api/etch/v1/pictures/bear/meta?look=child-vivid')
    expect(etchPictureMetaUrl('bear')).toContain('/api/etch/v1/pictures/bear/meta')
    expect(etchBestSoundUrl('bear', 'growl')).toContain('/api/etch/v1/sounds/best.wav?name=bear&action=growl')
    expect(taxonomyColouringUrl([91, 633])).toContain('/api/taxonomy/v1/colouring?concept=91&concept=633')
  })
})

describe('vocab and parser', () => {
  it('formats sentences across tenses and ignores unknown ids', () => {
    expect(displayWord(wordById('jump')!, 'present')).toBe('jumps')
    expect(displayWord(wordById('jump')!, 'past')).toBe('jumped')
    expect(displayWord(wordById('jump')!, 'progressive')).toBe('is jumping')
    expect(displayWord(wordById('bear')!, 'past')).toBe('bear')
    expect(formatSentence(['the', 'bear', 'jump', 'nope', '.'], 'past')).toBe('The bear jumped.')
    expect(formatSentence(['.'], 'present')).toBe('.')
    expect(formatSentence([], 'present')).toBe('')
  })

  it('parses clauses forgivingly including adjectives, adverbs, connectors, and rain conditions', () => {
    expect(parseScript([]).clauses).toEqual([])
    expect(parseScript(['the']).clauses).toEqual([])

    const rain = parseScript(['the', 'duck', 'wear', 'umbrella', 'when', 'it-rains', '.'])
    expect(rain.connector).toBe('when')
    expect(rain.ending).toBe('.')
    expect(rain.clauses[1]?.rainCondition).toBe(true)

    const adjectiveFirst = parseScript(['big', 'sad', 'blue', 'cat', 'eat', 'red', 'apple', '!'])
    expect(adjectiveFirst.ending).toBe('!')
    expect(adjectiveFirst.clauses[0]?.subject.size).toBe('big')
    expect(adjectiveFirst.clauses[0]?.mood).toBe('sad')
    expect(adjectiveFirst.clauses[0]?.subject.colour).toBe('blue')
    expect(adjectiveFirst.clauses[0]?.object?.colour).toBe('red')

    const noActor = parseScript(['happy', 'jump', 'quickly', '?'])
    expect(noActor.clauses[0]?.subject.word.id).toBe('bear')
    expect(noActor.clauses[0]?.adverb).toBe('quickly')

    const isMood = parseScript(['the', 'bear', 'is', 'angry', '.', '.'])
    expect(isMood.clauses[0]?.mood).toBe('angry')
    expect(isMood.ending).toBe('.')

    const twoActors = parseScript(['the', 'bear', 'jump', 'cat'])
    expect(twoActors.clauses[0]?.object?.word.id).toBe('cat')
    expect(twoActors.ending).toBe('none')

    const pendingSizeOnly = parseScript(['tiny', 'bear', 'is', 'sad', '.'])
    expect(pendingSizeOnly.clauses[0]?.subject.size).toBe('tiny')
  })
})

describe('assets', () => {
  it('resolves circle, rect edges, and fallback region points', () => {
    const regions = [
      { id: 'head', label: 'head', shape: 'rect' as const, x0: 0.2, y0: 0.1, x1: 0.8, y1: 0.5 },
      { id: 'hand', label: 'hand', shape: 'circle' as const, x: 0.7, y: 0.6, r: 0.05 },
      { id: 'poly', label: 'poly', shape: 'polygon' as const },
    ]
    expect(regionPoint(regions, 'hand', [0, 0])).toEqual([0.7, 0.6])
    expect(regionPoint(regions, 'head', [0, 0], 'top')).toEqual([0.5, 0.1])
    expect(regionPoint(regions, 'head', [0, 0], 'bottom')).toEqual([0.5, 0.5])
    expect(regionPoint(regions, 'head', [0, 0], 'center')).toEqual([0.5, 0.3])
    expect(regionPoint(regions, 'poly', [0.4, 0.4])).toEqual([0.4, 0.4])
    expect(regionPoint(regions, 'missing', [0.3, 0.3])).toEqual([0.3, 0.3])
    expect(theatreSoundUrls().bear_growl).toContain('name=bear&action=growl')
  })

  it('loads live taxonomy, etch metadata, and colouring with graceful fallback on errors', async () => {
    vi.stubGlobal('fetch', (input: string) => {
      if (input.includes('/v1/concepts')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              concepts: [
                {
                  id: 91,
                  name: 'bear',
                  heading: 'bear',
                  category: 'animal',
                  description: '',
                  pronunciation: null,
                  world: { ...BUILTIN_WORLD_CONCEPTS[9]!.world },
                },
                {
                  id: 633,
                  name: 'top hat',
                  heading: 'top hat',
                  category: 'clothing',
                  description: '',
                  pronunciation: null,
                  world: { ...BUILTIN_WORLD_CONCEPTS.find(c => c.name === 'top hat')!.world },
                },
              ],
            }),
            { status: 200 },
          ),
        )
      }
      if (input.includes('/bear/meta')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              concept_id: 91,
              regions: [{ id: 'head', label: 'head', shape: 'rect', x0: 0.25, y0: 0.15, x1: 0.75, y1: 0.4 }],
              parts: [],
            }),
            { status: 200 },
          ),
        )
      }
      if (input.includes('/top%20hat/meta')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              regions: [{ id: 'anchor', label: 'brim', shape: 'circle', x: 0.5, y: 0.8, r: 0.08 }],
              parts: [{ id: 'body' }],
            }),
            { status: 200 },
          ),
        )
      }
      if (input.includes('/colouring')) {
        return Promise.resolve(new Response(JSON.stringify([{ concept_id: 633, any_colour: true, usual: [] }]), { status: 200 }))
      }
      return Promise.resolve(new Response(null, { status: 404 }))
    })
    const live = await loadTheatreAssets('http://tax', 'child-vivid')
    expect(live.live).toBe(true)
    expect(live.metaByName.bear?.regions[0]?.y0).toBe(0.15)
    expect(live.metaByName['top hat']?.hasParts).toBe(true)
    expect(live.colouringById[633]?.any_colour).toBe(true)

    clearWorldCatalogCache()
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
    const offline = await loadTheatreAssets('http://tax')
    expect(offline.live).toBe(false)

    // Real ids with colouring failing gracefully
    clearWorldCatalogCache()
    vi.stubGlobal('fetch', (input: string) => {
      if (input.includes('/v1/concepts')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              concepts: [{ id: 91, name: 'bear', heading: 'bear', category: 'animal', description: '', pronunciation: null, world: null }],
            }),
          ),
        )
      }
      if (input.includes('/colouring')) return Promise.resolve(new Response(null, { status: 500 }))
      return Promise.resolve(new Response(null, { status: 404 }))
    })
    const partial = await loadTheatreAssets('http://tax')
    expect(partial.colouringById).toEqual({})
  })
})

describe('director and requests', () => {
  it('applies Taxonomy affordances, masses, actions, colouring, connectors, and punctuation', () => {
    const empty = direct(parseScript([]), baseAssets, 'sunny')
    expect(empty.endless).toBe(true)
    expect(empty.outcomes).toContain('loop')

    const sillyHat = direct(parseScript(['the', 'cat', 'wear', 'cake', '.']), baseAssets, 'sunny')
    expect(sillyHat.outcomes).toContain('silly-hat')
    expect(sillyHat.story.sample(1.2).actors[0]?.sillyMark).toBe('splat')

    const sillyNonEdible = direct(parseScript(['the', 'cat', 'wear', 'chair', '.']), baseAssets, 'sunny')
    expect(sillyNonEdible.outcomes).toContain('silly-hat')
    expect(sillyNonEdible.story.sample(1.2).actors[0]?.sillyMark).toBe('none')

    const blueHat = direct(parseScript(['the', 'duck', 'wear', 'blue', 'hat', '.']), baseAssets, 'sunny')
    expect(blueHat.factsUsed.some(f => f.includes('repainted blue'))).toBe(true)

    const blueBear = direct(parseScript(['the', 'blue', 'bear', 'wear', 'red', 'apple', '.']), baseAssets, 'sunny')
    expect(blueBear.outcomes).toContain('silly-paint')
    expect(blueBear.factsUsed.some(f => f.includes('natural colour'))).toBe(true)

    const eyes = direct(parseScript(['the', 'bear', 'wear', 'glasses', '.']), baseAssets, 'sunny')
    expect(eyes.story.sample(1).actors[0]?.attached?.slot).toBe('eyes')

    const rainDry = direct(parseScript(['the', 'duck', 'wear', 'umbrella', 'when', 'it-rains', '.']), baseAssets, 'sunny')
    expect(rainDry.outcomes).toContain('dry')
    expect(rainDry.story.sample(0.6).rain).toBe(true)
    const sunnyUmbrella = direct(parseScript(['the', 'duck', 'wear', 'umbrella', '.']), baseAssets, 'sunny')
    expect(sunnyUmbrella.outcomes).not.toContain('dry')

    const robotEat = direct(parseScript(['the', 'robot', 'eat', 'cake', '.']), baseAssets, 'sunny')
    expect(robotEat.outcomes).toContain('cannot-eat')
    expect(robotEat.story.sample(1).actors[0]?.sillyMark).toBe('spark')

    const eatChair = direct(parseScript(['the', 'bear', 'eat', 'chair', '.']), baseAssets, 'sunny')
    expect(eatChair.outcomes).toContain('cannot-eat')
    expect(eatChair.story.sample(1).actors[0]?.sillyMark).toBe('clank')

    const eatCake = direct(parseScript(['the', 'bear', 'eat', 'cake', '.']), baseAssets, 'sunny')
    expect(eatCake.outcomes).not.toContain('cannot-eat')
    expect(eatCake.story.sample(1.5).actors[0]?.prop?.opacity).toBeLessThan(1)

    const squash = direct(parseScript(['the', 'elephant', 'sit', 'chair', '.']), baseAssets, 'sunny')
    expect(squash.outcomes).toContain('squash')
    expect(squash.story.sample(1.6).actors[0]?.prop?.broken).toBe(true)

    const rideBike = direct(parseScript(['the', 'frog', 'ride', 'bicycle', '.']), baseAssets, 'sunny')
    expect(rideBike.outcomes).toContain('comfy-seat')

    const heavyRide = direct(parseScript(['the', 'elephant', 'ride', 'bicycle', '.']), baseAssets, 'sunny')
    expect(heavyRide.outcomes).toContain('squash')

    const floatBalloon = direct(parseScript(['the', 'bear', 'drop', 'balloon', '.']), baseAssets, 'sunny')
    expect(floatBalloon.outcomes).toContain('float')
    expect(floatBalloon.story.sample(1.8).actors[0]?.prop?.y).toBeLessThan(floatBalloon.story.sample(0.4).actors[0]?.prop?.y ?? 0)

    const dropCake = direct(parseScript(['the', 'bear', 'drop', 'cake', '.']), baseAssets, 'sunny')
    expect(dropCake.story.sample(1.2).actors[0]?.sillyMark).toBe('splat')
    const dropDrum = direct(parseScript(['the', 'bear', 'drop', 'drum', '.']), baseAssets, 'sunny')
    expect(dropDrum.story.sample(1.9).actors[0]?.prop?.scaleY).toBe(0.72)
    const dropHat = direct(parseScript(['the', 'bear', 'drop', 'hat', '.']), baseAssets, 'sunny')
    expect(dropHat.story.sample(0.6).actors[0]?.prop?.scaleY).toBe(1)

    const moods = [
      direct(parseScript(['the', 'bear', 'is', 'happy', '.']), baseAssets, 'sunny'),
      direct(parseScript(['the', 'bear', 'is', 'sad', '.']), baseAssets, 'sunny'),
      direct(parseScript(['the', 'bear', 'is', 'angry', '.']), baseAssets, 'sunny'),
      direct(parseScript(['the', 'bear', 'is', 'surprised', '?']), baseAssets, 'sunny'),
    ]
    expect(moods[3]!.outcomes).toContain('question')
    expect(moods[3]!.story.sample(moods[3]!.story.duration - 0.1).actors[0]?.sillyMark).toBe('question')

    const danceAndWalk = direct(
      parseScript(['the', 'robot', 'walk', 'quietly', 'and', 'the', 'duck', 'dance', 'drum', '!']),
      baseAssets,
      'sunny',
    )
    expect(danceAndWalk.outcomes).toContain('exclamation')
    expect(danceAndWalk.story.sample(danceAndWalk.story.duration - 0.1).spotlight).toBe(true)

    const butLoud = direct(parseScript(['the', 'frog', 'sleep', 'but', 'the', 'robot', 'sing', 'loudly', '!']), baseAssets, 'sunny')
    expect(butLoud.story.sample(2.6).caption).toContain('BUT')
    const becauseOrder = direct(
      parseScript(['the', 'bear', 'is', 'sad', 'because', 'the', 'bear', 'drop', 'cake', '.']),
      baseAssets,
      'sunny',
    )
    expect(becauseOrder.outcomes).toContain('because-order')
    expect(becauseOrder.story.sample(0.8).caption).toContain('drops')
    expect(becauseOrder.story.sample(2.6).caption).toContain('sad')

    const butQuiet = direct(parseScript(['the', 'frog', 'sleep', 'but', 'the', 'duck', 'sing', '!']), baseAssets, 'sunny')
    expect(butQuiet.story.sample(0.8).caption).toContain('snoozes')
    expect(butQuiet.story.sample(2.6).shakeX).toBe(0)
    expect(butQuiet.story.sample(2.6).actors[0]?.mood).toBe('surprised')
    expect(butQuiet.story.sample(butQuiet.story.duration - 0.1).actors[0]?.mood).toBe('sleep')
    expect(direct(parseScript(['the', 'bear', 'is', 'happy', '!']), baseAssets, 'sunny').story.sample(2.5).actors[0]?.mood).toBe('happy')
    expect(direct(parseScript(['the', 'bear', 'jump', '!']), baseAssets, 'sunny').story.sample(2.5).actors[0]?.mood).toBe('surprised')

    const pendingPropSize = parseScript(['tiny', 'hat'])
    expect(pendingPropSize.clauses[0]?.subject.size).toBeUndefined()
    const sadNoVerb = parseScript(['sad', 'bear'])
    expect(sadNoVerb.clauses[0]?.mood).toBe('sad')
    const rainCheckIf = parseScript(['the', 'duck', 'wear', 'umbrella', 'if', 'it-rains', '.'])
    expect(REQUESTS.at(-1)!.match(rainCheckIf, direct(rainCheckIf, baseAssets, 'rainy').outcomes)).toBe(true)
    const comfySit = parseScript(['the', 'frog', 'sit', 'chair', '.'])
    expect(REQUESTS.find(r => r.id === 'big-crash')!.match(comfySit, direct(comfySit, baseAssets, 'sunny').outcomes)).toBe(true)
    const silent = direct(parseScript(['the', 'bear', 'is', 'sad', '.']), baseAssets, 'sunny')
    expect(silent.story.sample(0.1).curtain).toBeLessThan(1)

    const slowly = direct(parseScript(['the', 'frog', 'jump', 'slowly', '.']), baseAssets, 'sunny')
    const quickly = direct(parseScript(['the', 'frog', 'jump', 'quickly', '.']), baseAssets, 'sunny')
    expect(slowly.story.duration).toBeGreaterThan(quickly.story.duration)

    const pastJump = direct(parseScript(['the', 'frog', 'jump', '.']), baseAssets, 'sunny', 'past')
    expect(pastJump.story.sample(1).sepia).toBe(true)
    const progJump = direct(parseScript(['the', 'frog', 'jump', '.']), baseAssets, 'sunny', 'progressive')
    expect(progJump.story.sample(0.45 + 1.6 * 0.25).actors[0]?.y).toBeLessThan(300)
    expect(progJump.story.sample(0.45 + 1.6 * 0.5).actors[0]?.y).toBeCloseTo(368, 0)

    const robotJump = direct(parseScript(['the', 'robot', 'walk', '.']), baseAssets, 'sunny')
    expect(robotJump.story.sample(1).actors[0]?.concept).toBe('robot')
    const liveColAssets: TheatreAssets = {
      ...baseAssets,
      world: [{ id: 633, name: 'top hat', heading: 'top hat', category: 'clothing', description: '', pronunciation: null, world: null }],
      colouringById: { 633: { concept_id: 633, any_colour: true, usual: [] } },
    }
    const liveCol = direct(parseScript(['the', 'bear', 'wear', 'red', 'hat', '.']), liveColAssets, 'sunny')
    expect(liveCol.factsUsed.length).toBe(0)

    // Cover remaining actor/prop modifiers, missing-stop ending beat, single-clause loudly, repaintable actor, and unknown/empty-affordance paths.
    const bigBear = direct(parseScript(['big', 'bear', 'jump', 'loudly', '.']), baseAssets, 'sunny')
    expect(bigBear.story.sample(1).shakeX).not.toBe(0)
    const tinyBear = direct(parseScript(['tiny', 'bear', 'wear', 'blue', 'umbrella', '.']), baseAssets, 'sunny')
    expect(tinyBear.story.sample(1).caption).toContain('holds')
    const missingStop = direct(parseScript(['the', 'bear', 'jump']), baseAssets, 'sunny')
    expect(missingStop.story.sample(missingStop.story.duration - 0.1).caption).toContain('No full stop')
    expect(direct(parseScript(['the', 'queen', 'sing', '.']), baseAssets, 'sunny').story.sample(1).caption).toContain('sweetly')
    expect(direct(parseScript(['the', 'bear', 'eat', 'red', 'cake', '.']), baseAssets, 'sunny').story.sample(1).caption).toContain(
      'munches',
    )
    expect(direct(parseScript(['the', 'bear', 'sit', 'blue', 'chair', '.']), baseAssets, 'sunny').story.sample(1).caption).toContain(
      'chair',
    )
    expect(direct(parseScript(['the', 'bear', 'drop', 'red', 'balloon', '.']), baseAssets, 'sunny').story.sample(1).caption).toContain(
      'floats',
    )
    expect(parseScript(['tiny', 'is', 'happy']).clauses[0]?.subject.size).toBe('tiny')
    expect(parseScript(['red', 'is', 'happy']).clauses[0]?.subject.colour).toBe('red')
    expect(parseScript(['tiny', 'red', 'bear', 'hat']).clauses[0]?.subject.size).toBe('tiny')
    const emptyWorld = (size_m: number, mass_kg: number) => ({
      variant: '',
      measure: 'h' as const,
      size_m,
      mass_kg,
      shape_hint: 'box' as const,
      restitution: null,
      friction: null,
      typical_materials: [],
      affordances: [],
      wear_slot: null,
      actions: [],
      sound_actions: {},
      parts: [],
      basis: 'estimate',
      source: 'test',
    })
    const customAssets: TheatreAssets = {
      ...baseAssets,
      world: [
        { id: 0, name: 'bear', heading: 'bear', category: 'animals', description: '', pronunciation: null, world: null },
        { id: 90, name: 'robot', heading: 'robot', category: 'toys', description: '', pronunciation: null, world: emptyWorld(1.4, 80) },
        {
          id: 91,
          name: 'top hat',
          heading: 'top hat',
          category: 'clothing',
          description: '',
          pronunciation: null,
          world: emptyWorld(0.25, 0.3),
        },
      ],
      metaByName: {
        ...baseAssets.metaByName,
        robot: { ...baseAssets.metaByName.robot!, hasParts: true },
      },
      colouringById: {
        90: { concept_id: 90, any_colour: true, usual: [] },
      },
    }
    const ghostPlan = direct(parseScript(['the', 'bear', 'sit', 'hat', '.']), customAssets, 'sunny')
    expect(ghostPlan.factsUsed.some(f => f.includes('none'))).toBe(true)
    const blueRobot = direct(parseScript(['the', 'blue', 'robot', 'walk', '.']), customAssets, 'sunny')
    expect(blueRobot.outcomes).not.toContain('silly-paint')
    expect(blueRobot.story.sample(1).actors[0]?.colour).toBe('blue')
    const bigBalloon = direct(parseScript(['the', 'bear', 'drop', 'big', 'balloon', '.']), baseAssets, 'sunny')
    const tinyBalloon = direct(parseScript(['the', 'bear', 'drop', 'tiny', 'balloon', '.']), baseAssets, 'sunny')
    expect(bigBalloon.story.sample(0.6).actors[0]?.prop?.scale).toBeGreaterThan(tinyBalloon.story.sample(0.6).actors[0]?.prop?.scale ?? 0)
    const mixedSpeed = direct(
      parseScript(['the', 'frog', 'jump', 'slowly', 'and', 'the', 'duck', 'sing', 'quickly', '.']),
      baseAssets,
      'sunny',
    )
    expect(mixedSpeed.story.cuesIn(0.45, 0.9)).toContain('duck_quack')
    expect(formatSentence(['the', 'bear', 'is', 'sad', '.'], 'past')).toBe('The bear was sad.')
    expect(formatSentence(['the', 'duck', 'wear', 'umbrella', 'when', 'it-rains', '.'], 'past')).toBe(
      'The duck wore umbrella when it rained.',
    )
    const threeClauses = direct(
      parseScript(['the', 'bear', 'jump', 'and', 'the', 'duck', 'sing', 'but', 'the', 'cat', 'sleep', '.']),
      baseAssets,
      'sunny',
    )
    expect(threeClauses.story.sample(1).actors.map(a => a.concept)).toEqual(['bear', 'duck', 'cat'])
    expect(threeClauses.story.sample(1).caption).toContain('jumps')
    expect(threeClauses.story.sample(1).caption).toContain('sings')
    expect(threeClauses.story.sample(2.6).caption).toContain('BUT…')
    expect(threeClauses.story.sample(2.6).caption).toContain('snoozes')
    expect(threeClauses.story.sample(2.6).actors[0]?.mood).toBe('surprised')
    const noVocal = direct(
      {
        clauses: [
          {
            subject: { word: { id: 'snail', kind: 'actor', label: 'snail' } },
            verb: { id: 'sing', kind: 'verb', label: 'sing' },
          },
        ],
        connector: null,
        ending: '.',
        raw: [],
      },
      customAssets,
      'sunny',
    )
    expect(noVocal.story.sample(1).actors[0]?.concept).toBe('snail')
    expect(noVocal.factsUsed.length).toBe(0)
    expect(
      direct(
        { clauses: [{ subject: { word: { id: 'snail', kind: 'actor', label: 'snail' } } }], connector: null, ending: '.', raw: [] },
        customAssets,
        'sunny',
      ).story.sample(1).actors[0]?.concept,
    ).toBe('snail')
  })

  it('matches all 10 progressive audience requests', () => {
    const samples: Record<string, string[]> = {
      'full-stop': ['the', 'bear', 'jump', '.'],
      'make-sad': ['the', 'bear', 'is', 'sad', '.'],
      'how-fast': ['the', 'frog', 'jump', 'slowly', '.'],
      'describe-and-wear': ['the', 'duck', 'wear', 'blue', 'hat', '.'],
      'silly-wear': ['the', 'cat', 'wear', 'cake', '.'],
      'big-crash': ['the', 'elephant', 'sit', 'chair', '.'],
      'join-and': ['the', 'bear', 'dance', 'and', 'the', 'duck', 'sing', '.'],
      'join-but': ['the', 'frog', 'sleep', 'but', 'the', 'robot', 'sing', 'loudly', '!'],
      'because-drop': ['the', 'bear', 'is', 'sad', 'because', 'drop', 'cake', '.'],
      'weather-check': ['the', 'duck', 'wear', 'umbrella', 'when', 'it-rains', '.'],
    }
    for (const req of REQUESTS) {
      const script = parseScript(samples[req.id]!)
      const perf = direct(script, baseAssets, req.weather ?? 'sunny')
      expect(req.match(script, perf.outcomes), req.id).toBe(true)
    }
    const noFeeling = parseScript(['the', 'bear', 'drop', 'cake', 'because', 'the', 'bear', 'drop', 'balloon', '.'])
    expect(REQUESTS.find(r => r.id === 'because-drop')!.match(noFeeling, [])).toBe(false)
    const missingRain = parseScript(['the', 'duck', 'wear', 'umbrella', 'when', '.'])
    expect(REQUESTS.find(r => r.id === 'weather-check')!.match(missingRain, ['dry'])).toBe(false)
  })
})
