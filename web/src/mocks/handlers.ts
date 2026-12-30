import { delay, HttpResponse, http, type PathParams } from 'msw'
import type { BundleEntry } from 'strata-react/game'
import cubeCakes from './cube-cakes-runs.json'
import freightShift from './freight-shift-runs.json'
import mazeLevels from '../games/treasure-maze/levels.json'
import type { ProfileOut, ProgressOut, RunOut, ScoreOut, Settings } from '../api'
import { defaultSettings, initialProfiles, initialScores, makeSilentWav, PIXEL_PNG, systemNearlyFull, systemStatus } from './fixtures'
import postIsland from './post-island-runs.json'
import potionShop from './potion-shop-runs.json'
import sillyTheatre from './silly-theatre-runs.json'
import turnTheDay from './turn-the-day-runs.json'
import {
  TAXONOMY_COLOUR_FIXTURES,
  TAXONOMY_COLOURING_FIXTURES,
  TAXONOMY_CONCEPT_FIXTURES,
  TAXONOMY_MATERIAL_FIXTURES,
  TAXONOMY_WORLD_GAPS_FIXTURE,
  THEATRE_MODEL_META_FIXTURES,
} from './taxonomyFixtures'
import worldFixtures from './worldFixtures.json'
import turnTheDaySlice from '../town/turn-the-day-slice.json'

type StoredRecord = { kind: 'json'; json: string; bytes_base64: null } | { kind: 'bytes'; json: null; bytes_base64: string }

export const mock = {
  settings: { ...defaultSettings } as Settings,
  profiles: initialProfiles.map(p => ({ ...p })) as ProfileOut[],
  scores: initialScores.map(s => ({ ...s })) as ScoreOut[],
  storage: new Map<string, StoredRecord>(),
  runs: new Map<number, RunOut>(),
  progress: [] as ProgressOut[],
}

export function resetMock() {
  mock.settings = { ...defaultSettings }
  mock.profiles = initialProfiles.map(p => ({ ...p }))
  mock.scores = initialScores.map(s => ({ ...s }))
  mock.storage.clear()
  mock.runs.clear()
  mock.progress = []
}

const at = (path: string) => `*${path}`
const refused = (detail: string, status = 400) => HttpResponse.json({ detail }, { status })
const down = () => new HttpResponse(null, { status: 503, statusText: 'Service Unavailable' })
const decodeSegment = (value: string) => (value === '~.' || value === '~..' || value.startsWith('~~') ? value.slice(1) : value)
const storageKey = (profileId: string, slug: string, ns: string, key = '') =>
  `${profileId}\0${slug}\0${decodeSegment(ns)}\0${decodeSegment(key)}`

export const paths = {
  health: '/api/health',
  system: '/api/system',
  settings: '/api/settings',
  profiles: '/api/profiles',
  profile: '/api/profiles/:id',
  scores: '/api/scores',
  gameScores: '/api/games/:slug/scores',
  storageNs: '/api/profiles/:id/games/:slug/storage/:ns',
  storageKey: '/api/profiles/:id/games/:slug/storage/:ns/:key',
  gameRuns: '/api/games/:slug/runs',
  run: '/api/runs/:id',
  runPuzzle: '/api/runs/:id/puzzles/:position',
  progress: '/api/profiles/:id/progress',
  speech: '/api/speech',
  speechClip: '/api/speech/:clip.wav',
  card: '/api/cards/:slug.jpg',
  cardVideo: '/api/cards/:slug.mp4',
  etchPictureMeta: '/api/etch/v1/pictures/:name/meta',
  etchPicture: '/api/etch/v1/pictures/:name',
  etchPictures: '/api/etch/v1/pictures',
  etchModels: '/api/etch/v1/models',
  etchModelMeta: '/api/etch/v1/models/:name/meta',
  etchModelGlb: '/api/etch/v1/models/:name/model.glb',
  etchModelStill: '/api/etch/v1/models/:name/still.png',
  etchBestSound: '/api/etch/v1/sounds/best.wav',
  etchSounds: '/api/etch/v1/sounds',
  etchSound: '/api/etch/v1/sounds/:id',
  etchInstanceGlb: '/api/etch/v1/instances/:id/model.glb',
  etchBundle: '/api/etch/v1/bundle',
  taxonomyConcepts: '/api/taxonomy/v1/concepts',
  taxonomyConceptsVersion: '/api/taxonomy/v1/concepts/version',
  taxonomyColouring: '/api/taxonomy/v1/colouring',
  taxonomyColours: '/api/taxonomy/v1/colours',
  taxonomyMaterials: '/api/taxonomy/v1/materials',
  taxonomyConceptMaterials: '/api/taxonomy/v1/concepts/:id/materials',
  taxonomyWorldGaps: '/api/taxonomy/v1/world/gaps',
  taxonomyFind: '/api/taxonomy/v1/find',
  worldTown: '/api/world/town',
  worldChunk: '/api/world/chunks/:cx/:cz',
  worldInterior: '/api/world/buildings/:buildingId/interior',
  worldTurnTheDaySlice: '/api/world/slices/turn-the-day',
} as const

