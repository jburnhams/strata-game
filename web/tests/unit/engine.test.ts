const animMocks = vi.hoisted(() => ({
  createAnimationManager: vi.fn(() => ({ id: 'mgr' })),
  enableAnimationBlending: vi.fn(),
  addAnimationGroup: vi.fn(),
  playAnimation: vi.fn(),
  setAnimationWeight: vi.fn(),
  stopAnimation: vi.fn(),
  removeAnimationGroup: vi.fn(),
  updateAnimationManager: vi.fn(),
}))

vi.mock('@babylonjs/lite', async importOriginal => {
  const actual = await importOriginal<typeof import('@babylonjs/lite')>()
  return {
    ...actual,
    ...animMocks,
  }
})

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { acquireTexture, releaseTexture, type Texture2D } from '@babylonjs/lite'
import {
  Camera,
  createApp,
  createManualClock,
  InstancedMeshRenderer,
  Model,
  MODEL_ASSET_TYPE,
  MeshRenderer,
  type ModelAsset,
} from '@ignifx/core'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { readPicture, type Block, createPlayhead, openBlockScene, openSounds, packed, sequence } from '../../src/engine'
import { standBack, swing, syncJointNodes, turnPart } from '../../src/engine/block-scene'
import { fakeAudio } from '../utils/audio'

const GAMES = join(import.meta.dirname, '../../src/games')

afterEach(() => vi.unstubAllGlobals())

const models = setupServer(http.get('http://game/*.glb', () => HttpResponse.arrayBuffer(new Uint8Array([0x67, 0x6c, 0x54, 0x46]).buffer)))
beforeAll(() => models.listen()) // before any app is made, as it keeps the page's `fetch` from then
afterAll(() => models.close())

/** A loaded model as the engine hands it over, with these parts in it. */
async function loaded(app: Awaited<ReturnType<typeof createApp>>, entities?: readonly object[]) {
  const handle = await app.assets.loadAsync<ModelAsset>(`http://game/${entities?.length ?? 'none'}.glb`, { type: MODEL_ASSET_TYPE })
  Object.defineProperty(handle, 'value', { value: { lite: entities ? { container: { entities } } : {} } })
  return handle as never
}

describe('the engine doorway', () => {
  it('is the only way a new game reaches ignifx', () => {
    const games = readdirSync(GAMES, { withFileTypes: true }).filter(entry => entry.isDirectory())
    expect(games.map(game => game.name)).toContain('post-island')
    const reaching = games.flatMap(game =>
      readdirSync(join(GAMES, game.name), { recursive: true, encoding: 'utf8' })
        .filter(file => /\.tsx?$/.test(file) && readFileSync(join(GAMES, game.name, file), 'utf8').includes('@ignifx/'))
        .map(file => `${game.name}/${file}`),
    )
    expect(reaching).toEqual([])
  })
})

describe('sequence', () => {
  const story = sequence([
    { seconds: 1, pose: t => `a${t}` },
    { seconds: 2, pose: t => `b${t}` },
  ])

  it('shows any moment, in any order', () => {
    expect(story.duration).toBe(3)
    expect(story.starts).toEqual([0, 1])
    expect([2, 0.5, 1, 3].map(story.sample)).toEqual(['b0.5', 'a0.5', 'b0', 'b1'])
    expect([0, 0.99, 1, 3].map(story.clipAt)).toEqual([0, 0, 1, 1])
  })

  it('holds its first and last moments outside its length', () => {
    expect([-5, 99].map(story.sample)).toEqual(['a0', 'b1'])
    expect(story.clipAt(-5)).toBe(0)
  })

  it('gives each cue once as play passes it', () => {
    const { cuesIn } = sequence([
      { seconds: 1, pose: () => 0, cues: [{ at: 0, name: 'go' }] },
      { seconds: 2, pose: () => 0, cues: [{ at: 0.5, name: 'bump' }] },
    ])
    expect(cuesIn(0, 0.1)).toEqual(['go'])
    expect(cuesIn(0.1, 2)).toEqual([])
    expect(cuesIn(2, 2.1)).toEqual(['bump'])
    expect(cuesIn(3, 0)).toEqual([])
  })

  it('refuses to be empty or to hold a clip of no length', () => {
    expect(() => sequence([])).toThrow('at least one clip')
    expect(() => sequence([{ seconds: 0, pose: () => 0 }])).toThrow('longer than 0')
  })
})

describe('createPlayhead', () => {
  it('plays to the end once, and starts again from there', () => {
    const head = createPlayhead(1)
    expect(head.tick(0.5)).toBe(false)
    expect(head.time).toBe(0)
    head.play()
    expect(head.tick(0.6)).toBe(false)
    expect(head.tick(0.6)).toBe(true)
    expect([head.time, head.playing]).toEqual([1, false])
    head.play()
    expect([head.time, head.playing]).toEqual([0, true])
  })

  it('stays where it is put', () => {
    const head = createPlayhead(2)
    head.play()
    head.seek(1.5)
    expect([head.time, head.playing]).toEqual([1.5, false])
    head.seek(9)
    expect(head.time).toBe(2)
    head.seek(-1)
    expect(head.time).toBe(0)
    head.play()
    head.tick(0.5)
    head.pause()
    head.tick(0.5)
    expect(head.time).toBe(0.5)
  })
})

