import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { etchBestSoundUrl, etchModelMetaUrl, etchModelUrl, etchPictureUrl, taxonomyColouringUrl } from '../../src/api'
import { loadTheatreAssets, modelVariantOf, theatreSoundUrls, type TheatreAssets } from '../../src/games/silly-theatre/assets'
import { direct } from '../../src/games/silly-theatre/director'
import { parseScript } from '../../src/games/silly-theatre/parser'
import { REQUESTS } from '../../src/games/silly-theatre/requests'
import { displayWord, formatSentence, wordById } from '../../src/games/silly-theatre/vocab'
import { FREE_STAGE_PROMPT, PHRASE_LINES, PROMPT_LINES, splitTheatreSpeech } from '../../src/games/silly-theatre/words'
import { clearWorldCatalogCache } from '../../src/games/world'
import { TAXONOMY_CONCEPT_FIXTURES, THEATRE_MODEL_META_FIXTURES } from '../../src/mocks/taxonomyFixtures'

const partedMeta = {
  ...THEATRE_MODEL_META_FIXTURES,
  'top hat': { ...THEATRE_MODEL_META_FIXTURES['top hat']!, hasParts: true },
  umbrella: { ...THEATRE_MODEL_META_FIXTURES.umbrella!, hasParts: true },
  shortcake: { ...THEATRE_MODEL_META_FIXTURES.shortcake!, hasParts: true },
  chair: { ...THEATRE_MODEL_META_FIXTURES.chair!, hasParts: true },
  balloon: { ...THEATRE_MODEL_META_FIXTURES.balloon!, hasParts: true },
  glasses: { ...THEATRE_MODEL_META_FIXTURES.glasses!, hasParts: true },
  bicycle: { ...THEATRE_MODEL_META_FIXTURES.bicycle!, hasParts: true },
  drum: { ...THEATRE_MODEL_META_FIXTURES.drum!, hasParts: true },
}

const baseAssets: TheatreAssets = {
  world: TAXONOMY_CONCEPT_FIXTURES,
  metaByName: partedMeta,
  colouringById: {},
  live: false,
}

afterEach(() => {
  vi.unstubAllGlobals()
  clearWorldCatalogCache()
})

describe('api URL helpers for Silly Theatre', () => {
  it('builds picture, model, metadata, sound, and colouring URLs', () => {
    expect(etchPictureUrl('top hat', 128, 'child-vivid', 'blue')).toContain('colour=blue')
    expect(etchModelUrl('bear', 'standing', '', 'blue')).toContain('/api/etch/v1/models/bear/model.glb?variant=standing&colour=blue')
    expect(etchModelUrl('chair', 'theatre', 'low')).toContain('/api/etch/v1/models/chair/model.glb?variant=theatre&detail=low')
    expect(etchModelUrl('crown')).toBe('/api/etch/v1/models/crown/model.glb')
    expect(etchModelMetaUrl('bear', 'standing')).toContain('/api/etch/v1/models/bear/meta?variant=standing')
    expect(etchModelMetaUrl('crown')).toBe('/api/etch/v1/models/crown/meta')
    expect(etchBestSoundUrl('bear', 'growl')).toContain('/api/etch/v1/sounds/best.wav?name=bear&action=growl')
    expect(taxonomyColouringUrl([91, 633])).toContain('/api/taxonomy/v1/colouring?concept=91&concept=633')
  })
})

