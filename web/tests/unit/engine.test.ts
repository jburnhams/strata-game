import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createApp, createManualClock } from '@ignifx/core'
import { describe, expect, it, vi } from 'vite-plus/test'
import { createPlayhead, openBlockScene, sequence } from '../../src/engine'
import { standBack } from '../../src/engine/block-scene'

const GAMES = join(import.meta.dirname, '../../src/games')

describe('the engine doorway', () => {
  it('is the only way a new game reaches ignifx', () => {
    // These two came before the doorway. Do not add to the list.
    const older = ['boing-box', 'playground-2d']
    const games = readdirSync(GAMES, { withFileTypes: true }).filter(entry => entry.isDirectory() && !older.includes(entry.name))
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