/** A surprise run for each chapter, so that the one asked for is the one that comes. */
const mazeChapters = [...new Set(mazeLevels.map(level => level.chapter))].map((id, at) => ({ id, first: at * 3 + 1 }))
const mazeRuns = mazeChapters.map(
  ({ id, first }, chapter) =>
    ({
      id: 0,
      game_slug: 'treasure-maze',
      profile_id: null,
      ladder_version: 1,
      level: first,
      levels: 18,
      chapter,
      chapters: mazeChapters,
      name: mazeLevels.find(level => level.chapter === id)!.name,
      next_level: first + 1,
      score: null,
      puzzles: [{ puzzle: mazeLevels.find(level => level.chapter === id), tries: 0, done: false, helped: false, score: 0 }],
    }) as unknown as RunOut,
)

const RUN_POOLS: Readonly<Record<string, RunOut[]>> = {
  'treasure-maze': mazeRuns,
  'post-island': postIsland.runs as RunOut[],
  'potion-shop': potionShop.runs as RunOut[],
  'cube-cakes': cubeCakes.runs as RunOut[],
  'freight-shift': freightShift.runs as RunOut[],
  'silly-theatre': sillyTheatre.runs as RunOut[],
  'turn-the-day': turnTheDay.runs as RunOut[],
}

async function startRun(slug: string, request: Request) {
  const pool = RUN_POOLS[slug]
  if (!pool) return refused(`There is no game called ${slug} with levels.`, 404)
  const { profile_id: player, level, chapter } = (await request.json()) as { profile_id?: number; level?: number; chapter?: string }
  const made = pool.find(run => run.level === (level ?? run.chapters.find(({ id }) => id === chapter)?.first ?? 1))
  if (!made) return refused(`This game has levels 1 to ${pool.length}, not ${level}.`)
  const run = { ...made, id: mock.runs.size + 1, profile_id: player ?? null }
  mock.runs.set(run.id, run)
  return HttpResponse.json(run)
}

async function reportGo(params: PathParams, request: Request) {
  const go = (await request.json()) as { tries: number; helped: boolean; done: boolean }
  // A go sent as its test ended can arrive after the runs are gone: the answer is the server's for a run it has not got.
  const run = mock.runs.get(Number(params.id))
  if (!run) return refused(`There is no run ${String(params.id)}.`, 404)
  const position = Number(params.position)
  if (run.puzzles[position]!.done) return HttpResponse.json(run)
  const puzzles = run.puzzles.with(position, { ...run.puzzles[position]!, ...go, score: Number(go.done) })
  const done = puzzles.filter(puzzle => puzzle.done).length
  const after = { ...run, puzzles, score: done / puzzles.length, next_level: Math.min(run.levels, run.level + Number(done >= 3)) }
  mock.runs.set(run.id, after)
  return HttpResponse.json(after)
}