describe('vocab, parser, and words', () => {
  it('formats sentences across tenses and ignores unknown ids', () => {
    expect(displayWord(wordById('jump')!, 'present')).toBe('jumps')
    expect(displayWord(wordById('jump')!, 'past')).toBe('jumped')
    expect(displayWord(wordById('jump')!, 'progressive')).toBe('is jumping')
    expect(displayWord(wordById('bear')!, 'past')).toBe('bear')
    expect(formatSentence(['the', 'bear', 'jump', 'nope', '.'], 'past')).toBe('The bear jumped.')
    expect(formatSentence(['.'], 'present')).toBe('.')
    expect(formatSentence([], 'present')).toBe('')
  })

  it('keeps phrase chunks within server cap and splits prompts, vocab, and prose cleanly', () => {
    expect(PROMPT_LINES).toContain(FREE_STAGE_PROMPT)
    expect(PHRASE_LINES.length).toBeGreaterThan(100)
    expect(PHRASE_LINES.length).toBeLessThanOrEqual(500)
    expect(splitTheatreSpeech('')).toEqual([])
    expect(splitTheatreSpeech(REQUESTS[0]!.ask)).toEqual([REQUESTS[0]!.ask])
    expect(splitTheatreSpeech('The bear jumps slowly.')).toEqual(['the bear', 'jumps slowly'])
    expect(splitTheatreSpeech('The duck wears blue hat.')).toEqual(['the duck', 'wears', 'blue hat'])
    expect(splitTheatreSpeech('The duck wears umbrella when it is raining.')).toEqual([
      'the duck',
      'wears',
      'umbrella',
      'when',
      'it is raining',
    ])
    expect(splitTheatreSpeech('CRASH! 5000 kg squashed the chair!')).toEqual(['CRASH!', '5000 kg squashed the chair!'])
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
  it('resolves model variants and sound URLs', () => {
    expect(modelVariantOf('bear')).toBe('standing')
    expect(modelVariantOf('chair')).toBe('theatre')
    expect(modelVariantOf('tomato')).toBe('theatre')
    expect(modelVariantOf('top hat')).toBe('')
    expect(modelVariantOf('unknown')).toBe('')
    const urls = theatreSoundUrls()
    expect(urls.bear_growl).toContain('name=bear&action=growl')
    expect(urls.stage_boo).toContain('name=stage&action=boo')
    expect(urls.snore).toContain('name=stage&action=snore')
    expect(urls.tomato_splat).toContain('name=tomato&action=squish')
    expect(urls.apple_crunch).toContain('name=apple&action=crunch')
    expect(urls.apple_thud).toContain('name=apple&action=thud')
    expect(urls.crown_clink).toContain('name=crown&action=clink')
    expect(urls.glasses_clink).toContain('name=glasses&action=clink')
    expect(urls.hat_thud).toContain('name=top+hat&action=thud')
    expect(urls.bicycle_clatter).toContain('name=bicycle&action=clatter')
    expect(urls.fox_bark).toContain('name=fox&action=bark')
    expect(urls.penguin_honk).toContain('name=penguin&action=honk')
    expect(urls.dragon_roar).toContain('name=dragon&action=roar')
  })

  it('loads live taxonomy, etch model metadata, and colouring, and propagates taxonomy errors', async () => {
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
                  world: { ...TAXONOMY_CONCEPT_FIXTURES[9]!.world },
                },
                {
                  id: 633,
                  name: 'top hat',
                  heading: 'top hat',
                  category: 'clothing',
                  description: '',
                  pronunciation: null,
                  world: { ...TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'top hat')!.world },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
      }
      if (input.includes('/models/bear/meta')) {
        return Promise.resolve(
          new Response(JSON.stringify({ concept_id: 91, parts: [], width: 0.8, height: 1.7, depth: 0.6 }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      if (input.includes('/models/frog/meta')) {
        return Promise.resolve(new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      }
      if (input.includes('/models/top%20hat/meta')) {
        return Promise.resolve(
          new Response(JSON.stringify({ concept_id: 633, parts: [{ id: 'body' }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      if (input.includes('/colouring')) {
        return Promise.resolve(
          new Response(JSON.stringify([{ concept_id: 633, any_colour: true, usual: [] }]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      return Promise.resolve(new Response(null, { status: 404 }))
    })
    const live = await loadTheatreAssets('http://tax')
    expect(live.live).toBe(true)
    expect(live.metaByName.bear?.height).toBe(1.7)
    expect(live.metaByName['top hat']?.hasParts).toBe(true)
    expect(live.metaByName.frog?.height).toBe(1.0) // derived default when neither Etch nor Taxonomy provides size_m
    expect(live.colouringById[633]?.any_colour).toBe(true)

    clearWorldCatalogCache()
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
    await expect(loadTheatreAssets('http://tax')).rejects.toThrow('offline')

    clearWorldCatalogCache()
    vi.stubGlobal('fetch', (input: string) => {
      if (input.includes('/v1/concepts')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              concepts: [{ id: 91, name: 'bear', heading: 'bear', category: 'animal', description: '', pronunciation: null, world: null }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
      }
      if (input.includes('/models/duck/meta')) return Promise.reject(new Error('etch down'))
      if (input.includes('/colouring')) return Promise.resolve(new Response(null, { status: 500 }))
      return Promise.resolve(new Response(null, { status: 404 }))
    })
    const partial = await loadTheatreAssets('http://tax')
    expect(partial.live).toBe(false)
    expect(partial.colouringById).toEqual({})
    expect(partial.metaByName.bear?.conceptId).toBe(91)
    expect(partial.metaByName.bear?.hasParts).toBe(false)

    clearWorldCatalogCache()
    let colouringRequested = false
    vi.stubGlobal('fetch', (input: string) => {
      if (input.includes('/v1/concepts')) {
        return Promise.resolve(
          new Response(JSON.stringify({ concepts: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
        )
      }
      if (input.includes('/colouring')) colouringRequested = true
      return Promise.resolve(new Response(null, { status: 404 }))
    })
    const empty = await loadTheatreAssets('http://tax')
    expect(empty.live).toBe(false)
    expect(empty.colouringById).toEqual({})
    expect(colouringRequested).toBe(false)
  })
})

describe('director and requests', () => {
  it('guards colour strictly on meta.hasParts and supports right/wrong verdicts with audience clips and tomatoes', () => {
    const unparted: TheatreAssets = {
      world: TAXONOMY_CONCEPT_FIXTURES,
      metaByName: THEATRE_MODEL_META_FIXTURES,
      colouringById: {},
      live: false,
    }
    const noColour = direct(parseScript(['the', 'duck', 'wear', 'blue', 'hat', '.']), unparted, 'sunny')
    expect(noColour.story.sample(1).actors[0]?.attached?.colour).toBeUndefined()
    expect(noColour.factsUsed.some(f => f.includes('keeps natural colour'))).toBe(true)

    const right = direct(parseScript(['the', 'bear', 'jump', '.']), baseAssets, 'sunny', 'present', 'right')
    const rightEnd = right.story.sample(right.story.duration - 0.1)
    expect(rightEnd.audienceClip).toBe('applause')
    expect(rightEnd.spotlight).toBe(true)
    expect(rightEnd.actors[0]?.clip).toBe('bow')
    expect(rightEnd.caption).toContain('You did it!')

    const wrong = direct(parseScript(['the', 'bear', 'sleep', '.']), baseAssets, 'sunny', 'present', 'wrong')
    const wrongCues = wrong.story.cuesIn(0, wrong.story.duration)
    expect(wrongCues).toContain('snore')
    expect(wrongCues).toContain('stage_boo')
    expect(wrongCues).toContain('tomato_splat')
    const midWrong = wrong.story.sample(wrong.story.duration - 1.1)
    expect(midWrong.audienceClip).toBe('boo')
    expect(midWrong.tomatoes.some(t => t.visible)).toBe(true)
    expect(midWrong.actors[0]?.clip).toBe('shrug')
    expect(midWrong.caption).toContain('Boo!')
    const lateWrong = wrong.story.sample(wrong.story.duration - 0.02)
    expect(lateWrong.tomatoes.every(t => !t.visible)).toBe(true)

    // Curtain starts closed at t=0 and opens fully after opening beat.
    expect(right.story.sample(0).curtain).toBe(0)
    expect(right.story.sample(0.7).curtain).toBe(1)
  })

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
    expect(blueHat.story.sample(1).actors[0]?.attached?.colour).toBe('blue')

    const blueBear = direct(parseScript(['the', 'blue', 'bear', 'wear', 'red', 'apple', '.']), baseAssets, 'sunny')
    expect(blueBear.outcomes).toContain('silly-paint')
    expect(blueBear.story.sample(1).actors[0]?.colour).toBeUndefined()
    expect(blueBear.story.sample(1).actors[0]?.tint).toBe('blue')
    expect(blueBear.factsUsed.some(f => f.includes('natural colour'))).toBe(true)

    const partedBearAssets: TheatreAssets = {
      ...baseAssets,
      metaByName: {
        ...partedMeta,
        bear: { ...THEATRE_MODEL_META_FIXTURES.bear!, hasParts: true },
      },
    }
    const partedBlueBear = direct(parseScript(['the', 'blue', 'bear', 'jump', '.']), partedBearAssets, 'sunny')
    expect(partedBlueBear.story.sample(1).actors[0]?.colour).toBe('blue')
    expect(partedBlueBear.story.sample(1).actors[0]?.tint).toBe('blue')
    expect(partedBlueBear.outcomes).toContain('silly-paint')
    expect(partedBlueBear.factsUsed.some(f => f.includes('natural colour'))).toBe(true)

    const blueFoodSubject = direct(
      {
        clauses: [{ subject: { word: { id: 'apple', kind: 'actor', label: 'apple', concept: 'apple' }, colour: 'blue' } }],
        connector: null,
        ending: '.',
        raw: [],
      },
      {
        ...baseAssets,
        metaByName: { ...partedMeta, apple: { ...THEATRE_MODEL_META_FIXTURES.apple!, hasParts: true } },
      },
      'sunny',
    )
    expect(blueFoodSubject.outcomes).toContain('silly-paint')
    expect(blueFoodSubject.story.sample(1).actors[0]?.colour).toBe('blue')
    expect(blueFoodSubject.story.sample(1).actors[0]?.tint).toBe('blue')

    const unpartedToySubject = direct(
      {
        clauses: [{ subject: { word: { id: 'fox', kind: 'actor', label: 'fox', concept: 'fox' }, colour: 'blue' } }],
        connector: null,
        ending: '.',
        raw: [],
      },
      {
        ...baseAssets,
        world: [
          {
            id: 90,
            name: 'fox',
            heading: 'fox',
            plural: '',
            kind: 'illustration',
            kind_of: [],
            meaning: '',
            merged: {},
            names: [{ text: 'fox', tags: '', source: 'added' }],
            subject_group: '',
            variants: '',
            world_variants: {},
            category: 'toys',
            description: '',
            pronunciation: null,
            world: null,
          },
        ],
        metaByName: { ...partedMeta, fox: { ...THEATRE_MODEL_META_FIXTURES.fox!, hasParts: false } },
      },
      'sunny',
    )
    expect(unpartedToySubject.story.sample(1).actors[0]?.colour).toBeUndefined()
    expect(unpartedToySubject.story.sample(1).actors[0]?.tint).toBe('blue')
    expect(unpartedToySubject.outcomes).toContain('silly-paint')

    const eyes = direct(parseScript(['the', 'bear', 'wear', 'glasses', '.']), baseAssets, 'sunny')
    expect(eyes.story.sample(1).actors[0]?.attached?.bone).toBe('head')

    const rainDry = direct(parseScript(['the', 'duck', 'wear', 'umbrella', 'when', 'it-rains', '.']), baseAssets, 'sunny')
    expect(rainDry.outcomes).toContain('dry')
    expect(rainDry.story.sample(0.8).rain).toBe(true)
    expect(rainDry.story.sample(0.8).actors[0]?.attached?.bone).toBe('hand.R')
    const sunnyUmbrella = direct(parseScript(['the', 'duck', 'wear', 'umbrella', '.']), baseAssets, 'sunny')
    expect(sunnyUmbrella.outcomes).not.toContain('dry')

    const eatChair = direct(parseScript(['the', 'bear', 'eat', 'chair', '.']), baseAssets, 'sunny')
    expect(eatChair.outcomes).toContain('cannot-eat')
    expect(eatChair.story.sample(1.2).actors[0]?.sillyMark).toBe('clank')
    const eatBlueChair = direct(parseScript(['the', 'bear', 'eat', 'blue', 'chair', '.']), baseAssets, 'sunny')
    expect(eatBlueChair.story.sample(1.2).actors[0]?.prop?.colour).toBe('blue')

    const eatCake = direct(parseScript(['the', 'bear', 'eat', 'cake', '.']), baseAssets, 'sunny')
    expect(eatCake.outcomes).not.toContain('cannot-eat')
    expect(eatCake.story.cuesIn(0, eatCake.story.duration)).toContain('chew')
    expect(eatCake.story.sample(1.6).actors[0]?.prop?.scale).toBeLessThan(0.9)

    const eatApple = direct(parseScript(['the', 'bear', 'eat', 'apple', '.']), baseAssets, 'sunny')
    expect(eatApple.story.cuesIn(0, eatApple.story.duration)).toContain('apple_crunch')
    expect(direct(parseScript(['the', 'bear', 'drop', 'apple', '.']), baseAssets, 'sunny').story.cuesIn(0, 3)).toContain('apple_thud')
    expect(direct(parseScript(['the', 'bear', 'drop', 'crown', '.']), baseAssets, 'sunny').story.cuesIn(0, 3)).toContain('crown_clink')
    expect(direct(parseScript(['the', 'bear', 'drop', 'glasses', '.']), baseAssets, 'sunny').story.cuesIn(0, 3)).toContain('glasses_clink')
    expect(direct(parseScript(['the', 'bear', 'drop', 'hat', '.']), baseAssets, 'sunny').story.cuesIn(0, 3)).toContain('hat_thud')
    expect(direct(parseScript(['the', 'bear', 'drop', 'bicycle', '.']), baseAssets, 'sunny').story.cuesIn(0, 3)).toContain(
      'bicycle_clatter',
    )
    expect(direct(parseScript(['the', 'bear', 'drop', 'drum', '.']), baseAssets, 'sunny').story.cuesIn(0, 3)).toContain('drum')
    expect(direct(parseScript(['the', 'bear', 'drop', 'chair', '.']), baseAssets, 'sunny').story.cuesIn(0, 3)).toContain('thud')

    const squash = direct(parseScript(['the', 'elephant', 'sit', 'chair', '.']), baseAssets, 'sunny')
    expect(squash.outcomes).toContain('squash')
    expect(squash.story.sample(1.8).actors[0]?.prop?.broken).toBe(true)

    const rideBike = direct(parseScript(['the', 'frog', 'ride', 'bicycle', '.']), baseAssets, 'sunny')
    expect(rideBike.outcomes).toContain('comfy-seat')

    const heavyRide = direct(parseScript(['the', 'elephant', 'ride', 'bicycle', '.']), baseAssets, 'sunny')
    expect(heavyRide.outcomes).toContain('squash')

    const floatBalloon = direct(parseScript(['the', 'bear', 'drop', 'balloon', '.']), baseAssets, 'sunny')
    expect(floatBalloon.outcomes).toContain('float')
    expect(floatBalloon.story.sample(1.9).actors[0]?.prop?.y).toBeGreaterThan(floatBalloon.story.sample(0.7).actors[0]?.prop?.y ?? 0)

    const dropCake = direct(parseScript(['the', 'bear', 'drop', 'cake', '.']), baseAssets, 'sunny')
    expect(dropCake.story.sample(1.2).actors[0]?.sillyMark).toBe('splat')
    const dropDrum = direct(parseScript(['the', 'bear', 'drop', 'drum', '.']), baseAssets, 'sunny')
    expect(dropDrum.story.sample(2.1).actors[0]?.prop?.scaleY).toBe(0.72)
    const dropHat = direct(parseScript(['the', 'bear', 'drop', 'hat', '.']), baseAssets, 'sunny')
    expect(dropHat.story.sample(0.9).actors[0]?.prop?.scaleY).toBe(1)

    const moods = [
      direct(parseScript(['the', 'bear', 'is', 'happy', '.']), baseAssets, 'sunny'),
      direct(parseScript(['the', 'bear', 'is', 'sad', '.']), baseAssets, 'sunny'),
      direct(parseScript(['the', 'bear', 'is', 'angry', '.']), baseAssets, 'sunny'),
      direct(parseScript(['the', 'bear', 'is', 'surprised', '?']), baseAssets, 'sunny'),
    ]
    expect(moods[0]!.story.sample(1).actors[0]?.clip).toBe('pleased')
    expect(moods[1]!.story.sample(1).actors[0]?.clip).toBe('sad')
    expect(moods[2]!.story.sample(1).actors[0]?.clip).toBe('grumpy')
    expect(moods[3]!.outcomes).toContain('question')
    expect(moods[3]!.story.sample(moods[3]!.story.duration - 0.1).actors[0]?.sillyMark).toBe('question')

    const danceAndWalk = direct(
      parseScript(['the', 'fox', 'walk', 'quietly', 'and', 'the', 'duck', 'dance', 'drum', '!']),
      baseAssets,
      'sunny',
    )
    expect(danceAndWalk.outcomes).toContain('exclamation')
    expect(danceAndWalk.story.sample(danceAndWalk.story.duration - 0.1).spotlight).toBe(true)
    expect(danceAndWalk.story.sample(0.65 + 1.65 * 0.65 * 0.5).actors[0]?.turn).toBe(-55)

    const butLoud = direct(parseScript(['the', 'frog', 'sleep', 'but', 'the', 'fox', 'sing', 'loudly', '!']), baseAssets, 'sunny')
    expect(butLoud.story.sample(2.8).caption).toContain('BUT')
    const becauseOrder = direct(
      parseScript(['the', 'bear', 'is', 'sad', 'because', 'the', 'bear', 'drop', 'cake', '.']),
      baseAssets,
      'sunny',
    )
    expect(becauseOrder.outcomes).toContain('because-order')
    expect(becauseOrder.story.sample(1.0).caption).toContain('drops')
    expect(becauseOrder.story.sample(2.8).caption).toContain('sad')

    const butQuiet = direct(parseScript(['the', 'frog', 'sleep', 'but', 'the', 'duck', 'sing', '!']), baseAssets, 'sunny')
    expect(butQuiet.story.sample(1.0).caption).toContain('snoozes')
    expect(butQuiet.story.sample(2.8).shakeX).toBe(0)
    expect(butQuiet.story.sample(2.8).actors[0]?.mood).toBe('surprised')
    expect(butQuiet.story.sample(butQuiet.story.duration - 0.1).actors[0]?.mood).toBe('sleep')
    expect(direct(parseScript(['the', 'bear', 'is', 'happy', '!']), baseAssets, 'sunny').story.sample(2.6).actors[0]?.mood).toBe('happy')
    expect(direct(parseScript(['the', 'bear', 'jump', '!']), baseAssets, 'sunny').story.sample(2.6).actors[0]?.mood).toBe('surprised')

    const slowly = direct(parseScript(['the', 'frog', 'jump', 'slowly', '.']), baseAssets, 'sunny')
    const quickly = direct(parseScript(['the', 'frog', 'jump', 'quickly', '.']), baseAssets, 'sunny')
    expect(slowly.story.duration).toBeGreaterThan(quickly.story.duration)

    const pastJump = direct(parseScript(['the', 'frog', 'jump', '.']), baseAssets, 'sunny', 'past')
    expect(pastJump.story.sample(1).sepia).toBe(true)
    const progJump = direct(parseScript(['the', 'frog', 'jump', '.']), baseAssets, 'sunny', 'progressive')
    expect(progJump.story.sample(0.65 + 1.65 * 0.25).actors[0]?.y).toBeGreaterThan(0.5)
    expect(progJump.story.sample(0.65 + 1.65 * 0.5).actors[0]?.y).toBeCloseTo(0, 1)

    const liveColAssets: TheatreAssets = {
      ...baseAssets,
      world: [
        {
          id: 633,
          name: 'top hat',
          heading: 'top hat',
          plural: '',
          kind: 'illustration',
          kind_of: [],
          meaning: '',
          merged: {},
          names: [{ text: 'top hat', tags: '', source: 'added' }],
          subject_group: '',
          variants: '',
          world_variants: {},
          category: 'clothing',
          description: '',
          pronunciation: null,
          world: null,
        },
      ],
      colouringById: { 633: { concept_id: 633, any_colour: true, usual: [] } },
    }
    const liveCol = direct(parseScript(['the', 'bear', 'wear', 'red', 'hat', '.']), liveColAssets, 'sunny')
    expect(liveCol.factsUsed.length).toBe(0)

    const bigBear = direct(parseScript(['big', 'bear', 'jump', 'loudly', '.']), baseAssets, 'sunny')
    expect(bigBear.story.sample(1).shakeX).not.toBe(0)
    const tinyBear = direct(parseScript(['tiny', 'bear', 'wear', 'blue', 'umbrella', '.']), baseAssets, 'sunny')
    expect(tinyBear.story.sample(1).caption).toContain('holds')
    const missingStop = direct(parseScript(['the', 'bear', 'jump']), baseAssets, 'sunny')
    expect(missingStop.story.sample(missingStop.story.duration - 0.1).caption).toContain('No full stop')
    expect(direct(parseScript(['the', 'penguin', 'sing', '.']), baseAssets, 'sunny').story.sample(1).caption).toContain('sweetly')
    expect(direct(parseScript(['the', 'dragon', 'eat', 'red', 'cake', '.']), baseAssets, 'sunny').story.sample(1).caption).toContain(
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
    expect(parseScript(['tiny', 'hat']).clauses[0]?.subject.size).toBeUndefined()
    expect(parseScript(['sad', 'bear']).clauses[0]?.mood).toBe('sad')
    expect(formatSentence(['the', 'bear', 'is', 'sad', '.'], 'past')).toBe('The bear was sad.')
    expect(formatSentence(['the', 'duck', 'wear', 'umbrella', 'when', 'it-rains', '.'], 'past')).toBe(
      'The duck wore umbrella when it rained.',
    )

    const emptyWorld = (size_m: number, mass_kg: number) => ({
      variant: '',
      measure: 'h' as const,
      size_m,
      mass_kg,
      shape_hint: 'box' as const,
      restitution: null,
      friction: null,
      typical_materials: [],
      usual_colours: [],
      affordances: [],
      wear_slot: null,
      actions: [],
      states: [],
      material_family: null,
      density_kg_m3: null,
      sound_actions: {},
      parts: [],
      basis: 'estimate' as const,
      source: 'test',
    })
    const bareConcept = (id: number, name: string, category: string, world: ReturnType<typeof emptyWorld> | null) => ({
      id,
      name,
      heading: name,
      plural: '',
      kind: 'illustration',
      kind_of: [],
      meaning: '',
      merged: {},
      names: [{ text: name, tags: '', source: 'added' }],
      subject_group: '',
      variants: '',
      world_variants: {},
      category,
      description: '',
      pronunciation: null,
      world,
    })
    const customAssets: TheatreAssets = {
      ...baseAssets,
      world: [
        bareConcept(0, 'bear', 'animals', null),
        bareConcept(90, 'fox', 'toys', emptyWorld(1.4, 15)),
        bareConcept(91, 'top hat', 'clothing', emptyWorld(0.25, 0.3)),
      ],
      metaByName: {
        ...partedMeta,
        fox: { ...THEATRE_MODEL_META_FIXTURES.fox!, hasParts: true },
      },
      colouringById: {
        90: { concept_id: 90, any_colour: true, usual: [] },
      },
    }
    const ghostPlan = direct(parseScript(['the', 'bear', 'sit', 'hat', '.']), customAssets, 'sunny')
    expect(ghostPlan.factsUsed.some(f => f.includes('none'))).toBe(true)
    const cannotEat = direct(parseScript(['the', 'fox', 'eat', 'cake', '.']), customAssets, 'sunny')
    expect(cannotEat.outcomes).toContain('cannot-eat')
    expect(cannotEat.story.sample(1.2).actors[0]?.sillyMark).toBe('spark')
    const blueFox = direct(parseScript(['the', 'blue', 'fox', 'walk', '.']), customAssets, 'sunny')
    expect(blueFox.outcomes).not.toContain('silly-paint')
    expect(blueFox.story.sample(1).actors[0]?.colour).toBe('blue')
    const bigBalloon = direct(parseScript(['the', 'bear', 'drop', 'big', 'balloon', '.']), baseAssets, 'sunny')
    const tinyBalloon = direct(parseScript(['the', 'bear', 'drop', 'tiny', 'balloon', '.']), baseAssets, 'sunny')
    expect(bigBalloon.story.sample(0.8).actors[0]?.prop?.scale).toBeGreaterThan(tinyBalloon.story.sample(0.8).actors[0]?.prop?.scale ?? 0)
    const mixedSpeed = direct(
      parseScript(['the', 'frog', 'jump', 'slowly', 'and', 'the', 'duck', 'sing', 'quickly', '.']),
      baseAssets,
      'sunny',
    )
    expect(mixedSpeed.story.cuesIn(0.65, 1.2)).toContain('duck_quack')
    const threeClauses = direct(
      parseScript(['the', 'bear', 'jump', 'and', 'the', 'duck', 'sing', 'but', 'the', 'cat', 'sleep', '.']),
      baseAssets,
      'sunny',
    )
    expect(threeClauses.story.sample(1).actors.map(a => a.concept)).toEqual(['bear', 'duck', 'cat'])
    expect(threeClauses.story.sample(2.8).caption).toContain('BUT…')
    expect(threeClauses.story.sample(2.8).actors[0]?.mood).toBe('surprised')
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
      'join-but': ['the', 'frog', 'sleep', 'but', 'the', 'fox', 'sing', 'loudly', '!'],
      'because-drop': ['the', 'bear', 'is', 'sad', 'because', 'drop', 'cake', '.'],
      'weather-check': ['the', 'duck', 'wear', 'umbrella', 'when', 'it-rains', '.'],
    }
    for (const req of REQUESTS) {
      const script = parseScript(samples[req.id]!)
      const perf = direct(script, baseAssets, req.weather ?? 'sunny')
      expect(req.match(script, perf.outcomes), req.id).toBe(true)
    }
    const rainCheckIf = parseScript(['the', 'duck', 'wear', 'umbrella', 'if', 'it-rains', '.'])
    expect(REQUESTS.at(-1)!.match(rainCheckIf, direct(rainCheckIf, baseAssets, 'rainy').outcomes)).toBe(true)
    const comfySit = parseScript(['the', 'frog', 'sit', 'chair', '.'])
    expect(REQUESTS.find(r => r.id === 'big-crash')!.match(comfySit, direct(comfySit, baseAssets, 'sunny').outcomes)).toBe(true)
    const noFeeling = parseScript(['the', 'bear', 'drop', 'cake', 'because', 'the', 'bear', 'drop', 'balloon', '.'])
    expect(REQUESTS.find(r => r.id === 'because-drop')!.match(noFeeling, [])).toBe(false)
    const missingRain = parseScript(['the', 'duck', 'wear', 'umbrella', 'when', '.'])
    expect(REQUESTS.find(r => r.id === 'weather-check')!.match(missingRain, ['dry'])).toBe(false)
  })
})