describe('openBlockScene', () => {
  it('lights a scene plainly on a weak device', async () => {
    vi.stubGlobal('location', { search: '?quality=low' })
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    openBlockScene(app, () => undefined, { skyColour: '#ffffff', sunColour: '#ffffff' })
    openBlockScene(app, () => undefined)
    expect(app.world.findAllByName('sun')).toHaveLength(2)
    app.dispose()
  })

  it('says once that a game’s step has thrown, however many pictures follow', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const clock = createManualClock()
    const app = await createApp({ headless: true, clock, logLevel: 'error' })
    openBlockScene(app, () => {
      throw new Error('a block step')
    })
    await app.start()
    for (let picture = 0; picture < 30; picture += 1) {
      clock.advance(16)
      app.step(1 / 60)
    }
    expect(said).toHaveBeenCalledOnce()
    said.mockRestore()
    app.dispose()
  })

  it('places blocks, clears them, and calls back each frame', async () => {
    const clock = createManualClock()
    const app = await createApp({ headless: true, clock, logLevel: 'error' })
    const frames: number[] = []
    const scene = openBlockScene(app, dt => frames.push(dt))
    const blocks = () => ['group', 'ball', 'box'].flatMap(name => app.world.findAllByName(name)).length
    const group = scene.group()
    const ball = scene.add('ball', { colour: '#ff0000', on: group })
    scene.add('box', { colour: '#ff0000', at: [1, 2, 3], size: [2, 2, 2] })
    ball.place(1, 0, 0)
    group.place(5, 0, 0)
    group.turn(90)
    expect(ball.entity.transform.position.z).toBeCloseTo(-1)
    expect(ball.entity.transform.position.x).toBeCloseTo(5)
    // Whichever way it faces, leaning right back points its front at the sky.
    ball.place(0, 0, 1)
    for (const way of [0, 90, 180, 250]) {
      group.turn(way, -90)
      expect(ball.entity.transform.position.y).toBeCloseTo(1)
    }
    scene.setCamera([0, 2, 5], [0, 1, 0])
    expect(scene.camera.transform.localPosition.z).toBeCloseTo(5)
    scene.setCamera([0, 1.5, 4], [0, 1, 0], 30)
    expect(scene.camera.transform.localPosition.z).toBeCloseTo(4)
    expect(scene.camera.getComponent(Camera)?.fov).toBeCloseTo(30)
    await app.start()
    clock.advance(16)
    app.step(1 / 60)
    expect(blocks()).toBe(3)
    expect(frames.length).toBeGreaterThan(0)
    scene.clear()
    app.step(1 / 60)
    expect(blocks()).toBe(0)
    app.dispose()
  })

  it('turns a part about its own origin, once there is one', () => {
    const rotationQuaternion = { set: vi.fn() }
    turnPart({ rotationQuaternion } as never, 'z', 180)
    turnPart({ rotationQuaternion } as never, 'x', 180)
    const [aboutZ, aboutX] = rotationQuaternion.set.mock.calls.map(call => call.map(n => Math.round(n * 1000) / 1000))
    expect(aboutZ).toEqual([0, 0, 1, 0])
    expect(aboutX).toEqual([1, 0, 0, 0])
    expect(() => turnPart(undefined, 'x', 90)).not.toThrow()
  })

  it('swings a part about its joint, once there is one', () => {
    const [position, rotationQuaternion] = [{ set: vi.fn() }, { set: vi.fn() }]
    swing({ position, rotationQuaternion } as never, 2, 1, 90)
    // A quarter turn puts the point (3, 1), a metre right of the joint, a metre above it instead.
    const [x, y] = position.set.mock.lastCall as number[]
    expect([x! - 1, y! + 3]).toEqual([expect.closeTo(2), expect.closeTo(2)])
    expect(rotationQuaternion.set).toHaveBeenCalledWith(0, 0, expect.closeTo(Math.SQRT1_2), expect.closeTo(Math.SQRT1_2))
    expect(() => swing(undefined, 2, 1, 90)).not.toThrow()
  })

  it('shows a model when it has loaded, and plain shapes if it cannot be', async () => {
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    const scene = openBlockScene(app, () => undefined)
    vi.stubGlobal('document', { baseURI: 'http://game/app/' })
    const empty = await loaded(app)
    const asked: { url: string; options: unknown; done: (model: ModelAsset) => void; fail: (why: Error) => void }[] = []
    vi.spyOn(app.assets, 'loadAsync').mockImplementation(
      ((url: string, options?: unknown) => new Promise<ModelAsset>((done, fail) => asked.push({ url, options, done, fail }))) as never,
    )
    const instead = vi.fn((on: Block) => void scene.add('box', { colour: '#ff0000', on }))
    const there = scene.model('models/1.glb', { scale: 2, at: [1, 0, 0], turn: 90, instead })
    const missing = scene.model('/models/2.glb', { instead })
    expect(asked.map(({ url }) => url)).toEqual(['http://game/app/models/1.glb', 'http://game/models/2.glb'])
    expect(asked.map(({ options }) => options)).toEqual([{ type: MODEL_ASSET_TYPE }, { type: MODEL_ASSET_TYPE }])
    asked[0]!.done(empty)
    asked[1]!.fail(new Error('gone'))
    await vi.waitFor(() => expect(instead).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ entity: missing.entity })))
    const body = app.world.findByName('body')!
    expect(body.getComponent(Model)).not.toBeNull()
    expect(() => there.swing('left arm', [0, 0], 30)).not.toThrow() // an empty model has no parts
    // A clock's hand asked to turn before the model has its parts is turned once it has, to where it was last asked.
    const set = vi.fn()
    there.turnPart('hand', 'z', 30)
    there.turnPart('hand', 'z', 180)
    app.step(1 / 60)
    expect(set).not.toHaveBeenCalled()
    const parts = vi.spyOn(Model.prototype, 'nodes', 'get').mockReturnValue(new Map([['hand', { rotationQuaternion: { set } }]]) as never)
    app.step(1 / 60)
    app.step(1 / 60)
    expect(set).toHaveBeenCalledExactlyOnceWith(0, 0, 1, expect.closeTo(0))
    there.turnPart('hand', 'x', 180)
    expect(set).toHaveBeenLastCalledWith(1, 0, 0, expect.closeTo(0))
    parts.mockRestore()
    expect(body.transform.localScale.x).toBe(2)
    expect(there.entity.transform.position.x).toBe(1)

    // Clearing the level first leaves nothing to put them on.
    scene.model('3.glb', { instead }).turnPart('hand', 'z', 30)
    scene.model('4.glb', { instead })
    scene.clear()
    app.step(1 / 60)
    asked[2]!.done(null as never)
    asked[3]!.fail(new Error('gone'))
    await Promise.resolve()
    await Promise.resolve()
    expect(app.world.findByName('body')).toBeNull()
    expect(instead).toHaveBeenCalledOnce()
    app.dispose()
  })

  it('loads model URLs carrying query strings via explicit MODEL_ASSET_TYPE', async () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(new Uint8Array([0x67, 0x6c, 0x54, 0x46]), { status: 200 })))
    vi.stubGlobal('fetch', fetchSpy)
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    const handle = await app.assets.loadAsync<ModelAsset>('http://game/api/etch/v1/models/bear/model.glb?variant=standing&colour=blue', {
      type: MODEL_ASSET_TYPE,
    })
    expect(handle.state).toBe('loaded')
    expect(fetchSpy).toHaveBeenCalledWith('http://game/api/etch/v1/models/bear/model.glb?variant=standing&colour=blue', expect.anything())
    app.dispose()
  })

  it('keeps the floor in view when the canvas changes shape', async () => {
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    const scene = openBlockScene(app, () => undefined)
    const surface = vi.spyOn(app.renderer, 'surface', 'get')
    const far = () => app.world.findByName('camera')!.transform.position.y
    surface.mockReturnValue({ width: 1600, height: 800 } as unknown as HTMLCanvasElement)
    scene.frame(6, 4)
    const wide = far()
    await app.start()
    app.step(1 / 60)
    expect(far()).toBe(wide)
    surface.mockReturnValue({ width: 400, height: 800 } as unknown as HTMLCanvasElement)
    app.step(1 / 60)
    expect(far()).toBeGreaterThan(wide)
    app.dispose()
  })

  it('supports fixed camera, sky, turn roll, visibility, unique URLs, pose playback, and bone attachments', async () => {
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    const scene = openBlockScene(app, () => undefined, {
      sky: '#241a2e',
      camera: { position: [0, 1.35, 6.2], lookAt: [0, 0.95, 0], fov: 36 },
      sunAt: [-3, 6, 5],
      skyIntensity: 1.1,
    })
    scene.setSky('#6da8db')
    scene.setSun({ at: [10, 20, -10], intensity: 2.2, colour: '#ffeedd' })
    scene.setSun({ at: [-10, 12, -10], intensity: 1.4, colour: '#ffbb88', skyColour: '#445577', skyIntensity: 0.6 })
    const box = scene.add('box', { colour: '#ff0000' })
    box.turn(45, 10, 20)
    // Rolled, then tilted, then turned, each about its own sides.
    const { x, y, z, w } = box.entity.transform.localRotation
    for (const [part, is] of [x, y, z, w].entries()) expect(is).toBeCloseTo([0.1455, 0.36145, 0.12697, 0.91217][part]!, 4)
    box.visible(false)
    expect(box.entity.active).toBe(false)
    box.pose('idle', 0.5) // no-op on plain shape
    expect(box.attach('head', box)).toBe(false) // no-op on plain shape

    vi.stubGlobal('document', { baseURI: 'http://game/app/' })
    const handle = await loaded(app)
    const asked: { url: string; done: (model: ModelAsset) => void }[] = []
    vi.spyOn(app.assets, 'loadAsync').mockImplementation(
      ((url: string) => new Promise<ModelAsset>(done => asked.push({ url, done }))) as never,
    )
    const onLoad = vi.fn()
    const actor = scene.model('actor.glb', { unique: true, onLoad, instead: () => undefined })
    const hat = scene.add('box', { colour: '#1565c0' })
    const queuedThenGone = scene.add('box', { colour: '#1565c0' })
    const gone = scene.add('box', { colour: '#1565c0' })
    gone.entity.destroy()

    // Queued before model finishes loading; unique appends #inst=<n>.
    expect(asked[0]!.url).toBe('http://game/app/actor.glb#inst=1')
    actor.pose('walk', 0.4)
    expect(actor.attach('head', hat)).toBe(false)
    expect(actor.attach('hand.R', queuedThenGone)).toBe(false)
    expect(actor.attach('hand.L', gone)).toBe(false)
    queuedThenGone.entity.destroy()

    // Without engine or animations, mixer stays empty cleanly.
    const origLite = Object.getOwnPropertyDescriptor(app, 'lite')
    Object.defineProperty(app, 'lite', { get: () => ({ engine: null }), configurable: true })
    asked[0]!.done(handle)
    await vi.waitFor(() => expect(onLoad).toHaveBeenCalledOnce())
    actor.pose('walk', 0.5)

    // Attach fake animations and nodes to cover mixer + bone attachment + lazy joint-node sync + cleanup.
    const modelComp = app.world.findByName('body')!.getComponent(Model)!
    const headNode = {
      position: { set: vi.fn() },
      rotationQuaternion: { set: vi.fn() },
      scaling: { set: vi.fn() },
    }
    const walk = {
      name: 'walk',
      duration: 2,
      loopAnimation: true,
      weight: 0,
      currentTime: 0,
      targetedAnimations: [
        { nodeIndex: undefined, targetName: 'head', path: 'rotation' },
        { nodeIndex: 1, targetName: undefined, path: 'rotation' },
        { nodeIndex: 2, targetName: 'missing', path: 'rotation' },
        { nodeIndex: 0, targetName: 'head', path: 'rotation' },
        { nodeIndex: 0, targetName: 'head', path: 'translation' },
      ],
      _gltfMixer: [
        {
          channels: [{ nodeIdx: 0, samplerIdx: 0, path: 0 }],
          samplers: [{ input: [0, 2], output: [0, 1, 0, 0, 3, 0], interpolation: 0 }],
        },
        [{ tx: 0, ty: 0.5, tz: 0, rx: 0, ry: 0, rz: 0, rw: 1, sx: 1, sy: 1, sz: 1 }],
      ],
    }
    const idle = {
      name: 'idle',
      duration: 4,
      loopAnimation: true,
      weight: 0,
      currentTime: 0,
      targetedAnimations: [{ nodeIndex: 0, targetName: 'head', path: 'translation' }],
      _gltfMixer: [{ channels: [], samplers: [] }, [{ tx: 0, ty: 0.5, tz: 0, rx: 0, ry: 0, rz: 0, rw: 1, sx: 1, sy: 1, sz: 1 }]],
    }
    let nodesMap = new Map<string, object>()
    Object.defineProperty(app, 'lite', { get: () => ({ engine: {} }), configurable: true })
    const clips = [walk, idle] // the model's own, the same list however many copies of it are on show
    Object.defineProperty(modelComp, 'animations', { get: () => clips, configurable: true })
    Object.defineProperty(modelComp, 'nodes', { get: () => nodesMap, configurable: true })
    const attachSpy = vi.spyOn(modelComp, 'attachToNode').mockImplementation(bone => bone === 'head')

    // First pose runs while comp.nodes is empty (lazy ensureJointNodes returns early).
    actor.pose('walk', 1.4) // clamps to 1
    expect(animMocks.createAnimationManager).toHaveBeenCalledOnce()
    expect(animMocks.enableAnimationBlending).toHaveBeenCalledOnce()
    expect(animMocks.playAnimation).toHaveBeenCalledTimes(2)
    expect(walk.currentTime).toBe(2)
    expect(animMocks.setAnimationWeight).toHaveBeenCalledWith(walk, 1)
    expect(animMocks.setAnimationWeight).toHaveBeenCalledWith(idle, 0)
    expect(animMocks.updateAnimationManager).toHaveBeenCalled()
    expect(headNode.position.set).not.toHaveBeenCalled()

    // Populate comp.nodes and pose again: head gets bound lazily and synced.
    nodesMap = new Map([['head', headNode]])
    actor.pose('missing', 0.2) // unknown clip returns early
    actor.pose('walk', 0.5)
    expect(headNode.position.set).toHaveBeenCalledWith(0, 2, 0)
    // Switching to idle resets head to rest pose without re-scanning nodes.
    headNode.position.set.mockClear()
    actor.pose('idle', 0.25) // reuses existing mixer and jointNodes
    expect(animMocks.createAnimationManager).toHaveBeenCalledOnce()
    expect(idle.currentTime).toBe(1)
    expect(headNode.position.set).toHaveBeenCalledWith(0, 0.5, 0)

    expect(actor.attach('head', hat)).toBe(true) // already attached via flushAttachments
    expect(actor.attach('missing', hat)).toBe(false)
    expect(attachSpy).toHaveBeenCalledWith('head', hat.entity)

    // Another copy of the model, posed after the first has gone. The engine lets only one manager hold a model's clips, so it
    // must use the one that is there: a second would throw (the potions spilt after a mop-up).
    actor.entity.destroy()
    const again = scene.model('actor.glb', { instead: () => undefined })
    asked[1]!.done(handle)
    await vi.waitFor(() => expect(again.entity.children).toHaveLength(1))
    const copy = again.entity.children[0]!.getComponent(Model)!
    Object.defineProperty(copy, 'animations', { get: () => clips, configurable: true })
    const second = { ...headNode, position: { ...headNode.position, set: vi.fn() } }
    Object.defineProperty(copy, 'nodes', { get: () => new Map([['head', second]]), configurable: true })
    headNode.position.set.mockClear()
    again.pose('walk', 0.5)
    expect(animMocks.createAnimationManager).toHaveBeenCalledOnce()
    // It moves its own head, not the first copy's.
    expect(second.position.set).toHaveBeenCalledWith(0, 2, 0)
    expect(headNode.position.set).not.toHaveBeenCalled()

    // A pose that cannot be struck says so and lets the game go on.
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    animMocks.updateAnimationManager.mockImplementationOnce(() => {
      throw new Error('no pose')
    })
    expect(() => again.pose('walk', 0.5)).not.toThrow()
    expect(said).toHaveBeenCalledOnce()
    said.mockRestore()

    // Keep camera fixed on step when fixedCamera was provided.
    const camZ = app.world.findByName('camera')!.transform.position.z
    await app.start()
    app.step(1 / 60)
    expect(app.world.findByName('camera')!.transform.position.z).toBeCloseTo(camZ)

    scene.clear()
    expect(animMocks.stopAnimation).toHaveBeenCalledTimes(2)
    expect(animMocks.removeAnimationGroup).toHaveBeenCalledTimes(2)
    if (origLite) Object.defineProperty(app, 'lite', origLite)
    app.dispose()
  })
})

