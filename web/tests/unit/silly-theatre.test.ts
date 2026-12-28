import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  etchBestSoundUrl,
  etchModelMetaUrl,
  etchModelUrl,
  etchPictureUrl,
  etchSoundsUrl,
  etchSoundUrl,
  taxonomyColouringUrl,
  type TheatreRequestOut,
} from '../../src/api'
import { fetchVariedSoundUrls, modelVariantOf, theatreSoundUrls, type TheatreAssets } from '../../src/games/silly-theatre/assets'
import { direct } from '../../src/games/silly-theatre/director'
import { parseScript } from '../../src/games/silly-theatre/parser'
import { CHAPTERS } from '../../src/games/silly-theatre/chapters'
import { BLANK, LEVELS, matchRequest } from '../../src/games/silly-theatre/requests'
import { FALLBACK_CURTAIN_Z, STAGE_Z, stageCamera } from '../../src/games/silly-theatre/TheatreStage3D'
import { displayWord, formatSentence, wordById, wordPicture, WORDS } from '../../src/games/silly-theatre/vocab'
import { FREE_STAGE_PROMPT, PHRASE_LINES, PROMPT_LINES, sayWord, splitTheatreSpeech } from '../../src/games/silly-theatre/words'
import { clearWorldCatalogCache } from '../../src/games/world'
import sillyRuns from '../../src/mocks/silly-theatre-runs.json'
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
    expect(etchSoundsUrl('stage', 'applause')).toContain('/api/etch/v1/sounds?name=stage&action=applause')
    expect(etchSoundUrl(152)).toContain('/api/etch/v1/sounds/152.wav')
    expect(taxonomyColouringUrl([91, 633])).toContain('/api/taxonomy/v1/colouring?concept=91&concept=633')
  })
})

