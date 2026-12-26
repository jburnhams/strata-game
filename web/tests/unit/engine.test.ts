import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createApp, createManualClock, Model, type ModelAsset } from '@ignifx/core'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { type Block, createPlayhead, openBlockScene, openSounds, sequence } from '../../src/engine'
import { standBack, swing } from '../../src/engine/block-scene'
import { fakeAudio } from '../utils/audio'

const GAMES = join(import.meta.dirname, '../../src/games')

afterEach(() => vi.unstubAllGlobals())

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
    const asked: { url: string; done: (model: ModelAsset) => void; fail: (why: Error) => void }[] = []
    vi.spyOn(app.assets, 'loadAsync').mockImplementation(
      ((url: string) => new Promise<ModelAsset>((done, fail) => asked.push({ url, done, fail }))) as never,
    )
    const instead = vi.fn((on: Block) => void scene.add('box', { colour: '#ff0000', on }))
    const there = scene.model('models/1.glb', { scale: 2, at: [1, 0, 0], turn: 90, instead })
    const missing = scene.model('/models/2.glb', { instead })
    expect(asked.map(({ url }) => url)).toEqual(['http://game/app/models/1.glb', 'http://game/models/2.glb'])
    asked[0]!.done(null as never)
    asked[1]!.fail(new Error('gone'))
    await vi.waitFor(() => expect(instead).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ entity: missing.entity })))
    const body = app.world.findByName('body')!
    expect(body.getComponent(Model)).not.toBeNull()
    expect(() => there.swing('left arm', [0, 0], 30)).not.toThrow() // an empty model has no parts
    expect(body.transform.localScale.x).toBe(2)
    expect(there.entity.transform.position.x).toBe(1)

    // Clearing the level first leaves nothing to put them on.
    scene.model('3.glb', { instead })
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
})

describe('standBack', () => {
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

  it('does nothing where the browser has no sound', () => {
    const sounds = openSounds({ bell: 'bell' })
    sounds.play('bell')
    sounds.close()
  })
})