describe('a model of its own', () => {
  it('is painted, shines and dims without losing the colours it came with', async () => {
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    const scene = openBlockScene(app, () => undefined, { sunColour: '#ff0000', skyColour: '#0000ff', sunIntensity: 1 })
    vi.stubGlobal('document', { baseURI: 'http://game/app/' })
    const plain = { baseColorFactor: undefined as number[] | undefined }
    const lamp = { baseColorFactor: [0.5, 0.5, 0.5, 0.8], _emissiveColor: [1, 0.5, 0] }
    const nodes = [
      { material: plain, children: [{ material: lamp, children: [] }] },
      { material: lamp, children: [] },
    ]
    const [full, empty] = [await loaded(app, [...nodes, {}]), await loaded(app)]
    const load = vi.spyOn(app.assets, 'loadAsync').mockResolvedValue(full)
    const onLoad = vi.fn()
    const model = scene.model('a.glb', { unique: true, onLoad, instead: () => undefined })
    model.paint(['#ffffff'], 0.5) // before it has come
    await vi.waitFor(() => expect(onLoad).toHaveBeenCalledOnce())
    const shine = (of: object) => (of as { _emissiveColor: number[] })._emissiveColor
    expect(plain.baseColorFactor).toEqual([1, 1, 1, 1])
    expect(shine(plain)).toEqual([0.5, 0.5, 0.5])
    expect(lamp.baseColorFactor).toEqual([1, 1, 1, 0.8])

    model.paint(['#000000'], 1, 1) // only the first part
    expect(plain.baseColorFactor).toEqual([0, 0, 0, 1])
    expect(lamp.baseColorFactor).toEqual([0.5, 0.5, 0.5, 0.8])
    model.paint([], 0)
    expect(plain.baseColorFactor).toEqual([1, 1, 1, 1])
    model.dim(0.5)
    expect(shine(lamp)).toEqual([0.5, 0.25, 0])
    expect(shine(plain)).toEqual([0, 0, 0])

    load.mockResolvedValue(empty) // one with nothing in it
    scene.model('b.glb', { unique: true, onLoad, instead: () => undefined }).paint(['#ffffff'], 1)
    await vi.waitFor(() => expect(onLoad).toHaveBeenCalledTimes(2))
    await scene.ready('a.glb')
    load.mockRejectedValue(new Error('gone'))
    await scene.ready('c.glb') // a missing one keeps nobody waiting
    app.dispose()
  })
})