export const handlers = [
  http.get(at(paths.health), () => HttpResponse.json({ ok: true, version: systemStatus.version, commit: systemStatus.commit })),
  http.get(at(paths.system), () =>
    HttpResponse.json({
      ...systemStatus,
      profiles: mock.profiles.length,
      scores: mock.scores.length,
      runs: mock.runs.size,
      storage_entries: mock.storage.size,
    }),
  ),
  http.get(at(paths.settings), () => HttpResponse.json(mock.settings)),
  http.put(at(paths.settings), async ({ request }) => {
    const body = (await request.json()) as Partial<Settings>
    if (!(body.default_look ?? mock.settings.default_look).trim()) return refused('default_look: must not be empty')
    mock.settings = { ...mock.settings, ...body }
    return HttpResponse.json(mock.settings)
  }),
  http.get(at(paths.profiles), () => HttpResponse.json(mock.profiles)),
  http.post(at(paths.profiles), async ({ request }) => {
    const body = (await request.json()) as { name?: string; avatar?: string }
    const name = (body.name ?? '').trim()
    if (!name) return refused('Enter a nickname for this player.')
    if (name.length > 40) return refused(`Use at most 40 characters for the nickname; this is ${name.length}.`)
    const entry: ProfileOut = {
      id: Math.max(0, ...mock.profiles.map(p => p.id)) + 1,
      name,
      avatar: body.avatar ?? 'fox',
      created: '2026-12-20T12:00:00Z',
    }
    mock.profiles = [...mock.profiles, entry]
    return HttpResponse.json(entry)
  }),
  http.delete(at(paths.profile), ({ params }) => {
    const found = mock.profiles.find(p => p.id === Number(params.id))
    if (!found) return refused(`There is no profile ${String(params.id)}.`, 404)
    mock.profiles = mock.profiles.filter(p => p !== found)
    mock.scores = mock.scores.filter(s => s.profile_id !== found.id)
    const prefix = `${found.id}\0`
    for (const k of mock.storage.keys()) if (k.startsWith(prefix)) mock.storage.delete(k)
    return HttpResponse.json(found)
  }),
  http.get(at(paths.gameScores), ({ params, request }) => {
    const url = new URL(request.url)
    const mode = url.searchParams.get('mode') ?? ''
    const pack = url.searchParams.get('pack') ?? ''
    const items = mock.scores
      .filter(s => s.game_slug === String(params.slug) && (!mode || s.mode === mode) && (!pack || s.pack === pack))
      .sort((a, b) => b.score - a.score || a.created.localeCompare(b.created))
    return HttpResponse.json(items)
  }),
  http.post(at(paths.scores), async ({ request }) => {
    const b = (await request.json()) as {
      profile_id: number
      game_slug: string
      mode: string
      pack: string
      score: number
      highest_tier?: number
      duration_s?: number
    }
    const profile = mock.profiles.find(p => p.id === b.profile_id)
    if (!profile) return refused(`There is no profile ${b.profile_id}.`, 404)
    const entry: ScoreOut = {
      id: Math.max(0, ...mock.scores.map(s => s.id)) + 1,
      profile_id: profile.id,
      profile_name: profile.name,
      profile_avatar: profile.avatar,
      game_slug: b.game_slug,
      mode: b.mode,
      pack: b.pack,
      score: b.score,
      highest_tier: b.highest_tier ?? 0,
      duration_s: b.duration_s ?? 0,
      created: '2026-12-20T12:00:00Z',
    }
    mock.scores = [entry, ...mock.scores]
    return HttpResponse.json(entry)
  }),
  http.get(at(paths.storageKey), ({ params }) => {
    const item = mock.storage.get(storageKey(String(params.id), String(params.slug), String(params.ns), String(params.key)))
    return item ? HttpResponse.json(item) : new HttpResponse(null, { status: 404 })
  }),
  http.put(at(paths.storageKey), async ({ params, request }) => {
    const body = (await request.json()) as { kind: 'json'; json: string } | { kind: 'bytes'; bytes_base64: string }
    const value: StoredRecord =
      body.kind === 'json'
        ? { kind: 'json', json: body.json, bytes_base64: null }
        : { kind: 'bytes', json: null, bytes_base64: body.bytes_base64 }
    mock.storage.set(storageKey(String(params.id), String(params.slug), String(params.ns), String(params.key)), value)
    return new HttpResponse(null, { status: 204 })
  }),
  http.delete(at(paths.storageKey), ({ params }) => {
    mock.storage.delete(storageKey(String(params.id), String(params.slug), String(params.ns), String(params.key)))
    return new HttpResponse(null, { status: 204 })
  }),
  http.get(at(paths.storageNs), ({ params, request }) => {
    const scope = storageKey(String(params.id), String(params.slug), String(params.ns))
    const prefix = new URL(request.url).searchParams.get('prefix') ?? ''
    const keys = [...mock.storage.keys()]
      .filter(k => k.startsWith(scope))
      .map(k => k.slice(scope.length))
      .filter(k => k.startsWith(prefix))
      .sort()
    return HttpResponse.json({ keys })
  }),
  http.delete(at(paths.storageNs), ({ params }) => {
    const scope = storageKey(String(params.id), String(params.slug), String(params.ns))
    for (const k of mock.storage.keys()) if (k.startsWith(scope)) mock.storage.delete(k)
    return new HttpResponse(null, { status: 204 })
  }),
  // The server's own maps. Choosing the level and scoring are the server's work and tested there (`test_runs.py`): here a run
  // starts at the level asked for or the first, scores the share done, and three done offer the next level.
  http.post(at(paths.gameRuns), ({ params, request }) => startRun(String(params.slug), request)),
  http.get(at(paths.run), ({ params }) => {
    const run = mock.runs.get(Number(params.id))
    return run ? HttpResponse.json(run) : refused(`There is no run ${String(params.id)}.`, 404)
  }),
  http.put(at(paths.runPuzzle), ({ params, request }) => reportGo(params, request)),
  http.get(at(paths.progress), () => HttpResponse.json(mock.progress)),
  http.post(at(paths.speech), async ({ request }) => {
    const { lines = [], parts = [] } = (await request.json()) as { lines?: string[]; parts?: string[] }
    const all = [...new Set([...lines, ...parts])]
    return HttpResponse.json({ clips: Object.fromEntries(all.map((line, i) => [line, `/api/speech/${i}.wav`])), making: 0 })
  }),
  http.get(at(paths.speechClip), () => new HttpResponse(makeSilentWav(), { headers: { 'Content-Type': 'audio/wav' } })),
  // The client log's collector, which is the site's and not this app's.
  http.post('*/_events', () => new HttpResponse(null, { status: 204 })),
  http.get(at(paths.cardVideo), () => new HttpResponse(null, { headers: { 'Content-Type': 'video/mp4' } })),
  http.get(at(paths.card), () => new HttpResponse(PIXEL_PNG, { headers: { 'Content-Type': 'image/png' } })),
  http.get(at(paths.etchPictureMeta), ({ params }) =>
    HttpResponse.json({
      name: decodeURIComponent(String(params.name)),
      concept_id: 91,
      regions: null,
      parts: [],
    }),
  ),
  http.get(at(paths.etchPicture), ({ request }) => {
    const format = new URL(request.url).searchParams.get('format')
    if (format === 'svg') {
      return new HttpResponse(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#e58c5a"/></svg>',
        { headers: { 'Content-Type': 'image/svg+xml' } },
      )
    }
    return new HttpResponse(PIXEL_PNG, { headers: { 'Content-Type': 'image/png' } })
  }),
  http.get(at(paths.etchPictures), () => HttpResponse.json({ items: [], next: null })),
  http.get(at(paths.etchModels), () => HttpResponse.json({ items: [], next: null })),
  http.get(at(paths.etchModelMeta), ({ params }) => {
    const name = decodeURIComponent(String(params.name))
    const meta = THEATRE_MODEL_META_FIXTURES[name]
    if (!meta) return HttpResponse.json({ name })
    return HttpResponse.json({
      name: meta.name,
      concept_id: meta.conceptId,
      parts: meta.hasParts ? [{ id: 'body' }] : [],
      width: meta.width,
      height: meta.height,
      depth: meta.depth,
    })
  }),
  http.get(
    at(paths.etchModelGlb),
    () => new HttpResponse(new Uint8Array([0x67, 0x6c, 0x54, 0x46]), { headers: { 'Content-Type': 'model/gltf-binary' } }),
  ),
  http.get(at(paths.etchModelStill), () => new HttpResponse(PIXEL_PNG, { headers: { 'Content-Type': 'image/png' } })),
  http.get(at(paths.etchBestSound), () => new HttpResponse(makeSilentWav(), { headers: { 'Content-Type': 'audio/wav' } })),
  http.get(at(paths.etchSounds), () =>
    HttpResponse.json([
      { id: 201, url: '/api/v1/sounds/201.wav' },
      { id: 202, url: '/api/v1/sounds/202.wav' },
    ]),
  ),
  http.get(at(paths.etchSound), () => new HttpResponse(makeSilentWav(), { headers: { 'Content-Type': 'audio/wav' } })),
  // No models here, so stories and tests show the stand-in shapes and never depend on another service's files.
  http.get(at(paths.etchInstanceGlb), () => HttpResponse.json({ detail: 'No model has this number.' }, { status: 404 })),
  http.post(at(paths.etchBundle), async ({ request }) => {
    const { paths: requested = [] } = (await request.json()) as { paths?: string[] }
    const entries = requested.map(mockBundleEntry)
    const { BUNDLE_MEDIA_TYPE, packBundle } = await import('strata-react/game')
    return new HttpResponse(packBundle(entries), { headers: { 'Content-Type': BUNDLE_MEDIA_TYPE } })
  }),
  http.get(at(paths.taxonomyConceptsVersion), () => HttpResponse.json({ version: 1 })),
  http.get(at(paths.taxonomyConcepts), () => HttpResponse.json({ version: 1, concepts: TAXONOMY_CONCEPT_FIXTURES, called: {} })),
  http.get(at(paths.taxonomyColouring), ({ request }) => {
    const ids = new URL(request.url).searchParams.getAll('concept').map(Number)
    return HttpResponse.json(
      ids.map(id => TAXONOMY_COLOURING_FIXTURES.find(c => c.concept_id === id) ?? { concept_id: id, any_colour: id === 633, usual: [] }),
    )
  }),
  http.get(at(paths.taxonomyColours), () => HttpResponse.json(TAXONOMY_COLOUR_FIXTURES)),
  http.get(at(paths.taxonomyMaterials), ({ request }) => {
    const family = (new URL(request.url).searchParams.get('family') ?? '').trim().toLowerCase()
    return HttpResponse.json(family ? TAXONOMY_MATERIAL_FIXTURES.filter(m => m.family === family) : TAXONOMY_MATERIAL_FIXTURES)
  }),
  http.get(at(paths.taxonomyConceptMaterials), () => HttpResponse.json({ main: TAXONOMY_MATERIAL_FIXTURES, parts: {} })),
  http.get(at(paths.taxonomyWorldGaps), () => HttpResponse.json(TAXONOMY_WORLD_GAPS_FIXTURE)),
  http.get(at(paths.taxonomyFind), ({ request }) => {
    const name = (new URL(request.url).searchParams.get('name') ?? '').trim().toLowerCase()
    const match = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name.toLowerCase() === name || c.heading.toLowerCase() === name)
    if (!match) return refused(`No concept named '${name}'.`, 404)
    return HttpResponse.json(match)
  }),
  http.get(at(paths.worldTown), ({ request }) => {
    const asked = new URL(request.url).searchParams
    const raw = (asked.get('complexity') ?? '3').trim().toLowerCase()
    const key = COMPLEXITY_BY_NAME[raw] ?? raw
    const towns = worldFixtures.towns as Record<string, Record<string, unknown> & { town: Record<string, unknown> }>
    if (!(key in towns)) return refused(`Unknown complexity '${raw}'; expected 1..5 or simple..showcase.`, 400)
    const town = towns[key]!
    const chunksRaw = asked.get('chunks')
    if (chunksRaw !== null) {
      const parsed = parseMockChunks(chunksRaw)
      if (!parsed) return refused(`Invalid chunks '${chunksRaw}'; expected 'cx,cz' pairs separated by ';'.`, 400)
      return HttpResponse.json(sliceMockTown(town, parsed))
    }
    return HttpResponse.json(town)
  }),
  http.get(at(paths.worldChunk), ({ params, request }) => {
    const cx = Number(params.cx)
    const cz = Number(params.cz)
    if (!Number.isInteger(cx) || !Number.isInteger(cz)) return refused('Chunk coordinates must be integers.', 422)
    const asked = new URL(request.url).searchParams
    const raw = (asked.get('complexity') ?? '3').trim().toLowerCase()
    const key = COMPLEXITY_BY_NAME[raw] ?? raw
    const towns = worldFixtures.towns as Record<string, Record<string, unknown> & { town: Record<string, unknown> }>
    if (!(key in towns)) return refused(`Unknown complexity '${raw}'; expected 1..5 or simple..showcase.`, 400)
    const town = towns[key]!
    return HttpResponse.json(sliceMockTown(town, [[cx, cz]]))
  }),
  http.get(at(paths.worldInterior), ({ params }) => {
    const id = String(params.buildingId)
    const building = worldFixtures.town.town.buildings.find(b => b.id === id)
    if (!building) return refused(`There is no building named '${id}'.`, 404)
    const interiors = worldFixtures.interiors as Record<string, object>
    if (!(id in interiors)) return refused(`${building.label} has no enterable interior yet.`, 400)
    return HttpResponse.json(interiors[id])
  }),
  http.get(at(paths.worldTurnTheDaySlice), () => HttpResponse.json(turnTheDaySlice)),
]

