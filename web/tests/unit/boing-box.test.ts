import { twoD } from '@ignifx/2d'
import { audio } from '@ignifx/audio'
import { createApp, createManualClock, MemoryStorageBackend, type StorageBackend } from '@ignifx/core'
import { input } from '@ignifx/input'
import { particles } from '@ignifx/particles'
import { particles2D } from '@ignifx/particles-2d'
import { physics2d } from '@ignifx/physics-2d'
import { describe, expect, it, vi } from 'vite-plus/test'
import { createEtchFetch, etchAssets } from 'strata-react/game'
import { bindBoingBoxStage } from '../../src/games/boing-box/BoingBoxView'
import { MODES } from '../../src/games/boing-box/modes'
import { PACKS } from '../../src/games/boing-box/packs'
import { createBoingBoxGame, DropPiece, FLOOR_Y, OVERFLOW_Y } from '../../src/games/boing-box/simulation'

async function makeHeadlessApp(gravity: number, opts?: { storage?: StorageBackend; withEtch?: boolean; isMuted?: () => boolean }) {
  const clock = createManualClock()
  const extensions = [twoD({ pixelsPerUnit: 128 }), physics2d(), particles(), particles2D(), audio(), input()]
  if (opts?.withEtch) {
    extensions.push(etchAssets({ baseUrl: '/api/etch', isMuted: opts.isMuted }))
  }
  const app = await createApp({
    headless: true,
    clock,
    logLevel: 'error',
    storage: opts?.storage,
    fetch: opts?.withEtch ? createEtchFetch({ baseUrl: '/api/etch' }) : undefined,
    settings: { physics2d: { gravity: { x: 0, y: gravity } } },
    extensions,
  })
  return { app, clock }
}

function stepFrames(app: Awaited<ReturnType<typeof makeHeadlessApp>>['app'], clock: ReturnType<typeof createManualClock>, count: number) {
  for (let i = 0; i < count; i += 1) {
    clock.advance(1000 / 60)
    app.step(1 / 60)
  }
}