describe('a model that is shown again and again', () => {
  it('still has its textures when the last one on show has gone', async () => {
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    const scene = openBlockScene(app, () => undefined)
    vi.stubGlobal('document', { baseURI: 'http://game/app/' })
    const destroy = vi.fn()
    const paint = { texture: { destroy }, view: {} } as unknown as Texture2D
    const model = await loaded(app, [
      {
        children: [{ material: { baseColorTexture: paint, name: 'plain', tint: null, plugins: {}, sheen: { texture: {} } }, children: [] }],
      },
    ])
    vi.spyOn(app.assets, 'loadAsync').mockResolvedValue(model)
    const onLoad = vi.fn()
    for (const url of ['a.glb', 'a.glb']) scene.model(url, { onLoad, instead: () => undefined })
    await vi.waitFor(() => expect(onLoad).toHaveBeenCalledTimes(2))
    acquireTexture(paint) // as the renderer does while something shows it
    releaseTexture(paint)
    expect(destroy).not.toHaveBeenCalled()
    releaseTexture(paint) // it is held once, however many there are
    expect(destroy).toHaveBeenCalledOnce()
    app.dispose()
  })
})

describe('syncJointNodes', () => {
  const makeNode = () => ({
    position: { set: vi.fn() },
    rotationQuaternion: { set: vi.fn() },
    scaling: { set: vi.fn() },
  })

  it('returns early when _gltfMixer or jointNodes is missing/empty', () => {
    const node = makeNode()
    const nodes = new Map([[0, node as never]])
    syncJointNodes({ currentTime: 0 } as never, nodes)
    syncJointNodes({ currentTime: 0, _gltfMixer: [{ channels: [], samplers: [] }, []] } as never, new Map())
    expect(node.position.set).not.toHaveBeenCalled()
  })

  it('resets rest pose, skips unmapped/empty/ignored channels, and interpolates LINEAR and STEP TRS', () => {
    const head = makeNode()
    const orphan = makeNode()
    const nodes = new Map([
      [0, head as never],
      [9, orphan as never],
    ])
    const rest = [{ tx: 1, ty: 2, tz: 3, rx: 0, ry: 0, rz: 0, rw: 1, sx: 1, sy: 1, sz: 1 }]
    const group = {
      currentTime: 0.25,
      _gltfMixer: [
        {
          channels: [
            { nodeIdx: 99, samplerIdx: 0, path: 0 }, // unmapped node
            { nodeIdx: 0, samplerIdx: 99, path: 0 }, // missing sampler
            { nodeIdx: 0, samplerIdx: 4, path: 0 }, // empty sampler
            { nodeIdx: 0, samplerIdx: 0, path: 3 }, // ignored morph path
            { nodeIdx: 0, samplerIdx: 0, path: 0 }, // LINEAR translation (4 keys -> binary search)
            { nodeIdx: 0, samplerIdx: 1, path: 1 }, // LINEAR rotation (negative dot flip)
            { nodeIdx: 0, samplerIdx: 2, path: 2 }, // STEP scale
            { nodeIdx: 0, samplerIdx: 3, path: 0 }, // zero-dt translation segment
          ],
          samplers: [
            // 0: translation over [0, 0.5, 1.0, 2.0]
            { input: [0, 0.5, 1, 2], output: [0, 0, 0, 2, 0, 0, 4, 2, 0, 4, 2, 6], interpolation: 0 },
            // 1: rotation [0, 1] with dot < 0 (shortest path flips b to (0, 0, 0, 1))
            { input: [0, 1], output: [0, 0, 0, 1, 0, 0, 0, -1], interpolation: 0 },
            // 2: STEP scale over [0, 1]
            { input: [0, 1], output: [2, 2, 2, 5, 5, 5], interpolation: 1 },
            // 3: zero-dt duplicate timestamps
            { input: [0, 0.5, 0.5, 1], output: [0, 0, 0, 1, 1, 1, 9, 9, 9, 2, 2, 2], interpolation: 0 },
            // 4: empty sampler
            { input: [], output: [], interpolation: 0 },
          ],
        },
        rest,
      ],
    }

    // Interior left branch (t = 0.25 in [0, 0.5])
    syncJointNodes(group as never, nodes)
    expect(head.position.set).toHaveBeenCalledWith(1, 2, 3) // rest reset
    expect(head.position.set).toHaveBeenCalledWith(1, 0, 0) // channel 0 at t=0.25
    expect(head.rotationQuaternion.set).toHaveBeenLastCalledWith(0, 0, 0, 1) // negated & normalized
    expect(head.scaling.set).toHaveBeenLastCalledWith(2, 2, 2) // STEP holds key 0
    expect(orphan.position.set).not.toHaveBeenCalled()

    // Interior right branch (t = 1.5 in [1, 2]) + clamp checks (t < 0, t > max)
    group.currentTime = 1.5
    syncJointNodes(group as never, nodes)
    expect(head.position.set).toHaveBeenCalledWith(4, 2, 3)

    // Exact timestamp at duplicate keyframe (t = 0.5 lands on [0.5, 1] -> key 2)
    group.currentTime = 0.5
    syncJointNodes(group as never, nodes)
    expect(head.position.set).toHaveBeenLastCalledWith(9, 9, 9)

    // Before start (t = -1) and past end (t = 5)
    group.currentTime = -1
    syncJointNodes(group as never, nodes)
    expect(head.position.set).toHaveBeenCalledWith(0, 0, 0)

    group.currentTime = 5
    syncJointNodes(group as never, nodes)
    expect(head.position.set).toHaveBeenCalledWith(4, 2, 6)
    expect(head.scaling.set).toHaveBeenLastCalledWith(5, 5, 5)

    // Zero-length quaternion skips rotationQuaternion.set on channel write.
    head.rotationQuaternion.set.mockClear()
    const zeroQuatGroup = {
      currentTime: 0.5,
      _gltfMixer: [
        {
          channels: [{ nodeIdx: 0, samplerIdx: 0, path: 1 }],
          samplers: [{ input: [0, 1], output: [0, 0, 0, 0, 0, 0, 0, 0], interpolation: 0 }],
        },
        rest,
      ],
    }
    syncJointNodes(zeroQuatGroup as never, nodes)
    expect(head.rotationQuaternion.set).toHaveBeenCalledTimes(1) // rest reset only
  })
})

