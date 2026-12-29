import { describe, expect, it, vi } from 'vitest'
import { reportGpuFaults } from '../../src/engine/gpu-report'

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