const textEncoder = new TextEncoder()
const MOCK_GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46])
const MOCK_SVG = textEncoder.encode(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#e58c5a"/></svg>',
)

export function mockBundleEntry(path: string): BundleEntry {
  const url = new URL(path, 'http://localhost')
  const pathname = url.pathname
  if (/^\/api\/v1\/models\/[^/]+\/model\.glb$/.test(pathname) || /^\/api\/v1\/concepts\/\d+\/model\.glb$/.test(pathname)) {
    return { path, status: 200, contentType: 'model/gltf-binary', body: MOCK_GLB }
  }
  if (/^\/api\/v1\/instances\/\d+\/model\.glb$/.test(pathname)) {
    return { path, status: 404, contentType: 'application/json', body: textEncoder.encode('{"detail":"No model has this number."}') }
  }
  if (pathname.endsWith('/still.png') || pathname === '/api/v1/canopy.png') {
    return { path, status: 200, contentType: 'image/png', body: PIXEL_PNG }
  }
  if (pathname === '/api/v1/sounds/best.wav' || /^\/api\/v1\/sounds\/\d+\.wav$/.test(pathname)) {
    return { path, status: 200, contentType: 'audio/wav', body: makeSilentWav() }
  }
  if (pathname.startsWith('/api/v1/pictures/') || pathname === '/api/v1/picture') {
    const isSvg = url.searchParams.get('format') === 'svg'
    return { path, status: 200, contentType: isSvg ? 'image/svg+xml' : 'image/png', body: isSvg ? MOCK_SVG : PIXEL_PNG }
  }
  return { path, status: 404, contentType: 'application/json', body: textEncoder.encode('{"detail":"Not found."}') }
}

