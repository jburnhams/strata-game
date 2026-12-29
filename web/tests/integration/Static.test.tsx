// The static edition (`src/publish.ts`): it plays from its own files and asks no server anything.
import { fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { installFakeSpeech, renderRoutes } from 'strata-react/testing'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { TAXONOMY_CONCEPT_FIXTURES } from '../../src/mocks/taxonomyFixtures'
import { server } from '../utils/server'
import { screen, waitFor } from '../utils/render'

let edition: typeof import('../../src/static/routes')
let api: typeof import('../../src/api')

beforeAll(async () => {
  vi.stubEnv('MODE', 'pages')
  vi.resetModules()
  edition = await import('../../src/static/routes')
  api = await import('../../src/api')
})
afterAll(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

// A game's code is loaded on the first visit, which on a CI machine can take longer than the default five seconds.
vi.setConfig({ testTimeout: 60_000 })

describe('the static edition', () => {
  beforeEach(() => server.use(http.get('*/etch/*', () => new HttpResponse(new ArrayBuffer(0)))))

  it('has its own picture settings, reached from the shelf', async () => {
    const user = userEvent.setup()
    renderRoutes(edition.routes, { route: '/' })
    await user.click(screen.getByRole('link', { name: 'Picture settings' }))
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Most detail' }), '720')
    expect(JSON.parse(localStorage.getItem('strata-game.picture')!)).toEqual({ height: 720, fps: 0 })
    localStorage.clear()
    await user.click(screen.getByRole('link', { name: 'Back to the games' }))
    expect(await screen.findByRole('heading', { name: 'Which game shall we play?' })).toBeInTheDocument()
  })

  it('takes models and sounds from beside the page', () => {
    expect(api.etchInstanceUrl(5)).toMatch(/etch\/models\/5\.glb$/)
    expect(api.etchInstanceUrl(5, undefined, 'low')).toBe(api.etchInstanceUrl(5))
    expect(api.etchSoundUrl(6)).toMatch(/etch\/sounds\/6\.mp3$/)
  })

  it('shows the picture and how far it has got while the files come', async () => {
    let release!: () => void
    const held = new Promise<void>(resolve => (release = resolve))
    server.use(
      http.get('*/speech.json', () => HttpResponse.json({})),
      http.get('*/etch/*', async () => {
        await held
        return new HttpResponse(null, { status: 404 })
      }),
    )
    renderRoutes(edition.routes, { route: '/post-island' })
    const bar = screen.getByRole('meter', { name: 'Loading' })
    const start = Number(bar.getAttribute('aria-valuenow'))
    // The code arrives while the models are held, and the bar moves on for it.
    await waitFor(() => expect(Number(bar.getAttribute('aria-valuenow'))).toBeGreaterThan(start), { timeout: 20_000 })
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeLessThan(Number(bar.getAttribute('aria-valuemax')))
    release()
    expect(await screen.findByRole('heading', { name: 'First deliveries' }, { timeout: 20_000 })).toBeInTheDocument()
  })

  it('goes from the shelf to the hand-made levels, with no surprises', async () => {
    const asked: string[] = []
    server.use(
      http.get('*/speech.json', ({ request }) => {
        asked.push(request.url)
        return HttpResponse.json({ Delivered: 'speech/a.mp3' })
      }),
    )
    const user = userEvent.setup()
    renderRoutes(edition.routes, { route: '/' })
    await user.click(screen.getByRole('link', { name: 'Play Post Island' }))
    expect(await screen.findByRole('heading', { name: 'First deliveries' }, { timeout: 20_000 })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    expect(screen.queryByRole('button', { name: /^Surprise/ })).not.toBeInTheDocument()
    await waitFor(() => expect(asked).toHaveLength(1))
    await user.click(screen.getByRole('button', { name: 'Games' })) // one tap, with no hold
    expect(await screen.findByRole('link', { name: 'Play Post Island' })).toBeInTheDocument()
  })

  it('has its way home as a small button full screen', async () => {
    server.use(http.get('*/speech.json', () => HttpResponse.json({})))
    localStorage.setItem('strata-game.fullscreen', 'on')
    const user = userEvent.setup()
    renderRoutes(edition.routes, { route: '/post-island' })
    await screen.findByRole('button', { name: 'Let’s go!' }, { timeout: 20_000 })
    await user.click(screen.getByRole('button', { name: 'Games' }))
    expect(await screen.findByRole('link', { name: 'Play Post Island' })).toBeInTheDocument()
    localStorage.clear()
  })

  it('ignores a run in the address, which only a server could answer', async () => {
    server.use(http.get('*/speech.json', () => HttpResponse.json({})))
    renderRoutes(edition.routes, { route: '/post-island?run=1' })
    expect(await screen.findByRole('heading', { name: 'First deliveries' }, { timeout: 20_000 })).toBeInTheDocument()
  })

  it('still plays when the clips are missing, in the browser’s own voice', async () => {
    const speech = installFakeSpeech()
    try {
      server.use(http.get('*/speech.json', () => new HttpResponse(null, { status: 404 })))
      renderRoutes(edition.routes, { route: '/post-island' })
      expect(await screen.findByRole('heading', { name: 'First deliveries' }, { timeout: 20_000 })).toBeInTheDocument()
      await waitFor(() => expect(speech.said.map(({ text }) => text).join(' ')).toContain('First deliveries'))
    } finally {
      speech.uninstall()
    }
  })

  it('plays a game’s moving picture while the mouse is on its card, unless less motion is asked for', () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('This browser will not.'))
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
    renderRoutes(edition.routes, { route: '/' })
    const card = screen.getByRole('link', { name: 'Play The Treasure Maze' }).closest('li')!
    const video = card.querySelector('video')!
    expect(video.getAttribute('preload')).toBe('none')
    fireEvent.mouseEnter(card)
    expect(play).toHaveBeenCalledTimes(1)
    expect(video.className).toContain('invisible')
    fireEvent.playing(video)
    expect(video.className).not.toContain('invisible')
    fireEvent.mouseLeave(card)
    expect(pause).toHaveBeenCalled()
    expect(video.className).toContain('invisible')
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    fireEvent.focus(card)
    expect(play).toHaveBeenCalledTimes(1)
    fireEvent.blur(card)
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('has the maze too, from its own files', async () => {
    server.use(
      http.get('*/speech.json', () => HttpResponse.json({})),
      http.get('*/api/etch_*', () => new HttpResponse(null, { status: 404 })),
    )
    const user = userEvent.setup()
    renderRoutes(edition.routes, { route: '/' })
    // The finished game is above the drafts' heading, the maze below it.
    const heading = screen.getByRole('heading', { name: 'Draft games' })
    expect(heading.compareDocumentPosition(screen.getByRole('link', { name: 'Play Post Island' }))).toBe(Node.DOCUMENT_POSITION_PRECEDING)
    const maze = screen.getByRole('link', { name: 'Play The Treasure Maze' })
    expect(heading.compareDocumentPosition(maze)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    await user.click(screen.getByRole('link', { name: 'Play The Treasure Maze' }))
    expect(await screen.findByRole('button', { name: 'Chapters' }, { timeout: 20_000 })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Surprise/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Games' })) // one tap, with no hold
    expect(await screen.findByRole('link', { name: 'Play The Treasure Maze' })).toBeInTheDocument()
  })

  it('ignores a run in the address in every game', async () => {
    server.use(
      http.get('*/speech.json', () => HttpResponse.json({})),
      http.get('*/api/theatre-world.json', () => HttpResponse.json({ concepts: TAXONOMY_CONCEPT_FIXTURES, colouring: [] })),
      http.get('*/api/etch_*', () => new HttpResponse(null, { status: 404 })),
    )
    renderRoutes(edition.routes, { route: '/silly-theatre?run=12&from=flashtap' })
    expect(await screen.findByRole('group', { name: 'Add a word' }, { timeout: 20_000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Games' })).toBeInTheDocument()
  })

  it('has the potion shop too, asking for the published answers by name', async () => {
    expect(api.served('/api/etch/v1/models/potion%20shop/model.glb?variant=jar')).toContain(
      'api/etch_v1_models_potion_20shop_model_glb_variant_jar_1c41ca90.glb',
    )
    expect(api.etchBestSoundUrl('potion shop', 'tap')).toContain('api/etch_v1_sounds_best_wav_name_potion_shop_action_tap_b6bc2cd6.mp3')
    expect(api.filed('/api/etch/v1/pictures/bear?format=svg')).toMatch(/\.svg$/)
    expect(api.filed('/api/etch/v1/canopy.png?leaf=ivy')).toMatch(/\.png$/)
    expect(api.filed('/api/etch/v1/models/bear/meta')).toBe('api/etch_v1_models_bear_meta_cc5adadf.json')
    server.use(
      http.get('*/speech.json', () => HttpResponse.json({})),
      http.get('*/api/etch_*', () => new HttpResponse(new ArrayBuffer(0))),
    )
    const user = userEvent.setup()
    renderRoutes(edition.routes, { route: '/' })
    await user.click(screen.getByRole('link', { name: 'Play The Potion Shop' }))
    await user.click(await screen.findByRole('button', { name: 'Chapters' }, { timeout: 20_000 }))
    expect(screen.queryByRole('button', { name: /^Surprise/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Games' })) // one tap, with no hold
    expect(await screen.findByRole('link', { name: 'Play The Potion Shop' })).toBeInTheDocument()
  })

  it('has the theatre too, with its cast’s words from beside the page', async () => {
    const { fetchVariedSoundUrls } = await import('../../src/games/silly-theatre/assets')
    // One take of each sound is published, so there is no list to ask for.
    expect(await fetchVariedSoundUrls('stage', 'applause')).toEqual([api.etchBestSoundUrl('stage', 'applause')])
    const asked: string[] = []
    server.use(
      http.get('*/speech.json', () => HttpResponse.json({})),
      http.get('*/api/theatre-world.json', ({ request }) => {
        asked.push(request.url)
        const colouring = [{ concept_id: TAXONOMY_CONCEPT_FIXTURES[0]!.id, colours: ['brown'] }]
        return HttpResponse.json({ concepts: TAXONOMY_CONCEPT_FIXTURES, colouring })
      }),
      http.get('*/api/etch_*', () => new HttpResponse(null, { status: 404 })),
    )
    const user = userEvent.setup()
    renderRoutes(edition.routes, { route: '/' })
    await user.click(screen.getByRole('link', { name: 'Play The Silly Theatre' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, { timeout: 20_000 })).toBeInTheDocument()
    await waitFor(() => expect(asked).not.toHaveLength(0), { timeout: 20_000 })
    // The word tiles ask for the one look that was published, whatever this device last chose.
    const tiles = await screen.findByRole('group', { name: 'Add a word' }, { timeout: 20_000 })
    const shown = [...tiles.querySelectorAll('img')].map(picture => picture.getAttribute('src'))
    const published = ['bear', 'frog', 'duck', 'cat'].map(name => api.etchPictureUrl(name, 64, 'child-vivid'))
    expect(shown).toEqual(published)
    await user.click(screen.getByRole('button', { name: 'Games' })) // one tap, with no hold
    expect(await screen.findByRole('link', { name: 'Play The Silly Theatre' })).toBeInTheDocument()
  })

  it('reads how heavy the cargo is from what was published', async () => {
    const { loadWorldCatalog } = await import('../../src/games/world')
    server.use(http.get('*/api/theatre-world.json', () => HttpResponse.json({ concepts: TAXONOMY_CONCEPT_FIXTURES, colouring: [] })))
    expect(await loadWorldCatalog()).toEqual(TAXONOMY_CONCEPT_FIXTURES)
  })

  it('breaks the lighter cargo by the weights that were published', async () => {
    const { loadWorldCatalog } = await import('../../src/games/world')
    const { harmOf } = await import('../../src/games/freight-shift/weights')
    const concepts = [
      { ...TAXONOMY_CONCEPT_FIXTURES[0]!, name: 'grand piano', world: { mass_kg: 300 } },
      { ...TAXONOMY_CONCEPT_FIXTURES[1]!, name: 'piano bench', world: { mass_kg: 10 } },
    ]
    server.use(http.get('*/api/theatre-world.json', () => HttpResponse.json({ concepts, colouring: [] })))
    const known = await loadWorldCatalog()
    expect(harmOf(known, 'piano', 'bench')).toBe('broken')
    expect(harmOf(known, 'bench', 'piano')).toBe('bumped')
  })

  it('fetches ahead only the wanted models that were published', async () => {
    const manifest = (await import('../../publish.json')).default
    const [there, gone] = manifest.games.find(game => game.slug === 'freight-shift')!.wants
    const asked: string[] = []
    server.use(
      http.get('*/speech.json', () => HttpResponse.json({})),
      http.get('*/asked.json', () => HttpResponse.json({ [there!]: api.filed(there!) })),
      http.get('*/api/theatre-world.json', () => HttpResponse.json({ concepts: [], colouring: [] })),
      http.get('*/api/etch_*', ({ request }) => {
        asked.push(request.url)
        return new HttpResponse(null, { status: 404 })
      }),
    )
    renderRoutes(edition.routes, { route: '/freight-shift' })
    await waitFor(() => expect(screen.queryByRole('meter', { name: 'Loading' })).not.toBeInTheDocument(), { timeout: 30_000 })
    expect(asked.some(url => url.endsWith(api.filed(there!)))).toBe(true)
    expect(asked.some(url => url.endsWith(api.filed(gone!)))).toBe(false)
  })

  it('uses the bundled Turn the Day slice snapshot without calling the server', async () => {
    let called = false
    server.use(
      http.get('*/api/world/slices/turn-the-day', () => {
        called = true
        return new HttpResponse(null, { status: 500 })
      }),
    )
    const { loadTurnTheDayTown, TURN_THE_DAY_TOWN } = await import('../../src/town')
    expect(await loadTurnTheDayTown()).toBe(TURN_THE_DAY_TOWN)
    expect(called).toBe(false)
  })
})
