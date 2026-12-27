import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'
import {
  clearWorldCatalogCache,
  computeBodySpec,
  formatMass,
  formatSize,
  loadWorldCatalog,
  soundActionFor,
  type WorldConcept,
} from '../../src/games/world'
import { TAXONOMY_CONCEPT_FIXTURES } from '../../src/mocks/taxonomyFixtures'

const taxServer = setupServer()

beforeAll(() => taxServer.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  taxServer.resetHandlers()
  clearWorldCatalogCache()
})
afterAll(() => taxServer.close())

describe('world facts client and physics helpers', () => {
  it('loads live Taxonomy concepts directly, caches results, and propagates errors without fallback', async () => {
    const custom: WorldConcept = {
      id: 42,
      name: 'cow',
      heading: 'Cow',
      plural: '',
      kind: 'illustration',
      kind_of: [],
      meaning: '',
      merged: {},
      names: [{ text: 'cow', tags: '', source: 'added' }],
      subject_group: '',
      variants: '',
      world_variants: {},
      category: 'livestock',
      description: 'Live cow',
      pronunciation: '/kaʊ/',
      world: {
        variant: '',
        measure: 'h',
        size_m: 1.55,
        mass_kg: 620,
        shape_hint: 'box',
        restitution: 0.1,
        friction: 0.6,
        typical_materials: ['leather'],
        usual_colours: [],
        affordances: ['living'],
        wear_slot: null,
        actions: [],
        states: [],
        material_family: null,
        density_kg_m3: null,
        sound_actions: { vocal: 'moo-loud' },
        parts: [],
        basis: 'measured',
        source: 'farm',
      },
    }
    const bareNew: WorldConcept = {
      ...custom,
      id: 102,
      name: 'unfacted',
      heading: 'Unfacted',
      world: null,
    }
    const ignored: WorldConcept = {
      ...custom,
      id: 101,
      name: '',
      heading: '',
      world: null,
    }

    let requests = 0
    taxServer.use(
      http.get('http://tax/api/taxonomy/v1/concepts', () => {
        requests += 1
        return HttpResponse.json({ version: 1, concepts: [custom, bareNew, ignored], called: {} })
      }),
    )

    const loaded = await loadWorldCatalog('http://tax/api/taxonomy/')
    const cached = await loadWorldCatalog('http://tax/api/taxonomy')
    expect(cached).toBe(loaded)
    expect(requests).toBe(1)
    expect(loaded.find(c => c.name === 'cow')?.world?.size_m).toBe(1.55)
    expect(loaded.find(c => c.name === 'unfacted')?.world).toBeNull()
    expect(loaded.some(c => c.name === '')).toBe(false)

    // Non-ok response, invalid JSON shape, and network errors propagate and evict cache so retries succeed.
    clearWorldCatalogCache()
    taxServer.use(http.get('http://tax/api/taxonomy/v1/concepts', () => HttpResponse.json({ detail: 'down' }, { status: 503 })))
    await expect(loadWorldCatalog('http://tax/api/taxonomy')).rejects.toThrow()

    taxServer.use(http.get('http://tax/api/taxonomy/v1/concepts', () => HttpResponse.json({})))
    await expect(loadWorldCatalog('http://tax/api/taxonomy')).rejects.toThrow('invalid concept book')

    taxServer.use(http.get('http://tax/api/taxonomy/v1/concepts', () => HttpResponse.error()))
    await expect(loadWorldCatalog('http://tax/api/taxonomy')).rejects.toThrow()

    // Subsequent call after failures retries live fetch without manual cache clearing.
    taxServer.use(http.get('http://tax/api/taxonomy/v1/concepts', () => HttpResponse.json({ version: 2, concepts: [custom], called: {} })))
    const liveFull = await loadWorldCatalog('http://tax/api/taxonomy')
    expect(liveFull.find(c => c.name === 'cow')?.category).toBe('livestock')
  })

  it('derives body specs, sound actions, and formatted sizes/masses', () => {
    const ball = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'ball')!
    const table = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'table')!
    const pencil = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'pencil')!
    const noWorld: WorldConcept = {
      id: 1,
      name: 'mystery',
      heading: 'Mystery',
      plural: '',
      kind: 'illustration',
      kind_of: [],
      meaning: '',
      merged: {},
      names: [{ text: 'mystery', tags: '', source: 'added' }],
      subject_group: '',
      variants: '',
      world_variants: {},
      category: 'other',
      description: '',
      pronunciation: null,
      world: null,
    }

    const ballReal = computeBodySpec(ball, 'real')
    expect(ballReal.shape).toBe('circle')
    expect(ballReal.isStatic).toBe(false)
    expect(ballReal.restitution).toBe(0.82)

    const ballToy = computeBodySpec(ball, 'toybox')
    expect(ballToy.width).toBeGreaterThan(ballReal.width)

    const tableSpec = computeBodySpec(table, 'real')
    expect(tableSpec.isStatic).toBe(true)
    expect(tableSpec.mass).toBe(0)
    expect(tableSpec.width).toBeGreaterThan(tableSpec.height)

    const pencilSpec = computeBodySpec(pencil, 'real')
    expect(pencilSpec.width).toBeGreaterThan(pencilSpec.height)

    const mysterySpec = computeBodySpec(noWorld, 'toybox')
    expect(mysterySpec.shape).toBe('box')
    expect(mysterySpec.mass).toBeGreaterThan(0)
    expect(mysterySpec.restitution).toBe(0.22)
    expect(mysterySpec.friction).toBe(0.58)

    const roundDefault: WorldConcept = {
      ...noWorld,
      world: {
        variant: '',
        measure: 'd',
        size_m: 0.4,
        mass_kg: null,
        shape_hint: null,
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
        basis: 'typical',
        source: '',
      },
    }
    expect(computeBodySpec(roundDefault, 'real').restitution).toBe(0.72)

    const cow = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'cow')!
    expect(soundActionFor(cow, 'vocal')).toEqual({ action: 'moo', fallback: 'chime' })
    expect(soundActionFor(ball, 'impact')).toEqual({ action: 'bounce', fallback: 'bounce' })
    expect(soundActionFor(noWorld, 'use')).toEqual({ action: 'pop', fallback: 'pop' })

    expect(formatMass(null)).toBe('Unknown')
    expect(formatMass(0)).toBe('Fixed (immovable)')
    expect(formatMass(0.18)).toBe('180 g')
    expect(formatMass(25)).toBe('25 kg')

    expect(formatSize(null)).toBe('Unknown')
    expect(formatSize(ball.world)).toBe('22 cm across')
    expect(formatSize(cow.world)).toBe('1.5 m tall')
    expect(formatSize(pencil.world)).toBe('18 cm long')

    const impactOnly: WorldConcept = {
      ...noWorld,
      world: { ...roundDefault.world!, sound_actions: { impact: 'pop' } },
    }
    const useOnly: WorldConcept = {
      ...noWorld,
      world: { ...roundDefault.world!, sound_actions: { use: 'beep' } },
    }
    const moveOnly: WorldConcept = {
      ...noWorld,
      world: { ...roundDefault.world!, sound_actions: { move: 'wiggle' } },
    }
    expect(soundActionFor(impactOnly, 'vocal').action).toBe('pop')
    expect(soundActionFor(useOnly, 'vocal').action).toBe('beep')
    expect(soundActionFor(moveOnly, 'vocal').action).toBe('wiggle')
  })
})
