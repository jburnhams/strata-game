import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Camera, Light, MeshRenderer, PostProcessStack, type RenderTexture, TextureAsset } from '@ignifx/core'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { http, HttpResponse } from 'msw'
import { createBackdrop, openBlockScene, openPuffs, openRoom, type Room, type View } from '../../src/engine'
import { roomRendering } from '../../src/engine/room'
import { fakePen, openPhysicsApp, picture } from '../utils/room'
import { server } from '../utils/server'

const NEAR: View = { from: [0, 1, -4], at: [0, 1, 0], fov: 40 }
const FAR: View = { from: [0, 3, -8], at: [0, 1, 0], fov: 60 }

let app: Awaited<ReturnType<typeof openPhysicsApp>>
async function open(onFrame: (dt: number) => void = () => undefined): Promise<Room> {
  app = await openPhysicsApp()
  const room = openRoom(app.app, onFrame, { view: NEAR })
  await app.app.start()
  room.solid([0, -0.1, 0], [10, 0.2, 10])
  return room
}
const eye = (room: Room) => {
  const { x, y, z } = room.camera.transform.position
  return [x, y, z].map(n => Math.round(n * 1000) / 1000)
}

afterEach(() => {
  app.app.dispose()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('loose things', () => {
  it('fall, land with a bang, can be pushed before they are solid, and go back', async () => {
    const room = await open()
    const onLand = vi.fn()
    const box = room.loose({ at: [0, 2, 0], shape: 'box', size: [0.4, 0.4, 0.4], mass: 1, onLand })
    const ball = room.loose({ at: [2, 0, 0], turn: 90, shape: 'ball', size: [0.4, 0.4, 0.4], mass: 1, bounce: 0.9 })
    const post = room.loose({ at: [-2, 0, 0], shape: 'post', size: [0.2, 0.6, 0.2], mass: 1 })
    const gone = room.loose({ at: [-3, 0, 0], shape: 'box', size: [0.2, 0.2, 0.2], mass: 1 })
    ball.push([0, 5, 0], [0, 3, 0]) // at once, before the world knows of it
    gone.push([0, 5, 0])
    gone.block.entity.destroy()
    app.step(0.3)
    expect(ball.where()[1]).toBeGreaterThan(0.5)
    expect(ball.speed()).toBeGreaterThan(1)
    app.step(1.2)
    expect(onLand.mock.calls[0]![0]).toBeGreaterThan(5) // two metres down
    expect(onLand.mock.calls.length).toBeLessThan(6)
    expect(box.where()[1]).toBeCloseTo(0, 1)
    post.push([2, 0, 0])
    app.step(0.5)
    expect(post.where()[0]).toBeGreaterThan(-1.9)
    app.step(3) // until they lie still
    for (const one of [box, ball, post]) one.tidy()
    app.step(0.1)
    expect(post.where()[0]).toBeCloseTo(-2, 1)
    expect(box.where()[1]).toBeGreaterThan(1.8)
  })

  it('float when there is no weight, and slow down with time', async () => {
    const room = await open()
    const box = room.loose({ at: [0, 1, 0], shape: 'box', size: [0.2, 0.2, 0.2], mass: 1 })
    room.gravity(1)
    app.step(1)
    expect(box.where()[1]).toBeGreaterThan(1.2)
    room.pace(0.5)
    expect(app.app.time.timeScale).toBe(0.5)
  })
})

describe('the camera', () => {
  it('slides to a view, turns back halfway without a jump, and cuts', async () => {
    const room = await open()
    room.look(FAR, 1)
    app.step(0.5)
    expect(eye(room)[1]).toBeCloseTo(2, 1)
    expect(room.camera.getComponent(Camera)!.fov).toBeCloseTo(50, 0)
    room.look(NEAR, 1)
    app.step(1 / 60)
    expect(eye(room)[1]).toBeCloseTo(2, 1)
    app.step(1.1)
    expect(eye(room)).toEqual([0, 1, -4])
    room.look(FAR)
    expect(eye(room)).toEqual([0, 3, -8])
  })

  it('shakes and dies away, and tips and comes level', async () => {
    const room = await open()
    room.shake(0.2)
    room.shake(0.1) // a small one does not calm a big one
    app.step(0.05)
    expect(eye(room)).not.toEqual([0, 1, -4])
    room.sway(10)
    app.step(3)
    expect(room.camera.transform.localRotation.z).toBeCloseTo(Math.sin((5 * Math.PI) / 180), 3)
    room.sway(0)
    app.step(0.1)
    expect(eye(room)).toEqual([0, 1, -4])
    expect(room.camera.transform.localRotation.z).toBeCloseTo(0)
  })

  it('keeps still for somebody who has asked for less movement', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const room = await open()
    room.look(FAR, 1)
    room.shake(1)
    room.sway(20)
    app.step(0.1)
    expect(eye(room)).toEqual([0, 3, -8])
    expect(room.camera.transform.localRotation.z).toBeCloseTo(0)
  })
})

// Each photograph is three films, blurred in JavaScript, which is slow with coverage on a busy runner.
describe('what is far off', { timeout: 60_000 }, () => {
  const SHARP: View = { ...NEAR, sharpTo: 5 }
  /** Has photographs come out grey, with one white dot in the middle. */
  const film = () => {
    const [width, height] = [480, 270]
    const data = new Uint8Array(width * height * 4).fill(100)
    data.fill(255, (135 * width + 240) * 4, (135 * width + 241) * 4)
    const dispose = vi.fn()
    const read = vi.fn(() => Promise.resolve({ width, height, data }))
    const { renderer } = app.app
    const made = vi.spyOn(renderer, 'createRenderTexture').mockReturnValue({ readPixels: read, dispose } as unknown as RenderTexture)
    const shot = vi.spyOn(renderer, 'renderToTexture').mockResolvedValue()
    return { shot, read, dispose, made }
  }
  const step = async (seconds: number) => {
    for (let i = 0; i < seconds * 60; i += 1) {
      app.step(1 / 60)
      await new Promise(resolve => setTimeout(resolve))
    }
  }
  const hanging = (room: Room) => room.camera.children[0]!.children[0]!
  /** How far away the blurred picture is hung, if it is to be seen at all. */
  const hung = (room: Room) => hanging(room).getComponent(MeshRenderer) !== null && hanging(room).transform.localPosition.z

  it('is photographed, blurred, and hung behind what is near until the view changes', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 16 })
    const room = await open()
    picture(app.app, 800, 400)
    const { shot, dispose, made } = film()
    await step(0.3)
    expect(shot).not.toHaveBeenCalled() // this view is sharp all through
    room.look(SHARP, 0.5)
    await step(0.3)
    expect(shot).not.toHaveBeenCalled() // it is still on its way
    await step(1)
    expect(shot.mock.calls.length).toBeGreaterThan(3)
    expect(shot.mock.calls[0]![0].near).toBeCloseTo(5.02) // it sees nothing near
    expect(hung(room)).toBe(5)
    const { x, y } = hanging(room).transform.localScale
    expect(x / -y).toBeCloseTo(480 / 270)
    picture(app.app, 400, 400) // the window changes shape
    await step(0.3)
    expect(-hanging(room).transform.localScale.y).toBeLessThan(-y) // and there is no more to reach at the sides
    room.look(FAR)
    await step(0.1)
    expect(hung(room)).toBe(-1)
    room.look({ ...SHARP })
    await step(0.3)
    expect(hung(room)).toBe(5)
    expect(made).toHaveBeenCalledTimes(3) // one film for each depth, kept
    expect(dispose).not.toHaveBeenCalled()
  })

  it('works over a plain block scene too, and puts the camera back to seeing as far as it did', async () => {
    app = await openPhysicsApp()
    let sharp: number | undefined
    const scene = openBlockScene(app.app, dt => backdrop.tick(dt, sharp), {
      camera: { position: NEAR.from, lookAt: NEAR.at, fov: NEAR.fov },
    })
    const backdrop = createBackdrop(app.app, scene)
    await app.app.start()
    picture(app.app, 800, 400)
    const { shot } = film()
    const camera = scene.camera.getComponent(Camera)!
    const { far } = camera
    await step(0.3)
    expect(shot).not.toHaveBeenCalled() // nothing is said to be far off
    sharp = 5
    await step(1)
    expect(camera.far).toBeCloseTo(5.01) // nothing is drawn behind the photograph
    sharp = undefined
    backdrop.clear()
    expect(camera.far).toBe(far)
  })

  it('takes each depth at the same moment, further back each time, and again when a pane of glass goes', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 16 })
    const room = await open()
    picture(app.app, 800, 400)
    const { shot, read } = film()
    const remove = room.pane([0, 0, 0], 1.5, 2)
    room.look(SHARP)
    await step(0.05)
    expect(shot.mock.calls.map(([lens]) => lens.near)).toEqual([expect.closeTo(5.02), expect.closeTo(5.52), expect.closeTo(6.42)])
    expect(read).toHaveBeenCalledTimes(3)
    await step(1)
    shot.mockClear()
    remove()
    await step(0.5)
    expect(shot).toHaveBeenCalled() // so that what was behind it is straight again
  })

  it('hangs a photograph that is bent where a pane of glass stands before it', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 16 })
    const hungFirst = vi.spyOn(TextureAsset, 'fromPixels')
    /** The first photograph hung of a picture that gets lighter from left to right. */
    const hangs = async (pane: boolean) => {
      const room = await open()
      picture(app.app, 800, 400)
      const { read } = film()
      const data = Uint8Array.from({ length: 480 * 270 * 4 }, (_, i) => 1 + ((Math.floor(i / 4) % 480) >> 1))
      read.mockResolvedValue({ width: 480, height: 270, data })
      if (pane) room.pane([0, 0, 0], 1.5, 2)
      hungFirst.mockClear()
      room.look(SHARP)
      await step(0.3)
      return hungFirst.mock.calls.at(-1)![2] as Uint8Array
    }
    const straight = await hangs(false)
    app.app.dispose()
    const bentOne = await hangs(true)
    const changed = Array.from(straight).flatMap((byte, i) => (byte === bentOne[i] ? [] : [Math.floor(i / 4) % 480]))
    expect(changed.length).toBeGreaterThan(100)
    expect(Math.min(...changed)).toBeGreaterThan(120) // and only about the middle, where the pane is
    expect(Math.max(...changed)).toBeLessThan(360)
  })

  it('is not drawn at all once its photograph hangs there, and is taken again only when something there has changed', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 16 })
    const room = await open()
    const lens = room.camera.getComponent(Camera)!
    const lamp = room.lamp({ at: [0, 2, 0], colour: '#ffffff', strength: 1 })
    const thing = room.loose({ at: [0, 0, 3], shape: 'box', size: [0.4, 0.4, 0.4], mass: 1 })
    await step(1) // until it lies still
    picture(app.app, 800, 400)
    const { shot } = film()
    room.look(SHARP)
    expect(lens.far).toBe(200)
    /** How many more photographs are taken in the next half second. */
    const more = async () => {
      shot.mockClear()
      await step(0.5)
      return shot.mock.calls.length
    }
    await step(1)
    expect(lens.far).toBeCloseTo(5.01)
    expect(await more()).toBe(0)
    lamp.shine(1.01) // a flicker
    expect(await more()).toBe(0)
    lamp.shine(0.5)
    expect(await more()).toBe(6)
    thing.push([0, 4, 0])
    expect(await more()).toBeGreaterThan(6)
    await step(1.5)
    expect(await more()).toBe(0)
    lamp.remove()
    expect(await more()).toBeGreaterThan(0)
    fakePen()
    const board = room.board([1, 1], [8, 8], on => on.fillText('one', 0, 0)) // something new
    expect(await more()).toBe(6)
    board.redraw()
    expect(await more()).toBe(6)
    room.look(FAR)
    expect(lens.far).toBe(200)
  }) // some five hundred pictures and twenty photographs, one by one

  it('is taken out of the picture and its shadows while nothing there stirs', async () => {
    const room = await open()
    // There are no shapes to draw without a graphics card, so these stand for them: a metre and a half each way, turned a quarter.
    const at = (z: number, more: object = {}) => ({
      boundMin: [-1.5, -0.5, -0.5],
      boundMax: [1.5, 0.5, 0.5],
      worldMatrix: [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, z, 1],
      children: [],
      visible: true,
      ...more,
    })
    const things = [at(0), at(2), at(4), at(4, { skeleton: {} }), at(4, { boundMin: undefined })]
    app.app.lite.scene.meshes.push(...(things as unknown as typeof app.app.lite.scene.meshes))
    const seen = () => things.map(({ visible }) => visible)
    picture(app.app, 800, 400)
    film()
    room.look(SHARP) // five metres from an eye that is four in front of the middle
    await step(0.2)
    expect(seen()).toEqual([true, true, true, true, true])
    await step(1)
    expect(seen()).toEqual([true, true, false, true, true])
    room.group() // something new: it is all wanted for another photograph
    expect(seen()).toEqual([true, true, true, true, true])
    await step(1)
    expect(seen()).toEqual([true, true, false, true, true])
    room.look(FAR)
    expect(seen()).toEqual([true, true, true, true, true])
    app.app.lite.scene.meshes.length = 0 // the engine has nothing of theirs to throw away
  })

  it('stays sharp when the view changes before its photograph is ready', async () => {
    const room = await open()
    picture(app.app, 800, 400)
    const { read } = film()
    room.look(SHARP)
    await step(1)
    let develop!: (data: Uint8Array<ArrayBuffer>) => void
    read.mockReturnValueOnce(new Promise(resolve => (develop = data => resolve({ width: 480, height: 270, data }))))
    room.look({ ...SHARP })
    await step(0.2)
    room.look(FAR) // before the photograph is ready
    develop(new Uint8Array(480 * 270 * 4).fill(255))
    await step(0.1)
    expect(hung(room)).toBe(-1)
  })

  it('has another film tried when one comes out empty, but not for ever', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 16 })
    const room = await open()
    picture(app.app, 800, 400)
    const { shot, read, made, dispose } = film()
    read.mockResolvedValueOnce({ width: 480, height: 270, data: new Uint8Array(480 * 270 * 4) })
    room.look(SHARP)
    await step(0.5)
    expect(dispose).toHaveBeenCalledTimes(3)
    expect(made).toHaveBeenCalledTimes(6)
    expect(hung(room)).toBe(5)
    shot.mockClear()
    shot.mockRejectedValue(new Error('no pictures here'))
    room.look({ ...SHARP })
    await step(2)
    expect(shot).toHaveBeenCalledTimes(15) // five tries
    expect(hung(room)).toBe(-1)
  })
})

