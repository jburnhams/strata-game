import { logClientEvent } from 'strata-react'

// A graphics fault leaves the picture black and throws nothing: WebGPU tells only the device. So every device the
// engine opens is listened to here, and what it says goes to the site's collector with the window's size.

/** A device given up on purpose, as when a game is left, is not a fault. */
const ON_PURPOSE = 'destroyed'

/** The window's size in words, as the collector replaces every digit of a message with `#`. */
export function screenSize(width = globalThis.innerWidth ?? 0, ratio = globalThis.devicePixelRatio ?? 1): string {
  const across = width * ratio
  return across >= 3600 ? 'a four-K window' : across >= 2400 ? 'a wide window' : 'an ordinary window'
}

const listened = new WeakSet<object>()

export function reportGpuFaults(adapter = globalThis.GPUAdapter?.prototype, log: typeof logClientEvent = logClientEvent): void {
  if (!adapter || listened.has(adapter)) return
  listened.add(adapter)
  // Called on the adapter it was asked of, below.
  // eslint-disable-next-line typescript/unbound-method
  const request = adapter.requestDevice
  const said = (what: string) => log('error', `WebGPU ${what} in ${screenSize()}`)
  adapter.requestDevice = async function (this: GPUAdapter, descriptor?: GPUDeviceDescriptor) {
    let device: GPUDevice
    try {
      device = await request.call(this, descriptor)
    } catch (error) {
      said(`device refused: ${(error instanceof Error ? error.message : String(error)).slice(0, 300)}`)
      throw error
    }
    // The same fault comes with every picture, so only the first few of a device are sent.
    let left = 3
    device.addEventListener('uncapturederror', event => {
      if (left-- > 0) said(`error: ${(event as GPUUncapturedErrorEvent).error.message.slice(0, 300)}`)
    })
    void device.lost.then(info => {
      if (info.reason !== ON_PURPOSE) said(`device lost: ${info.message.slice(0, 300)}`)
    })
    return device
  }
}
