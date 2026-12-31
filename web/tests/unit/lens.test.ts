import type { App } from '@ignifx/core'
import * as lite from '@babylonjs/lite'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createGlass } from '../../src/engine/glass'
import { openLens } from '../../src/engine/lens'

// The passes need a graphics card, so Lite is stood in for: what is checked is where they are put and what they are told.
vi.mock('@babylonjs/lite', async importOriginal => ({
  GeometryTextureType: { VIEW_DEPTH: 1 },
  // Lite's own, as the order it leaves the passes in is what a finish depends on.
  addTaskBefore: vi.fn((await importOriginal<typeof import('@babylonjs/lite')>()).addTaskBefore),
  buildFrameGraphTask: vi.fn(),
  createRenderTarget: vi.fn(),
  getFrameGraph: vi.fn(),
  createGeometryRendererTask: vi.fn(),
  createDepthOfFieldPostProcessTask: vi.fn(),
}))

const copy = vi.fn()
const glaze = vi.fn()
vi.mock('../../src/engine/glass', () => ({ createGlass: vi.fn(() => ({ draw: glaze })) }))
const engine = { _device: {}, _currentEncoder: { copyTextureToTexture: copy } }
let graph: { _tasks: object[] }
const app = (of: object | null) => ({ lite: { engine: of, scene: { camera: {}, _frameGraph: graph } } }) as unknown as App
const settle = () => new Promise(done => setTimeout(done))
const dof = { focusDistance: 0, updateUniforms: vi.fn(), executionEnabled: true }
const picture = { _descriptor: { format: 'bgra8unorm', size: {} }, _colorTexture: 'picture' }
const present = { name: 'ignifx:present', sourceTexture: picture }
/** The passes put in before the engine's last step, in order. */
const added = () => vi.mocked(lite.addTaskBefore).mock.calls.map(([, task]) => task as lite.Task & { executionEnabled?: boolean })

beforeEach(() => {
  vi.clearAllMocks()
  graph = { _tasks: [{ name: 'scene' }, present] }
  vi.mocked(lite.getFrameGraph).mockReturnValue(graph as never)
  vi.mocked(lite.createRenderTarget).mockReturnValue({ _colorTexture: 'lensed', _width: 4, _height: 3 } as never)
  vi.mocked(lite.createGeometryRendererTask).mockReturnValue({
    name: 'depth',
    _preload: () => Promise.resolve(),
    geometryViewDepthTexture: { _colorTexture: 'far' },
  } as never)
  vi.mocked(lite.createDepthOfFieldPostProcessTask).mockReturnValue(Object.assign(dof, { name: 'blur' }) as never)
})

describe('the lens', () => {
  it('does nothing without a graphics card', () => {
    openLens(app(null), 2).focus(3)
    openLens(app({}), 2).focus(3)
    expect(lite.createGeometryRendererTask).not.toHaveBeenCalled()
  })

  it('puts its passes before the last step on the first frame after they load, and copies the result back', async () => {
    const lens = openLens(app(engine), 2)
    lens.focus(3) // still loading
    expect(lite.addTaskBefore).not.toHaveBeenCalled()
    await settle()
    lens.focus(3)
    lens.focus(3)
    expect(added()).toHaveLength(3)
    expect(vi.mocked(lite.addTaskBefore).mock.calls.every(([, , before]) => (before as unknown) === present)).toBe(true)
    expect(vi.mocked(lite.createDepthOfFieldPostProcessTask).mock.calls[0]![0].focusDistance).toBe(3000)
    const back = added()[2]!
    back.record()
    back.execute!()
    back.dispose()
    expect(copy).toHaveBeenCalledWith({ texture: 'lensed' }, { texture: 'picture' }, [4, 3])
  })

  it('draws through a pane of glass in place of copying, while there is one', async () => {
    const lens = openLens(app(engine), 2)
    await settle()
    lens.focus(2)
    const back = added()[2]!
    const pane = { left: 0.2, top: 0.3, right: 0.4, bottom: 0.7, beyond: 5 }
    lens.glass(pane)
    back.execute!()
    back.execute!()
    expect(createGlass).toHaveBeenCalledTimes(1)
    expect(glaze).toHaveBeenLastCalledWith(engine._currentEncoder, 'lensed', 'far', 'picture', pane)
    expect(copy).not.toHaveBeenCalled()
    lens.glass(null)
    back.execute!()
    expect(copy).toHaveBeenCalledTimes(1)
  })

  it('leaves its passes between the scene and the last step, so that a finish added at the end is done to them', async () => {
    const lens = openLens(app(engine), 2)
    await settle()
    lens.focus(2)
    graph._tasks.push({ name: 'a finish' })
    expect(graph._tasks.map(task => (task as { name?: string }).name)).toEqual([
      'scene',
      'depth',
      'blur',
      'strata:lens-back',
      'ignifx:present',
      'a finish',
    ])
  })

  it('follows the focus, and takes its passes out of the frame when all is to be sharp', async () => {
    const lens = openLens(app(engine), null)
    await settle()
    lens.focus(null) // adds them, out of the frame
    expect(added().map(task => task.executionEnabled)).toEqual([false, false, false])
    expect(vi.mocked(lite.createDepthOfFieldPostProcessTask).mock.calls[0]![0].focusDistance).toBe(1000)
    lens.focus(4)
    expect(added().map(task => task.executionEnabled)).toEqual([true, true, true])
    expect(dof.focusDistance).toBe(4000)
  })

  it('stays out of a picture it cannot find, and copes with nothing to load', async () => {
    graph._tasks.length = 0
    vi.mocked(lite.createGeometryRendererTask).mockReturnValue({} as never)
    const lens = openLens(app(engine), 2)
    await settle()
    lens.focus(2)
    expect(lite.addTaskBefore).not.toHaveBeenCalled()
  })

  it('leaves the picture sharp, and says so, when the distance pass will not load', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.mocked(lite.createGeometryRendererTask).mockReturnValue({
      name: 'depth',
      _preload: () => Promise.reject(new Error('no shader')),
    } as never)
    const lens = openLens(app(engine), 2)
    await settle()
    lens.focus(3)
    expect(lite.addTaskBefore).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith('The lens could not load', expect.any(Error))
    warn.mockRestore()
  })
})