describe('the picture', () => {
  it('knows where things are in it, and what is under a finger', async () => {
    const room = await open()
    expect(room.shape()).toBeCloseTo(16 / 9)
    expect(room.onPicture(0, 1, 0)).toBeNull()
    expect(room.under(0.5, 0.5)).toBeNull()
    picture(app.app, 800, 400)
    expect(room.shape()).toBe(2)
    const box = room.loose({ at: [0, 0, 0], shape: 'box', size: [1, 2, 1], mass: 1 })
    app.step(0.1)
    picture(app.app, 1, 1) // as many pixels as an engine with no picture counts
    expect(room.onPicture(0, 1, 0)).toEqual([expect.closeTo(0.5, 2), expect.closeTo(0.5, 2)])
    expect(room.onPicture(0, 1, -9)).toBeNull()
    expect(room.under(0.5, 0.5)).toBe(box)
    expect(room.under(0.02, 0.02)).toBeNull()
    room.solid([0, 1, -1.5], [4, 4, 0.1], true) // glass
    app.step(0.1)
    expect(room.under(0.5, 0.5)).toBe(box)
    room.solid([0, 1, -2], [4, 4, 0.1]) // a wall
    app.step(0.1)
    expect(room.under(0.5, 0.5)).toBeNull()
  })

  it('has lamps that shine and move, and boards that are drawn on', async () => {
    const pen = fakePen()
    const room = await open()
    const lamp = room.lamp({ at: [0, 2, 0], colour: '#ffffff', strength: 1, cone: { degrees: 60, towards: [0, 0, 0] } })
    lamp.shine(3)
    lamp.place(1, 2, 0)
    expect(app.app.world.findByName('lamp')!.transform.position.x).toBe(1)
    room.lamp({ at: [0, 2, 0], colour: '#ff0000', strength: 1 })
    // A cone casts shadows unless told not to.
    const spot = { at: [0, 2, 0] as const, colour: '#00ff00', strength: 1 }
    room.lamp({ ...spot, cone: { degrees: 60, towards: [0, 0, 0], shadows: false } })
    const cast = app.app.world.findAllByName('lamp').map(one => one.getComponent(Light)!.shadows.enabled)
    expect(cast).toEqual([true, false, false]) // the first cone, the one that shines everywhere, the one told not to
    let says = 'one'
    const board = room.board([1, 1], [8, 8], on => on.fillText(says, 0, 0))
    says = 'two'
    board.redraw()
    expect(pen.wrote).toEqual(['one', 'two'])
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    room.board([1, 1], [8, 8], on => on.fillText('three', 0, 0)).redraw() // a device with no canvas to draw on
    expect(pen.wrote).toHaveLength(2)

    // skyDome, unlit/shadow-toggle blocks, lookAt, and groundColour updates.
    const domePen = fakePen()
    let skyText = 'day'
    const dome = room.skyDome(120, [32, 16], on => on.fillText(skyText, 0, 0))
    skyText = 'night'
    dome.redraw()
    expect(domePen.wrote).toEqual(['day', 'night'])
    const unlit = room.add('box', { colour: '#ffaa44', unlit: true, castShadows: false, receiveShadows: false })
    unlit.lookAt(0, 1, 5)
    room.setSun({ at: [0, 20, 0], intensity: 0, colour: '#ffffff', groundColour: '#080c18' })
  })

  it('is painted when the paint has come, and does without when it has not', async () => {
    const paint = readFileSync(join(import.meta.dirname, '../../src/engine/paint.post.wgsl'), 'utf8')
    server.use(http.get('*/paint.post.wgsl', () => HttpResponse.text(paint)))
    const room = await open()
    await vi.waitFor(() => expect(room.camera.getComponent(PostProcessStack)?.bloom.enabled).toBe(true))
  })

  it('has its evening look at dusk, and is drawn finer for it unless the device is weak', async () => {
    const dusk = readFileSync(join(import.meta.dirname, '../../src/engine/dusk.post.wgsl'), 'utf8')
    server.use(http.get('*/dusk.post.wgsl', () => HttpResponse.text(dusk)))
    app = await openPhysicsApp()
    const room = openRoom(app.app, () => undefined, { view: NEAR, finish: 'dusk' })
    await app.app.start()
    await vi.waitFor(() => expect(room.camera.getComponent(PostProcessStack)?.bloom.kernel).toBe(64))
    expect(room.camera.getComponent(PostProcessStack)!.custom).toHaveLength(1)
    vi.stubGlobal('navigator', { hardwareConcurrency: 8 })
    expect(roomRendering({ finish: 'dusk' }).maxDevicePixelRatio).toBe(2)
    expect(roomRendering({}).maxDevicePixelRatio).toBe(1.5)
    vi.stubGlobal('navigator', { hardwareConcurrency: 2 })
    expect(roomRendering({ finish: 'dusk' }).maxDevicePixelRatio).toBe(1.5)
    vi.unstubAllGlobals()
  })

  it('passes sun direction, warmth, and night uniforms to the luminous finish', async () => {
    const luminous = readFileSync(join(import.meta.dirname, '../../src/engine/luminous.post.wgsl'), 'utf8')
    server.use(http.get('*/luminous.post.wgsl', () => HttpResponse.text(luminous)))
    app = await openPhysicsApp()
    const room = openRoom(app.app, () => undefined, { view: NEAR, finish: 'luminous' })
    await app.app.start()
    await vi.waitFor(() => expect(room.camera.getComponent(PostProcessStack)?.bloom.kernel).toBe(88))
    const stack = room.camera.getComponent(PostProcessStack)!
    const values = () => stack.custom[0]!.values as Record<string, number>

    // `towards: null` hides the sun glow.
    room.finishLight({ towards: null, warmth: 0, night: 1 })
    app.step(1 / 60)
    expect(values().sunSeen).toBe(0)
    expect(values().night).toBe(1)

    // Stepping again with the same values skips redundant updates.
    const sameRef = stack.custom[0]!.values
    app.step(1 / 60)
    expect(stack.custom[0]!.values).toBe(sameRef)

    // Behind the camera (`ahead <= 0.02`) also hides the sun glow.
    room.finishLight({ towards: [0, 0, -1], warmth: 0.2, night: 0 })
    app.step(1 / 60)
    expect(values().sunSeen).toBe(0)

    // Straight ahead without a surface uses the default 16:9 aspect ratio.
    room.finishLight({ towards: [0, 0, 1], warmth: 0.8, night: 0 })
    app.step(1 / 60)
    expect(values().sunSeen).toBe(1)
    expect(values().sunX).toBeCloseTo(0.5, 2)
    expect(values().sunY).toBeCloseTo(0.5, 2)
    expect(values().warmth).toBeCloseTo(0.8, 2)

    // With an explicit 800x400 (aspect=2) surface, verify exact projected coordinates.
    picture(app.app, 800, 400)
    room.finishLight({ towards: [0.15, 0.1, 0.98], warmth: 0.5, night: 0 })
    app.step(1 / 60)
    const half = Math.tan((40 * Math.PI) / 360)
    expect(values().sunX).toBeCloseTo(0.5 + 0.15 / 0.98 / (2 * half * 2), 4)
    expect(values().sunY).toBeCloseTo(0.5 - 0.1 / 0.98 / (2 * half), 4)

    // Camera roll via sway tilts the camera basis so the glow moves off the midline.
    room.finishLight({ towards: [0.25, 0, 0.968], warmth: 0.5, night: 0 })
    room.sway(45)
    app.step(1 / 60)
    const rolledRight = room.camera.transform.right
    const rolledUp = room.camera.transform.up
    const rolledFwd = room.camera.transform.forward
    const rolledAhead = 0.25 * rolledFwd.x + 0.968 * rolledFwd.z
    expect(values().sunY).toBeCloseTo(0.5 - (0.25 * rolledUp.x + 0.968 * rolledUp.z) / rolledAhead / (2 * half), 4)
    expect(Math.abs(values().sunY - 0.5)).toBeGreaterThan(0.1)
    expect(values().sunX).toBeCloseTo(0.5 + (0.25 * rolledRight.x + 0.968 * rolledRight.z) / rolledAhead / (2 * half * 2), 4)
    room.sway(0)
    app.step(1 / 60)

    // Camera transitions update the finish projection on the SAME frame (no 1-frame lag).
    room.finishLight({ towards: [0.25, 0, 0.968], warmth: 0.5, night: 0 })
    app.step(1 / 60)
    const beforeTransition = values().sunX
    room.look({ from: [0, 1, -4], at: [0, 1, 0], fov: 80 }, 1 / 60)
    app.step(1 / 60)
    const halfWide = Math.tan((80 * Math.PI) / 360)
    expect(values().sunX).toBeCloseTo(0.5 + 0.25 / 0.968 / (2 * halfWide * 2), 4)
    expect(values().sunX).not.toBeCloseTo(beforeTransition, 2)
  })

  it('is not painted when the room has gone before the paint came', async () => {
    app = await openPhysicsApp()
    let come!: (shader: object) => void
    vi.spyOn(app.app.assets, 'loadAsync').mockReturnValue(new Promise(done => (come = done)) as never)
    const room = openRoom(app.app, () => undefined, { view: NEAR })
    await app.app.start()
    const add = vi.spyOn(room.camera, 'addComponent')
    room.camera.destroy()
    app.step(1 / 60)
    come({})
    await Promise.resolve()
    await Promise.resolve()
    expect(room.camera.isDestroyed).toBe(true)
    expect(add).not.toHaveBeenCalled()
  })
})