describe('a cartoon view', () => {
  it('looks at the floor square on through a long lens', async () => {
    const app = await createApp({ clock: createManualClock() })
    const scene = openBlockScene(app, () => undefined, { cartoon: true })
    await app.start()
    scene.frame(6, 3)
    const { x, z } = scene.camera.transform.localPosition
    expect(x).toBeCloseTo(0)
    expect(z).toBeLessThan(0)
    expect(scene.camera.getComponent(Camera)?.fov).toBeCloseTo(12)
    app.dispose()
  })
})

describe('standBack', () => {
  it('stands further back for a longer lens', () => {
    expect(standBack(4, 4, 2, 1.6, Math.PI / 4, 12)).toBeGreaterThan(standBack(4, 4, 2))
  })

  it('is set by height on a wide screen and by width on a narrow one', () => {
    expect(standBack(4, 4, 2)).toBe(standBack(5, 4, 2))
    expect(standBack(5, 4, 0.5)).toBeGreaterThan(standBack(4, 4, 0.5))
    expect(standBack(5, 8, 2)).toBeGreaterThan(standBack(5, 4, 2))
  })
})

describe('openSounds', () => {
  it('plays what loaded, and is silent for the rest', async () => {
    const { started, contexts } = fakeAudio()
    vi.stubGlobal('fetch', (url: string) => {
      if (url === 'broken') return Promise.reject(new Error('offline'))
      return Promise.resolve(url === 'missing' ? new Response(null, { status: 404 }) : new Response('RIFF'))
    })
    const sounds = openSounds({ bell: 'bell', gone: 'missing', down: 'broken' })
    await vi.waitFor(() => expect(contexts[0]!.decodeAudioData).toHaveBeenCalledOnce())
    await Promise.resolve()
    sounds.play('gone')
    sounds.play('down')
    expect(started()).toBe(0)
    sounds.play('bell')
    sounds.play('bell')
    expect(started()).toBe(2)
    expect(contexts[0]!.resume).toHaveBeenCalledTimes(4)
    sounds.close()
    expect(contexts[0]!.close).toHaveBeenCalledOnce()
  })

  it('plays varied clip pools without repeating the previous clip and handles failed pools silently', async () => {
    const { started, contexts } = fakeAudio()
    const bufA = { id: 'a' }
    const bufB = { id: 'b' }
    const seenBuffers: unknown[] = []
    vi.stubGlobal('fetch', (url: string) => {
      if (url === 'bad') return Promise.resolve(new Response(null, { status: 404 }))
      if (url === 'err') return Promise.reject(new Error('network'))
      return Promise.resolve(new Response(url))
    })
    let decodeIdx = 0
    const rand = vi.spyOn(Math, 'random').mockReturnValue(0)
    const sounds = openSounds({
      pool: () => Promise.resolve(['clip-a', 'clip-b', 'bad', 'err']),
      empty: () => Promise.resolve([]),
      broken: () => Promise.reject(new Error('offline')),
    })
    const ctx = contexts[0]!
    ctx.decodeAudioData.mockImplementation(() => {
      decodeIdx += 1
      return Promise.resolve(decodeIdx === 1 ? bufA : bufB)
    })
    ctx.createBufferSource = (() => {
      const node = {
        buffer: null as unknown,
        playbackRate: { value: 1 },
        connect: <T>(to: T) => to,
        start: () => seenBuffers.push(node.buffer),
      }
      return node
    }) as typeof ctx.createBufferSource
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(2))
    await Promise.resolve()
    await Promise.resolve()

    sounds.play('empty')
    sounds.play('broken')
    expect(started()).toBe(0)

    // random=0 picks 0 (bufA); second random=0 sees last=0 so wraps to 1 (bufB); random=0.1 picks 0 !== 1 directly.
    sounds.play('pool')
    sounds.play('pool')
    rand.mockReturnValue(0.1)
    sounds.play('pool')
    expect(seenBuffers).toEqual([bufA, bufB, bufA])
    rand.mockRestore()
    sounds.close()
  })

  it('does nothing where the browser has no sound', () => {
    const sounds = openSounds({ bell: 'bell' })
    sounds.play('bell')
    sounds.close()
  })
})

