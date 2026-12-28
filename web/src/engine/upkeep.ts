import type { App } from '@ignifx/core'

// Two things the engine leaves for us to see to before each picture. Both reach into parts of it that have no public name, and do
// nothing where those are missing. The tests run the first on the engine's own scene, so an update that moves its list fails there.

type Task = { executionEnabled?: boolean; dispose: () => void }
type Drawn = { _recordedVersion?: number }
type Generator = { _renderShadowMap?: (engine: unknown, state: Drawn) => number }
type Inside = { _frameGraph?: { _tasks: Task[] }; lights?: { shadowGenerator?: Generator | null }[] }

/** Has the engine's scene looked after. What comes back is to be called before each picture is drawn.
 *
 * What is painted over the picture is made anew when the window changes size, and the engine keeps the old in its list. It would
 * be set up again at the next change, when what it is made of has been thrown away, and the picture would stop for good. So what
 * has been thrown away is taken off the list.
 *
 * Shadows are drawn again whenever anything that throws one moves, which is nearly always, and each lamp's takes as many draws as
 * the picture. The lamps take turns, a half of them each picture: nobody sees a shadow that is a sixtieth of a second late. Only
 * a map that has just been made anew is not kept waiting, as there is nothing on it. */
export function upkeep(app: App): () => void {
  const known = new WeakSet<Task>()
  const gone = new WeakSet<Task>()
  const taught = new WeakSet<Generator>()
  let picture = 0
  let lamps = 0
  return () => {
    picture += 1
    const inside = app.lite.scene as unknown as Inside
    const tasks = inside._frameGraph?._tasks ?? []
    for (let i = tasks.length - 1; i >= 0; i -= 1) {
      const task = tasks[i]!
      if (gone.has(task) && task.executionEnabled === false) tasks.splice(i, 1)
      if (known.has(task)) continue
      known.add(task)
      const { dispose } = task
      task.dispose = () => {
        gone.add(task)
        dispose()
      }
    }
    for (const { shadowGenerator: shadows } of inside.lights ?? []) {
      const draw = shadows?._renderShadowMap
      if (!shadows || !draw || taught.has(shadows)) continue
      taught.add(shadows)
      lamps += 1
      const turn = lamps
      let last: Drawn | null = null
      let version: number | undefined
      shadows._renderShadowMap = (engine, state) => {
        const anew = state !== last || state._recordedVersion !== version
        last = state
        version = state._recordedVersion
        return anew || (picture + turn) % 2 === 0 ? draw(engine, state) : 0 // it catches up at its next turn
      }
    }
  }
}