describe('vocab, parser, and words', () => {
  it('formats sentences across tenses and ignores unknown ids', () => {
    expect(displayWord(wordById('jump')!, 'present')).toBe('jumps')
    expect(displayWord(wordById('jump')!, 'past')).toBe('jumped')
    expect(displayWord(wordById('jump')!, 'progressive')).toBe('is jumping')
    expect(displayWord(wordById('bear')!, 'past')).toBe('bear')
    expect(wordPicture(wordById('bear')!)).toBe('bear')
    expect(wordPicture(wordById('hat')!)).toBe('top hat')
    expect(wordPicture(wordById('sit')!)).toBe('seat')
    expect(wordPicture(wordById('sad')!)).toBe('sad')
    expect(wordPicture(wordById('the')!)).toBeUndefined()
    expect(wordPicture(wordById('is')!)).toBeUndefined()
    for (const w of WORDS) {
      if (w.kind !== 'punctuation' && (w.kind !== 'structure' || w.id === 'it-rains')) {
        expect(wordPicture(w), w.id).toBeTruthy()
      }
    }
    expect(wordPicture(wordById('hold')!)).toBe('hand')
    expect(wordPicture(wordById('a')!)).toBeUndefined()
    expect(wordPicture(wordById('an')!)).toBeUndefined()
    expect(wordPicture(wordById('on')!)).toBeUndefined()
    expect(formatSentence(['the', 'bear', 'jump', 'nope', '.'], 'past')).toBe('The bear jumped.')
    expect(formatSentence(['the', 'duck', 'hold', 'an', 'umbrella', 'when', 'it-rains'], 'present')).toBe(
      'The duck holds an umbrella when it rains',
    )
    expect(formatSentence(['.'], 'present')).toBe('.')
    expect(formatSentence([], 'present')).toBe('')
  })

  it('keeps prompts and phrase chunks within server cap and covers every prompt, run sentence, and outcome verdict', () => {
    expect(PROMPT_LINES).toContain(FREE_STAGE_PROMPT)
    expect(PROMPT_LINES.length).toBeLessThanOrEqual(500)
    expect(PHRASE_LINES.length).toBeGreaterThan(100)
    expect(PHRASE_LINES.length).toBeLessThanOrEqual(500)
    expect(sayWord(wordById('.')!, 'present')).toBe('full stop')
    expect(sayWord(wordById('!')!, 'present')).toBe('exclamation mark')
    expect(sayWord(wordById('?')!, 'present')).toBe('question mark')
    expect(sayWord(wordById('jump')!, 'past')).toBe('jumped')
    expect(sayWord(wordById('hold')!, 'past')).toBe('held')
    expect(splitTheatreSpeech('')).toEqual([])
    expect(splitTheatreSpeech('...')).toEqual([])
    expect(splitTheatreSpeech(LEVELS[0]!.ask)).toEqual([LEVELS[0]!.ask])
    expect(splitTheatreSpeech('The bear jumps slowly.')).toEqual(['the bear', 'jumps slowly'])
    expect(splitTheatreSpeech('The duck wears a blue hat.')).toEqual(['the duck', 'wears', 'a blue hat'])
    expect(splitTheatreSpeech('The duck holds an umbrella when it is raining.')).toEqual([
      'the duck',
      'holds',
      'an umbrella',
      'when',
      'it is raining',
    ])
    expect(splitTheatreSpeech('The duck stays dry under the umbrella! You did it!')).toEqual([
      'The duck stays dry under the umbrella!',
      'You did it!',
    ])
    expect(splitTheatreSpeech('Crash! The elephant squashed the chair! You did it!')).toEqual([
      'Crash!',
      'the elephant',
      'squashed',
      'the chair',
      'You did it!',
    ])
    expect(splitTheatreSpeech('CRASH! 5000 kg squashed the chair!')).toEqual(['CRASH!', '5000 kg squashed the chair!'])

    const known = new Set([...PROMPT_LINES, ...PHRASE_LINES])
    const checkSpoken = (text: string, context: string) => {
      const chunks = splitTheatreSpeech(text)
      expect(chunks.length, context).toBeGreaterThan(0)
      for (const chunk of chunks) expect(known.has(chunk), `${context}: "${chunk}" from "${text}"`).toBe(true)
    }

    for (const line of PROMPT_LINES) checkSpoken(line, 'prompt')
    for (const row of sillyRuns.answers) {
      for (const tense of ['present', 'past', 'progressive'] as const) {
        checkSpoken(formatSentence(row.tiles, tense), `${row.level}:${row.position}:${tense}`)
        const perf = direct(parseScript(row.tiles), baseAssets, 'sunny', tense)
        const summary = perf.notes.join(' ')
        checkSpoken(summary, `free:${tense}:${row.tiles.join(' ')}`)
        checkSpoken(`${summary} You did it!`, `right:${tense}:${row.tiles.join(' ')}`)
        checkSpoken('Boo! Not quite — try again!', 'wrong')
        checkSpoken('Hmm… is that a question?', 'question')
      }
    }
    for (const sample of [
      ['the', 'duck', 'hold', 'an', 'umbrella', 'when', 'it-rains'],
      ['the', 'duck', 'hold', 'blue', 'hat'],
      ['the', 'duck', 'wear', 'umbrella'],
      ['the', 'cat', 'wear', 'cake'],
      ['the', 'bear', 'eat', 'glasses'],
      ['the', 'bear', 'eat', 'apple'],
      ['the', 'bear', 'eat', 'cake'],
      ['the', 'elephant', 'sit', 'on', 'the', 'chair'],
      ['the', 'frog', 'ride', 'the', 'bicycle'],
      ['the', 'bear', 'drop', 'the', 'balloon'],
      ['the', 'bear', 'drop', 'the', 'cake'],
      ['the', 'penguin', 'sing'],
      ['the', 'bear', 'sleep'],
      ['the', 'bear', 'is', 'sad'],
      ['the', 'bear', 'is', 'happy'],
      ['the', 'bear', 'is', 'angry'],
      ['the', 'bear', 'is', 'surprised'],
      ['the', 'bear', 'is', 'sad', 'because', 'the', 'bear', 'drop', 'a', 'cake'],
    ]) {
      const perf = direct(parseScript(sample), baseAssets, sample.includes('it-rains') ? 'rainy' : 'sunny')
      checkSpoken(perf.notes.join(' '), `sample:${sample.join(' ')}`)
    }

    // Anything can be built on the free stage: the same jumble of tiles each time, so a miss can be found again.
    let seed = 5
    const pick = (n: number) => (seed = (seed * 48_271) % 2_147_483_647) % n
    const missed = new Set<string>()
    const hear = (text: string) => {
      for (const chunk of splitTheatreSpeech(text)) if (!known.has(chunk)) missed.add(chunk)
    }
    for (let at = 0; at < 4000; at += 1) {
      const tiles = Array.from({ length: 1 + pick(8) }, () => WORDS[pick(WORDS.length)]!.id)
      const tense = (['present', 'past', 'progressive'] as const)[at % 3]!
      hear(formatSentence(tiles, tense))
      const summary = direct(parseScript(tiles), baseAssets, at % 2 ? 'sunny' : 'rainy', tense).notes.join(' ')
      hear(summary)
    }
    expect([...missed].slice(0, 40)).toEqual([])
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
    expect(typeof urls.applause).toBe('function')
  })

  it('loads varied sound URLs from Etch and falls back to best.wav on empty, HTTP error, or network error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: 152 }, { id: 'skip' }, { id: 153 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    const varied = await (theatreSoundUrls().applause as () => Promise<readonly string[]>)()
    expect(varied).toEqual([etchSoundUrl(152), etchSoundUrl(153)])

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'nope' }]), { status: 200 })))
    expect(await fetchVariedSoundUrls('stage', 'applause')).toEqual([etchBestSoundUrl('stage', 'applause')])

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 500 })))
    expect(await fetchVariedSoundUrls('stage', 'applause')).toEqual([etchBestSoundUrl('stage', 'applause')])

    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')))
    expect(await fetchVariedSoundUrls('stage', 'applause')).toEqual([etchBestSoundUrl('stage', 'applause')])
  })

  it('zooms the stage camera smoothly as the curtain opens and clamps outside [0, 1]', () => {
    const closed = stageCamera(0)
    const half = stageCamera(0.5)
    const open = stageCamera(1)
    expect(open.position[2]).toBeLessThan(closed.position[2])
    expect(open.fov).toBeLessThan(closed.fov)
    expect(half.position[2]).toBeCloseTo((closed.position[2] + open.position[2]) / 2)
    expect(half.fov).toBeCloseTo((closed.fov + open.fov) / 2)
    expect(stageCamera(-1)).toEqual(closed)
    expect(stageCamera(2)).toEqual(open)
    expect(STAGE_Z).toBeGreaterThan(0)
    expect(FALLBACK_CURTAIN_Z).toBeGreaterThanOrEqual(0.9)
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
    expect(empty.outcomes).toEqual([])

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
    const rainHold = direct(parseScript(['the', 'duck', 'hold', 'an', 'umbrella', 'when', 'it-rains']), baseAssets, 'rainy')
    expect(rainHold.outcomes).toContain('dry')
    expect(rainHold.notes[0]).toBe('The duck stays dry under the umbrella!')
    const holdHat = direct(parseScript(['the', 'duck', 'hold', 'a', 'blue', 'hat']), baseAssets, 'sunny')
    expect(holdHat.outcomes).not.toContain('silly-hat')
    expect(holdHat.story.sample(1).actors[0]?.attached?.bone).toBe('hand.R')
    expect(holdHat.story.sample(1).actors[0]?.attached?.colour).toBe('blue')
    expect(holdHat.notes[0]).toBe('The duck holds the blue hat.')
    const holdPlainHat = direct(parseScript(['the', 'duck', 'hold', 'hat']), baseAssets, 'sunny')
    expect(holdPlainHat.story.sample(1).actors[0]?.attached?.colour).toBeUndefined()
    expect(holdPlainHat.notes[0]).toBe('The duck holds the hat.')
    const holdUnpartedBlueHat = direct(
      parseScript(['the', 'duck', 'hold', 'a', 'blue', 'hat']),
      { ...baseAssets, metaByName: THEATRE_MODEL_META_FIXTURES },
      'sunny',
    )
    expect(holdUnpartedBlueHat.story.sample(1).actors[0]?.attached?.colour).toBeUndefined()
    const sunnyUmbrella = direct(parseScript(['the', 'duck', 'wear', 'umbrella', '.']), baseAssets, 'sunny')
    expect(sunnyUmbrella.outcomes).not.toContain('dry')
    expect(direct(parseScript(['the', 'elephant', 'sit', 'on', 'the', 'chair']), baseAssets, 'sunny').notes[0]).toBe(
      'Crash! The elephant squashed the chair!',
    )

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
    const noStop = direct(parseScript(['the', 'bear', 'jump']), baseAssets, 'sunny')
    expect(noStop.story.sample(noStop.story.duration - 0.1).audienceClip).toBe('applause')
    expect(noStop.story.sample(noStop.story.duration - 0.1).actors[0]?.clip).toBe('bow')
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

  it('has four requests and a bonus in every chapter, each with its own name', () => {
    for (const { id } of CHAPTERS) {
      const own = LEVELS.filter(level => level.chapter === id)
      expect(
        own.map(({ bonus }) => bonus ?? false),
        id,
      ).toEqual([false, false, false, false, true])
    }
    expect(new Set(LEVELS.map(({ name }) => name)).size).toBe(LEVELS.length)
  })

  it('can answer every request made by hand and agrees with every Python ladder run fixture', () => {
    const byId = (id: string) => LEVELS.find(level => level.id === id)!
    const samples: Record<string, string[]> = {
      'pick-animal': ['the', 'frog', 'jump'],
      'make-sad': ['the', 'bear', 'is', 'sad'],
      'pick-action': ['the', 'duck', 'dance'],
      'who-and-what': ['the', 'cat', 'sleep'],
      'how-fast': ['the', 'frog', 'jump', 'slowly'],
      'describe-and-wear': ['the', 'duck', 'wear', 'a', 'blue', 'hat'],
      'read-and-pick': ['the', 'bear', 'is', 'happy'],
      'silly-wear': ['the', 'cat', 'wear', 'the', 'cake'],
      'join-and': ['the', 'bear', 'dance', 'and', 'the', 'duck', 'sing'],
      'weather-check': ['the', 'duck', 'hold', 'an', 'umbrella', 'when', 'it-rains'],
      'out-walking': ['the', 'cat', 'walk'],
      'surprise-frog': ['the', 'frog', 'is', 'surprised'],
      'sing-loudly': ['the', 'bear', 'sing', 'loudly'],
      'red-crown': ['the', 'penguin', 'wear', 'a', 'red', 'crown'],
      'read-who': ['the', 'duck', 'dance'],
      'too-heavy': ['the', 'elephant', 'sit', 'on', 'the', 'chair'],
      'silly-fox': ['the', 'fox', 'wear', 'the', 'apple'],
      'but-fox': ['the', 'frog', 'sleep', 'but', 'the', 'fox', 'sing', 'loudly'],
      'and-cat': ['the', 'frog', 'jump', 'and', 'the', 'cat', 'walk'],
      'but-dragon': ['the', 'dragon', 'sleep', 'but', 'the', 'cat', 'sing', 'loudly'],
      'and-penguin': ['the', 'fox', 'dance', 'and', 'the', 'penguin', 'jump'],
      'because-bear': ['the', 'bear', 'is', 'sad', 'because', 'the', 'bear', 'drop', 'a', 'cake'],
      'because-frog': ['the', 'frog', 'is', 'surprised', 'because', 'the', 'frog', 'drop', 'a', 'balloon'],
      'rain-fox': ['the', 'fox', 'hold', 'an', 'umbrella', 'when', 'it-rains'],
      'because-penguin': ['the', 'penguin', 'is', 'sad', 'because', 'the', 'duck', 'drop', 'a', 'cake'],
    }
    for (const req of LEVELS) {
      const script = parseScript(samples[req.id]!)
      const perf = direct(script, baseAssets, req.weather)
      expect(matchRequest(req, script, perf.outcomes), req.id).toBe(true)
      // The gaps are filled, or the sentence built, from the words on offer.
      const gaps = samples[req.id]!.filter((_, at) => req.given.length === 0 || req.given[at] === BLANK)
      for (const word of gaps) expect(req.deck, req.id).toContain(word)
    }
    // Flexible short phrasing still matches alongside proper grammar.
    const shortRain = parseScript(['the', 'duck', 'wear', 'umbrella', 'when', 'it-rains'])
    expect(matchRequest(byId('weather-check'), shortRain, direct(shortRain, baseAssets, 'rainy').outcomes)).toBe(true)
    const shortHat = parseScript(['the', 'duck', 'wear', 'blue', 'hat'])
    expect(matchRequest(byId('describe-and-wear'), shortHat, direct(shortHat, baseAssets, 'sunny').outcomes)).toBe(true)
    const rainCheckIf = parseScript(['the', 'duck', 'wear', 'umbrella', 'if', 'it-rains'])
    expect(matchRequest(byId('weather-check'), rainCheckIf, direct(rainCheckIf, baseAssets, 'rainy').outcomes)).toBe(true)
    const heavyReq = sillyRuns.runs[7]!.puzzles.find(p => p.puzzle.goal.kind === 'chair-weight')?.puzzle as TheatreRequestOut | undefined
    expect(heavyReq).toBeDefined()
    const comfySit = parseScript(['the', 'frog', 'sit', 'chair'])
    expect(matchRequest(heavyReq!, comfySit, direct(comfySit, baseAssets, 'sunny').outcomes)).toBe(false)
    const squashSit = parseScript(['the', 'elephant', 'sit', 'chair'])
    expect(matchRequest(heavyReq!, squashSit, direct(squashSit, baseAssets, 'sunny').outcomes)).toBe(true)
    const becauseReq = sillyRuns.runs[9]!.puzzles.find(p => p.puzzle.goal.kind === 'because-mood')?.puzzle as TheatreRequestOut | undefined
    expect(becauseReq).toBeDefined()
    const noFeeling = parseScript(['the', 'bear', 'drop', 'cake', 'because', 'the', 'bear', 'drop', 'balloon'])
    expect(matchRequest(becauseReq!, noFeeling, [])).toBe(false)
    const missingRain = parseScript(['the', 'duck', 'wear', 'umbrella', 'when'])
    expect(matchRequest(byId('weather-check'), missingRain, ['dry'])).toBe(false)

    // Cross-language agreement with `tests/utils/silly_theatre_runs.py`.
    for (const ask of sillyRuns.asks) expect(PROMPT_LINES, ask).toContain(ask)
    for (const row of sillyRuns.answers) {
      const run = sillyRuns.runs.find(r => r.level === row.level)!
      const req = run.puzzles[row.position]!.puzzle as TheatreRequestOut
      expect(PROMPT_LINES, req.ask).toContain(req.ask)
      const script = parseScript(row.tiles)
      const perf = direct(script, baseAssets, req.weather)
      expect(matchRequest(req, script, perf.outcomes), `${req.id} ${row.tiles.join(' ')}`).toBe(row.match)
    }
  })
})