describe('BoingBox headless physics simulation', () => {
  it('drops a piece onto the floor, aims within walls, and resets cleanly', async () => {
    const { app, clock } = await makeHeadlessApp(MODES.little.gravity)
    const game = createBoingBoxGame(app, { mode: 'little', pack: 'animals', random: () => 0.1 })
    await app.start()

    game.aimAt(99)
    expect(game.getSnapshot().aimX).toBeLessThan(3.2)
    const dropped = game.drop(0)
    expect(dropped).not.toBeNull()
    expect(game.drop(0)).toBeNull() // cooldown prevents accidental double drop

    stepFrames(app, clock, 180)
    expect(dropped!.transform.position2D.y).toBeGreaterThan(FLOOR_Y)
    expect(dropped!.transform.position2D.y).toBeLessThan(0)

    game.shakeBox()
    stepFrames(app, clock, 10)
    expect(game.getSnapshot().pieceCount).toBe(1)

    game.reset()
    stepFrames(app, clock, 2)
    expect(game.getSnapshot().pieceCount).toBe(0)
    game.dispose()
    app.dispose()
  })

  it('merges two matching pieces into the next tier and awards score', async () => {
    const { app, clock } = await makeHeadlessApp(MODES.classic.gravity)
    const game = createBoingBoxGame(app, { mode: 'classic', pack: 'animals', random: () => 0 })
    await app.start()

    game.spawnPiece(0, 0, -2.5)
    game.spawnPiece(0, 0.25, -2.5)
    stepFrames(app, clock, 30)

    const snap = game.getSnapshot()
    expect(snap.merges).toBe(1)
    expect(snap.pieceCount).toBe(1)
    expect(snap.score).toBe(PACKS.animals.tiers[1].score)
    expect(snap.highestTier).toBe(1)
    game.dispose()
    app.dispose()
  })

  it('rescues overflow in Little mode instead of ending the game', async () => {
    const { app, clock } = await makeHeadlessApp(0)
    const game = createBoingBoxGame(app, { mode: 'little', pack: 'animals', random: () => 0 })
    await app.start()

    game.spawnPiece(1, -0.5, OVERFLOW_Y + 0.5)
    game.spawnPiece(2, 0.5, OVERFLOW_Y + 0.7)
    stepFrames(app, clock, 260)

    const snap = game.getSnapshot()
    expect(snap.gameOver).toBe(false)
    expect(snap.rescues).toBeGreaterThanOrEqual(1)
    expect(snap.pieceCount).toBe(0)
    game.dispose()
    app.dispose()
  })

  it('ends Classic mode after overflow timeout and triggers onFinishRun via bindBoingBoxStage', async () => {
    const { app, clock } = await makeHeadlessApp(0)
    const onFinishRun = vi.fn()
    let activeController = null
    const cleanup = bindBoingBoxStage(app, {
      mode: 'classic',
      pack: 'fruit',
      onChange: () => undefined,
      onFinishRun,
      setController: c => {
        activeController = c
      },
    })
    await app.start()

    const game = activeController!
    game.spawnPiece(0, 0, OVERFLOW_Y + 0.6)
    stepFrames(app, clock, 280)

    expect(game.getSnapshot().gameOver).toBe(true)
    expect(onFinishRun).toHaveBeenCalledTimes(1)
    cleanup()
    app.dispose()
  })

  it('allows free-pick tier selection in Toybox mode and never fails', async () => {
    const { app, clock } = await makeHeadlessApp(0)
    const game = createBoingBoxGame(app, { mode: 'toybox', pack: 'animals', random: () => 0 })
    await app.start()

    game.setChosenTier(4)
    expect(game.getSnapshot().currentTier).toBe(4)
    game.spawnPiece(4, 0, OVERFLOW_Y + 0.5)
    stepFrames(app, clock, 200)
    expect(game.getSnapshot().gameOver).toBe(false)
    game.dispose()
    app.dispose()
  })

  it('covers etch sprite/sound hooks, top-tier merge, tapAt, pair glow, overflow reset, and storage best score', async () => {
    const storage = new MemoryStorageBackend()
    const { app, clock } = await makeHeadlessApp(0, { storage, withEtch: true, isMuted: () => true })
    await app.storage.namespace('boing-box').set('best-classic-animals', 40)
    const game = createBoingBoxGame(app, { mode: 'classic', pack: 'animals', random: () => 0 })
    await app.start()
    await new Promise(resolve => setTimeout(resolve, 10))

    // Non-matching overflow rises and then clears before timeout.
    const piece = game.spawnPiece(0, 0, OVERFLOW_Y + 0.5)
    stepFrames(app, clock, 120)
    expect(game.getSnapshot().overflowProgress).toBeGreaterThan(0)
    piece.destroy()
    stepFrames(app, clock, 5)
    expect(game.getSnapshot().overflowProgress).toBe(0)

    // Best score loaded from storage; merging below best keeps it, top-tier merge updates it.
    expect(game.getSnapshot().bestScore).toBe(40)
    const beforeTier = game.getSnapshot().currentTier
    game.setChosenTier(2)
    expect(game.getSnapshot().currentTier).toBe(beforeTier)
    game.spawnPiece(0, -1, -2.5)
    game.spawnPiece(0, -0.8, -2.5)
    stepFrames(app, clock, 20)
    expect(game.getSnapshot().bestScore).toBe(40)

    const top = game.maxTierCount - 1
    game.spawnPiece(top, 0.5, -2.5)
    game.spawnPiece(top, 0.7, -2.5)
    stepFrames(app, clock, 20)
    expect(game.getSnapshot().merges).toBe(2)
    expect(game.getSnapshot().score).toBe(PACKS.animals.tiers[1]!.score + PACKS.animals.tiers[top]!.score * 2)
    expect(game.getSnapshot().bestScore).toBe(game.getSnapshot().score)

    // Null collision other is ignored safely.
    const alive = game.spawnPiece(0, 0, -1)
    alive.getComponent(DropPiece)!.onCollisionEnter({ other: null } as Parameters<DropPiece['onCollisionEnter']>[0])

    // Destroyed pieces are skipped in merge queue, shakeBox, and reset.
    const doomed = game.spawnPiece(0, 2, -1)
    doomed.destroy()
    game.queueMerge(doomed, alive, 0)
    stepFrames(app, clock, 1)
    const doomed2 = game.spawnPiece(0, 2, -1)
    doomed2.destroy()
    game.shakeBox()
    game.reset()

    // tapAt returns false when twoD.pickAt hits nothing or a non-piece entity, and true for a piece.
    const spawned = game.spawnPiece(0, 0, -1)
    expect(game.tapAt(0, 0)).toBe(false)
    const origPick = app.twoD.pickAt.bind(app.twoD)
    vi.spyOn(app.twoD, 'pickAt')
      .mockReturnValueOnce({ entity: app.world.createEntity('other') } as ReturnType<typeof origPick>)
      .mockReturnValueOnce({ entity: spawned } as ReturnType<typeof origPick>)
    expect(game.tapAt(0, 0)).toBe(false)
    expect(game.tapAt(0, 0)).toBe(true)

    // Classic bindBoingBoxStage without onFinishRun handles game over without crashing.
    const noCb = await makeHeadlessApp(0)
    let noCbCtrl: ReturnType<typeof createBoingBoxGame> | null = null
    const classicCleanup = bindBoingBoxStage(noCb.app, {
      mode: 'classic',
      pack: 'animals',
      onChange: () => undefined,
      setController: c => {
        noCbCtrl = c
      },
    })
    await noCb.app.start()
    noCbCtrl!.spawnPiece(0, 0, OVERFLOW_Y + 0.6)
    stepFrames(noCb.app, noCb.clock, 280)
    expect(noCbCtrl!.getSnapshot().gameOver).toBe(true)
    classicCleanup()
    noCb.app.dispose()

    // Non-leaderboard bindBoingBoxStage skips onFinishRun.
    const onFinish = vi.fn()
    const littleCleanup = bindBoingBoxStage(app, {
      mode: 'little',
      pack: 'animals',
      onChange: () => undefined,
      onFinishRun: onFinish,
      setController: () => undefined,
    })
    littleCleanup()
    expect(onFinish).not.toHaveBeenCalled()

    // Non-matching pieces in Little mode disable pair glow when tier differs.
    const nonMatching = game.spawnPiece(2, 1.5, -1)
    stepFrames(app, clock, 2)
    expect(nonMatching.isDestroyed).toBe(false)

    // Calling drop/shake/tick after dispose is a safe no-op.
    game.dispose()
    expect(game.drop()).toBeNull()
    game.shakeBox()
    game.tick(0.016)
    app.dispose()

    // Storage failures are tolerated silently.
    const brokenStorage: StorageBackend = {
      name: 'broken',
      get: () => Promise.reject(new Error('offline')),
      set: () => Promise.reject(new Error('offline')),
      delete: () => Promise.reject(new Error('offline')),
      keys: () => Promise.reject(new Error('offline')),
      clear: () => Promise.reject(new Error('offline')),
    }
    const broken = await makeHeadlessApp(0, { storage: brokenStorage })
    const brokenGame = createBoingBoxGame(broken.app, { mode: 'classic', pack: 'animals', random: () => 0 })
    await broken.app.start()
    brokenGame.spawnPiece(0, 0, -2)
    brokenGame.spawnPiece(0, 0.2, -2)
    stepFrames(broken.app, broken.clock, 20)
    brokenGame.dispose()
    broken.app.dispose()
  })
})