describe('pictures read for textures', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('gives a file’s pixels, and says when there is nothing to read them on', async () => {
    const close = vi.fn()
    let canvas: object | null = {
      drawImage: vi.fn(),
      getImageData: () => ({ data: new Uint8ClampedArray([1, 2, 3, 4]), width: 1, height: 1 }),
    }
    vi.stubGlobal('createImageBitmap', () => Promise.resolve({ width: 1, height: 1, close }))
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        width = 1
        height = 1
        getContext = () => canvas
      },
    )
    await expect(readPicture(new Blob())).resolves.toEqual({ data: new Uint8Array([1, 2, 3, 4]), width: 1, height: 1 })
    expect(close).toHaveBeenCalled()
    canvas = null
    await expect(readPicture(new Blob())).rejects.toThrow('No canvas')
  })
})

describe('scenery of a game’s own', () => {
  it('draws a mesh once, or many times over, sharing what it is made of', async () => {
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    const scene = openBlockScene(app, () => undefined)
    const triangle = packed({
      positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
      normals: [0, 0, 1, 0, 0, 1, 0, 0, 1],
      colours: Array.from({ length: 12 }, () => 1),
      indices: [0, 1, 2],
    })
    expect(scene.surface(triangle).entity.isDestroyed).toBe(false)
    const placed = vi.spyOn(InstancedMeshRenderer.prototype, 'setMatrices')
    const dirtied = vi.spyOn(InstancedMeshRenderer.prototype, 'markDirty')
    const matrices = new Float32Array(32)
    scene.scatter(triangle, matrices).moved()
    scene.scatter(triangle, matrices, { far: triangle, beyond: 3, over: 1, castShadows: true }).moved()
    expect(placed.mock.calls).toEqual([
      [matrices, 2],
      [matrices, 2],
    ])
    expect(dirtied).toHaveBeenCalledTimes(2)
    const [plain, layered] = dirtied.mock.contexts as InstancedMeshRenderer[]
    expect(plain!.lod).toBeNull()
    expect(layered!.lod).toMatchObject({ distance: 3, band: 1 })
    vi.restoreAllMocks()
    const covered = scene.surface(triangle)
    const picture = { data: new Uint8Array(4), width: 1, height: 1 }
    covered.dress({ ...triangle, uvs: new Float32Array(6) }, { colour: picture, relief: picture })
    scene.surface(triangle).dress(triangle, { colour: picture })
    // The same skin again is the same material, and its pictures are not held twice.
    const skin = { colour: picture, relief: picture }
    const [one, other] = [scene.surface(triangle), scene.surface(triangle)]
    one.dress(triangle, skin)
    other.dress(triangle, skin)
    expect(other.entity.getComponent(MeshRenderer)?.materials[0]).toBe(one.entity.getComponent(MeshRenderer)?.materials[0])
    expect(covered.entity.getComponent(MeshRenderer)?.materials).toHaveLength(1)
    const drawnOnce = vi.spyOn(app.assets, 'register')
    const release = vi.fn()
    scene.clear()
    scene.surface(triangle)
    // Cleared, the mesh is made again from the same data, and let go with the next clearing.
    expect(drawnOnce).toHaveBeenCalledTimes(1)
    const again = drawnOnce.mock.results[0]!.value as { release: () => void }
    vi.spyOn(again, 'release').mockImplementation(release)
    scene.clear()
    expect(release).toHaveBeenCalledTimes(1)
    app.dispose()
  })
})
