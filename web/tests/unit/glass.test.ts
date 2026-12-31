import { describe, expect, it, vi } from 'vite-plus/test'
import { createGlass } from '../../src/engine/glass'

// The shader runs only on a graphics card, so the card is stood in for: what is checked is what it is handed.
describe('a pane of glass', () => {
  it('draws the picture onto the target, told where the pane is and how far off things must be', () => {
    const pass = { setPipeline: vi.fn(), setBindGroup: vi.fn(), draw: vi.fn(), end: vi.fn() }
    const writeBuffer = vi.fn()
    const device = {
      createShaderModule: vi.fn(() => 'module'),
      createRenderPipeline: vi.fn(() => ({ getBindGroupLayout: () => 'layout' })),
      createBuffer: vi.fn(() => 'values'),
      createBindGroup: vi.fn(() => 'bound'),
      queue: { writeBuffer },
    }
    const texture = (name: string) => ({ createView: () => name }) as unknown as GPUTexture
    const beginRenderPass = vi.fn(() => pass)
    const glass = createGlass(device as unknown as GPUDevice, 'bgra8unorm')
    const [from, depth, to] = [texture('from'), texture('depth'), texture('to')]
    const pane = { left: 0.25, top: 0.25, right: 0.5, bottom: 0.75, beyond: 4 }
    const draw = (a = from, b = depth) => glass.draw({ beginRenderPass } as unknown as GPUCommandEncoder, a, b, to, pane)
    draw()
    expect(writeBuffer).toHaveBeenCalledWith('values', 0, new Float32Array([0.25, 0.25, 0.5, 0.75, 4, 0, 0, 0]))
    expect(beginRenderPass).toHaveBeenCalledWith({
      colorAttachments: [{ view: 'to', loadOp: 'clear', storeOp: 'store' }],
    })
    expect(pass.draw).toHaveBeenCalledWith(3)
    expect(pass.end).toHaveBeenCalled()
    draw()
    expect(device.createBindGroup).toHaveBeenCalledTimes(1)
    draw(texture('resized'))
    draw(texture('resized again'), texture('its depth'))
    draw(from, texture('other depth'))
    expect(device.createBindGroup).toHaveBeenCalledTimes(4)
    draw(from, texture('the distances alone made again'))
    expect(device.createBindGroup).toHaveBeenCalledTimes(5)
  })
})
