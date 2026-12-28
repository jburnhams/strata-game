// What goes wrong while a game runs. The engine catches what a game's own code throws and carries on, so a broken step
// stops partway on every picture and the game looks alive but stuck. Whoever shows the game listens here and offers to
// start it again.

type Listener = () => void

const listeners = new Set<Listener>()

const said = new Set<string>()

/** Says that something in the running game has thrown. */
export function reportTrouble(): void {
  for (const listener of listeners) listener()
}

/** For a failure caught here, in something that runs on every picture: each different one is logged and reported the first
 * time only, as sixty a second would bury it and everything else. */
export function failed(error: unknown): void {
  const what = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  if (said.has(what)) return
  said.add(what)
  console.error(error)
  reportTrouble()
}

/** A game is starting afresh, so what fails in it is news again. */
export function forget(): void {
  said.clear()
}

/** Calls `listener` at each failure from now on. What comes back stops it. */
export function onTrouble(listener: Listener): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Passes on the failures the engine catches in an app's scripts. It has already logged them. */
export function watchApp(app: { readonly onError: { connect: (slot: (report: { source: string }) => void) => unknown } }): void {
  app.onError.connect(report => {
    if (report.source === 'lifecycle') reportTrouble()
  })
}