const COMPLEXITY_BY_NAME: Readonly<Record<string, string>> = {
  simple: '1',
  standard: '2',
  detailed: '3',
  ornate: '4',
  showcase: '5',
}

function parseMockChunks(raw: string): [number, number][] | null {
  const text = raw.trim()
  if (!text) return null
  const out: [number, number][] = []
  for (const part of text.split(';')) {
    const pair = part.split(',').map(s => s.trim())
    if (pair.length !== 2 || !/^-?\d+$/.test(pair[0]!) || !/^-?\d+$/.test(pair[1]!)) return null
    out.push([Number(pair[0]), Number(pair[1])])
  }
  return out
}

function sliceMockTown(slice: Record<string, unknown> & { town: Record<string, unknown> }, coords: readonly (readonly [number, number])[]) {
  const size = Number(slice.chunk_size_m ?? 32)
  const wanted = new Set(coords.map(([x, z]) => `${x},${z}`))
  const inChunk = (x: number, z: number) => wanted.has(`${Math.floor(x / size)},${Math.floor(z / size)}`)
  const town = slice.town
  const buildings = (town.buildings as { id: string; x: number; z: number }[]).filter(b => inChunk(b.x, b.z))
  const byId = new Map(buildings.map(b => [b.id, b]))
  const keptIds = new Set(byId.keys())
  const fixtures = (town.fixtures as { x: number; z: number }[]).filter(p => inChunk(p.x, p.z))
  const metaAll = slice.buildings_meta as Record<string, unknown>
  const buildings_meta = Object.fromEntries(Object.entries(metaAll).filter(([id]) => keptIds.has(id)))
  const chunks = ((slice.chunks as { chunk_x: number; chunk_z: number }[] | undefined) ?? []).filter(c =>
    wanted.has(`${c.chunk_x},${c.chunk_z}`),
  )
  const districts = ((slice.districts as { id: string; name: string; summary: string; building_ids: string[] }[] | undefined) ?? [])
    .map(d => {
      const members = d.building_ids.filter(id => keptIds.has(id)).map(id => byId.get(id)!)
      if (members.length === 0) return null
      const seen = new Set<string>()
      const chunk_coords: [number, number][] = []
      for (const m of members) {
        const pair: [number, number] = [Math.floor(m.x / size), Math.floor(m.z / size)]
        const key = `${pair[0]},${pair[1]}`
        if (!seen.has(key)) {
          seen.add(key)
          chunk_coords.push(pair)
        }
      }
      chunk_coords.sort((a, b) => a[0] - b[0] || a[1] - b[1])
      const center_x = Math.round((members.reduce((acc, m) => acc + m.x, 0) / members.length) * 100) / 100
      const center_z = Math.round((members.reduce((acc, m) => acc + m.z, 0) / members.length) * 100) / 100
      return { ...d, center_x, center_z, chunk_coords, building_ids: members.map(m => m.id) }
    })
    .filter((d): d is NonNullable<typeof d> => d !== null)
  return {
    ...slice,
    town: { ...town, buildings, fixtures },
    buildings_meta,
    chunks,
    districts,
  }
}

