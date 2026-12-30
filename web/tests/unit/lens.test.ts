import type { App } from '@ignifx/core'
import * as lite from '@babylonjs/lite'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { openLens } from '../../src/engine/lens'

// The passes need a graphics card, so Lite is stood in for: what is checked is when they are added and what they are told.
vi.mock('@babylonjs/lite', () => ({
  GeometryTextureType: { VIEW_DEPTH: 1 },
  addTask: vi.fn(),
  buildFrameGraphTask: vi.fn(),
  getFrameGraph: vi.fn(),
  createGeometryRendererTask: vi.fn(),
  createDepthOfFieldPostProcessTask: vi.fn(),
}))

const engine = { _device: {}, scRT: {} }
const app = (of: object | null) => ({ lite: { engine: of, scene: { camera: {} } } }) as unknown as App
const settle = () => new Promise(done => setTimeout(done))
const pass = { focusDistance: 0, updateUniforms: vi.fn() }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(lite.getFrameGraph).mockReturnValue({ _tasks: [{ name: 'ignifx:present', sourceTexture: {} }] } as never)
  vi.mocked(lite.createGeometryRendererTask).mockReturnValue({ _preload: () => Promise.resolve() } as never)
  vi.mocked(lite.createDepthOfFieldPostProcessTask).mockReturnValue(pass as never)
})

describe('the lens', () => {
  it('does nothing without a graphics card', () => {
    openLens(app(null), 2).focus(3)
    openLens(app({}), 2).focus(3)
    expect(lite.createGeometryRendererTask).not.toHaveBeenCalled()
  })

  it('adds its passes on the first frame after they have loaded, once, and follows the focus', async () => {
    const lens = openLens(app(engine), 2)
    lens.focus(3) // still loading
    expect(lite.addTask).not.toHaveBeenCalled()
    await settle()
    lens.focus(3)
    expect(lite.addTask).toHaveBeenCalledTimes(2)
    expect(vi.mocked(lite.createDepthOfFieldPostProcessTask).mock.calls[0]![0].focusDistance).toBe(3000)
    lens.focus(4)
    lens.focus(4)
    expect(pass.focusDistance).toBe(4000)
    expect(pass.updateUniforms).toHaveBeenCalledTimes(1)
    expect(lite.addTask).toHaveBeenCalledTimes(2)
  })

  it('stays out of a picture it cannot find, and copes with nothing to load', async () => {
    vi.mocked(lite.getFrameGraph).mockReturnValue({ _tasks: [] } as never)
    vi.mocked(lite.createGeometryRendererTask).mockReturnValue({} as never)
    const lens = openLens(app(engine), 2)
    await settle()
    lens.focus(2)
    expect(lite.addTask).not.toHaveBeenCalled()
  })

  it('leaves the picture sharp, and says so, when the distance pass will not load', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.mocked(lite.createGeometryRendererTask).mockReturnValue({ _preload: () => Promise.reject(new Error('no shader')) } as never)
    const lens = openLens(app(engine), 2)
    await settle()
    lens.focus(3)
    expect(lite.addTask).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith('The lens could not load', expect.any(Error))
    warn.mockRestore()
  })
})