describe('puffs', () => {
  it('fly out, shrink away, and are used again', async () => {
    const room = await open()
    const puffs = openPuffs(room)
    const balls = () => app.app.world.findAllByName('ball')
    puffs.burst({ at: [0, 1, 0], colour: '#ffffff', count: 6, speed: 1, size: 0.2 })
    puffs.step(1 / 60)
    expect(balls()).toHaveLength(6)
    for (let i = 0; i < 90; i += 1) puffs.step(1 / 60)
    puffs.burst({ at: [0, 1, 0], colour: '#ffffff', count: 6, speed: 1, size: 0.2 })
    expect(balls()).toHaveLength(6)
  })

  it('are never more than a picture can bear, whatever colours came before', async () => {
    const room = await open()
    const puffs = openPuffs(room)
    const some = (colour: string, count: number) => puffs.burst({ at: [0, 1, 0], colour, count, speed: 1, size: 0.2, seconds: 0.5 })
    const balls = () => app.app.world.findAllByName('ball').length
    some('#ffffff', 100)
    some('#ff0000', 100)
    expect(balls()).toBe(140)
    for (let i = 0; i < 60; i += 1) puffs.step(1 / 60)
    some('#00ff00', 30) // other colours' blobs give way
    app.step(1 / 60)
    expect(balls()).toBe(140)
  })
})