export const worldTownError = http.get(at(paths.worldTown), down)
export const worldInteriorError = http.get(at(paths.worldInterior), down)
export const worldTurnTheDaySliceError = http.get(at(paths.worldTurnTheDaySlice), down)

export const taxonomyConceptsLoading = http.get(at(paths.taxonomyConcepts), () => delay('infinite'))
export const taxonomyConceptsError = http.get(at(paths.taxonomyConcepts), down)

export const profilesLoading = http.get(at(paths.profiles), () => delay('infinite'))
export const profilesError = http.get(at(paths.profiles), down)
export const profilesEmpty = http.get(at(paths.profiles), () => HttpResponse.json([]))
export const scoresEmpty = http.get(at(paths.gameScores), () => HttpResponse.json([]))
export const startRunAfter = (sent: Promise<void>) =>
  http.post(at(paths.gameRuns), async ({ params, request }) => {
    await sent
    return startRun(String(params.slug), request)
  })
export const storageFails = http.all(at(paths.storageKey), down)
export const startRunWaits = http.post(at(paths.gameRuns), () => delay('infinite'))
export const startRunFails = http.post(at(paths.gameRuns), down)
/** Only the goes at one puzzle of a run. */
export const reportGoFailsAt = (position: number) =>
  http.put(at(paths.runPuzzle), ({ params }) => (Number(params.position) === position ? down() : undefined))
export const reportGoFails = http.put(at(paths.runPuzzle), down)
export const systemLoading = http.get(at(paths.system), () => delay('infinite'))
export const systemError = http.get(at(paths.system), down)
export const systemNearlyFullHandler = http.get(at(paths.system), () => HttpResponse.json(systemNearlyFull))
export const systemUnread = http.get(at(paths.system), () => HttpResponse.json({ ...systemStatus, commit: null, folders: [] }))
export const settingsLoading = http.get(at(paths.settings), () => delay('infinite'))
export const settingsError = http.get(at(paths.settings), down)
export const saveSettingsFails = http.put(at(paths.settings), down)
export const addProfileFails = http.post(at(paths.profiles), down)
export const removeProfileFails = http.delete(at(paths.profile), down)
export const saveScoreFails = http.post(at(paths.scores), down)
