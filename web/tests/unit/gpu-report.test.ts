import { describe, expect, it, vi } from 'vitest'
import { reportGpuFaults, screenSize } from '../../src/engine/gpu-report'

const device = (reason: string) => Object.assign(new EventTarget(), { lost: Promise.resolve({ reason, message: 'gone' }) })
const open = async (made: ReturnType<typeof device>) => {
  const log = vi.fn()
  const adapter = { requestDevice: async () => made }
  reportGpuFaults(adapter as unknown as GPUAdapter, log)
  await adapter.requestDevice()
  await Promise.resolve()
  return log
}

describe('reportGpuFaults', () => {
  it('sends the first three faults of a device', async () => {
    const made = device('destroyed')
    const log = await open(made)
    for (let i = 0; i < 5; i += 1) made.dispatchEvent(Object.assign(new Event('uncapturederror'), { error: { message: 'out of memory' } }))
    expect(log).toHaveBeenCalledTimes(3)
    expect(log.mock.calls[0]![1]).toContain('out of memory')
  })

  it('sends a device lost, but not one given up on purpose', async () => {
    expect(await open(device('unknown'))).toHaveBeenCalledTimes(1)
    expect(await open(device('destroyed'))).not.toHaveBeenCalled()
  })
})

it('names the window size without digits', () => {
  expect([screenSize(3840, 1), screenSize(2560, 1), screenSize(1280, 1)]).toEqual([
    'a four-K window',
    'a wide window',
    'an ordinary window',
  ])
  expect(screenSize()).toBe('an ordinary window')
})

it('does nothing without WebGPU, and listens to an adapter once', async () => {
  expect(() => reportGpuFaults(undefined)).not.toThrow()
  const log = vi.fn()
  const adapter = { requestDevice: () => Promise.reject(new Error('no memory')) }
  reportGpuFaults(adapter as unknown as GPUAdapter, log)
  reportGpuFaults(adapter as unknown as GPUAdapter, log)
  await expect(adapter.requestDevice()).rejects.toThrow('no memory')
  expect(log).toHaveBeenCalledTimes(1)
  expect(log.mock.calls[0]![1]).toContain('device refused: no memory')
  const other = { requestDevice: () => Promise.reject('nope') }
  reportGpuFaults(other as unknown as GPUAdapter, log)
  await expect(other.requestDevice()).rejects.toBe('nope')
})
