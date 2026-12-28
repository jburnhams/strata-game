import type { App } from '@ignifx/core'

// A screen that shows 120 pictures a second asks for 120, and games like these look the same at 60 for half the work.

/** The least time between two pictures, in milliseconds. A 60, 75 or 90 Hz screen gets each of its own; a 120 Hz one every other. */
const LEAST = 11

type Loop = { _renderFn?: ((now: number) => void) | null; _animFrameId?: number }

/** Has the engine leave out the pictures that come sooner than anyone needs them, and do `before` ahead of each of the others,
 * which is also ahead of a change of the picture's size. To be called each frame: starting the engine
 * again, as after another tab, makes its loop anew. The engine has no setting for this, and without its loop nothing is changed. */
export function unhurried(app: App, before: () => void = () => undefined): () => void {
  let ours: Loop['_renderFn'] = null
  return () => {
    const loop = app.lite.engine as Loop | null
    const draw = loop?._renderFn
    if (!loop || !draw || draw === ours) return
    let last = Number.NEGATIVE_INFINITY
    ours = now => {
      if (now - last < LEAST) {
        loop._animFrameId = requestAnimationFrame(ours!)
        return
      }
      last = now
      before()
      draw(now) // which asks for the next itself
    }
    loop._renderFn = ours
  }
}
