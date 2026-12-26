import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { resolvePackWithWorld, PACKS } from '../../src/games/boing-box/packs'
import {
  BUILTIN_WORLD_CONCEPTS,
  clearWorldCatalogCache,
  computeBodySpec,
  formatMass,
  formatSize,
  loadWorldCatalog,
  soundActionFor,
  type WorldConcept,
} from '../../src/games/world'

afterEach(() => {
  clearWorldCatalogCache()
  vi.unstubAllGlobals()
})

describe('world facts client and physics helpers', () => {
  it('merges live Taxonomy concepts over built-ins and falls back safely on error', async () => {
    const custom: WorldConcept = {
      id: 42,
      name: 'cow',
      heading: 'Cow',
      category: '',
      description: '',
      pronunciation: null,
      world: {
        variant: '',
        measure: 'h',
        size_m: 1.55,
        mass_kg: 620,
        shape_hint: 'box',
        restitution: 0.1,
        friction: 0.6,
        typical_materials: ['leather'],
        affordances: ['living'],
        sound_actions: { vocal: 'moo-loud' },
        parts: [],
        basis: 'measured',
        source: 'farm',
      },
    }
    const bareExisting: WorldConcept = {
      id: 99,
      name: 'apple',
      heading: 'Apple',
      category: '',
      description: '',
      pronunciation: null,
      world: null,
    }
    const brandNew: WorldConcept = {
      id: 100,
      name: 'robot',
      heading: 'Robot',
      category: '',
      description: '',
      pronunciation: null,
      world: { ...custom.world!, sound_actions: { use: 'beep' } },
    }
    const ignored: WorldConcept = {
      id: 101,
      name: '',
      heading: '',
      category: '',
      description: '',
      pronunciation: null,
      world: null,
    }
    const bareNew: WorldConcept = {
      id: 102,
      name: 'unfacted',
      heading: 'Unfacted',
      category: '',
      description: '',
      pronunciation: null,
      world: null,
    }

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ concepts: [custom, bareExisting, brandNew, ignored, bareNew] }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const loaded = await loadWorldCatalog('/api/taxonomy/')
    const cached = await loadWorldCatalog('/api/taxonomy')
    expect(cached).toBe(loaded)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(loaded.find(c => c.name === 'cow')?.world?.size_m).toBe(1.55)
    expect(loaded.find(c => c.name === 'cow')?.category).toBe('animals')
    expect(loaded.find(c => c.name === 'apple')?.world?.size_m).toBe(0.08)
    expect(loaded.find(c => c.name === 'robot')?.category).toBe('other')
    expect(loaded.some(c => c.name === 'unfacted')).toBe(false)

    // Overlay Taxonomy sound actions onto BoingBox pack.
    const overlaid = resolvePackWithWorld(PACKS.animals, loaded)
    expect(overlaid.tiers.find(t => t.id === 'cow')?.action).toBe('moo-loud')
    expect(overlaid.tiers.find(t => t.id === 'mouse')?.action).toBe('squeak')
    expect(resolvePackWithWorld(PACKS.animals, [])).toBe(PACKS.animals)

    // Non-ok response, invalid JSON shape, and network errors return built-ins.
    clearWorldCatalogCache()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
    expect(await loadWorldCatalog('/api/taxonomy')).toBe(BUILTIN_WORLD_CONCEPTS)

    clearWorldCatalogCache()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({}) }))
    expect(await loadWorldCatalog('/api/taxonomy')).toBe(BUILTIN_WORLD_CONCEPTS)

    clearWorldCatalogCache()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    expect(await loadWorldCatalog('/api/taxonomy')).toBe(BUILTIN_WORLD_CONCEPTS)

    // Existing concept with live world facts that already carries description/category/pronunciation keeps them.
    clearWorldCatalogCache()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            concepts: [
              {
                ...custom,
                category: 'livestock',
                description: 'Live description',
                pronunciation: '/kaʊ/',
              },
              {
                ...bareExisting,
                category: 'fruit',
                description: 'Live apple',
                pronunciation: '/ˈæpəl/',
              },
            ],
          }),
      }),
    )
    const liveFull = await loadWorldCatalog('/api/taxonomy')
    expect(liveFull.find(c => c.name === 'cow')?.category).toBe('livestock')
    expect(liveFull.find(c => c.name === 'apple')?.description).toBe('Live apple')
  })

  it('derives body specs, sound actions, and formatted sizes/masses', () => {
    const ball = BUILTIN_WORLD_CONCEPTS.find(c => c.name === 'ball')!
    const table = BUILTIN_WORLD_CONCEPTS.find(c => c.name === 'table')!
    const pencil = BUILTIN_WORLD_CONCEPTS.find(c => c.name === 'pencil')!
    const noWorld: WorldConcept = {
      id: 1,
      name: 'mystery',
      heading: 'Mystery',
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
        affordances: [],
        sound_actions: {},
        parts: [],
        basis: 'typical',
        source: '',
      },
    }
    expect(computeBodySpec(roundDefault, 'real').restitution).toBe(0.72)

    const cow = BUILTIN_WORLD_CONCEPTS.find(c => c.name === 'cow')!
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
    expect(
      resolvePackWithWorld(PACKS.fruit, [
        {
          ...noWorld,
          name: 'apple',
          world: { ...roundDefault.world!, sound_actions: { impact: 'crunch' } },
        },
        {
          ...noWorld,
          name: 'cherry',
          world: { ...roundDefault.world!, sound_actions: {} },
        },
      ]).tiers.find(t => t.id === 'apple')?.action,
    ).toBe('crunch')
  })
})
