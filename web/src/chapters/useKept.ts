// Keeps what a player has done: with their profile on the server, or for a guest on this device.
import type { StorageBackend, StoredValue } from '@ignifx/core'
import { useEffect, useRef, useState } from 'react'
import { type Kept, NOTHING } from './progress'

const [NAMESPACE, KEY] = ['chapters', 'progress']

function onDevice(name: string, value?: string): string | null {
  try {
    if (value) localStorage.setItem(name, value)
    return localStorage.getItem(name)
  } catch {
    return null // a browser that keeps nothing: it lasts as long as the page
  }
}

const read = (json: string | null): Kept => (json ? { ...NOTHING, ...(JSON.parse(json) as Partial<Kept>) } : NOTHING)

const asKept = (found: StoredValue | null) => read(found?.kind === 'json' ? found.json : null)

const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])]
const both = (there: Kept, here: Kept): Kept => ({
  ...here,
  done: union(there.done, here.done),
  opened: union(there.opened, here.opened),
})

/** What is kept, or null until it has come; how to change it; and whether the last change could not be saved. */
export function useKept(slug: string, playerId?: number, storage?: StorageBackend) {
  const shared = playerId === undefined ? undefined : storage
  const name = `chapters:${slug}:${playerId ?? 'guest'}`
  const [kept, setKept] = useState<Kept | null>(() => (shared ? null : read(onDevice(name))))
  const [unsaved, setUnsaved] = useState(false)
  const latest = useRef(kept)
  const saving = useRef(Promise.resolve())
  useEffect(() => {
    if (!shared) return
    let gone = false
    const come = (found: Kept, failed = false) => {
      if (gone) return
      latest.current = found
      setKept(found)
      setUnsaved(failed)
    }
    shared.get(NAMESPACE, KEY).then(
      found => come(asKept(found)),
      () => come(NOTHING, true),
    )
    return () => {
      gone = true
    }
  }, [shared])
  const change = (to: (kept: Kept) => Kept) => {
    const next = to(latest.current!) // nothing can be changed until it has come
    latest.current = next
    setKept(next)
    if (!shared) return void onDevice(name, JSON.stringify(next))
    // One at a time, and added to what is there: another device may have done more, or the first look may have failed.
    saving.current = saving.current
      .then(() => shared.get(NAMESPACE, KEY))
      .then(found => shared.set(NAMESPACE, KEY, { kind: 'json', json: JSON.stringify(both(asKept(found), next)) }))
      .then(
        () => setUnsaved(false),
        () => setUnsaved(true),
      )
  }
  return { kept, change, unsaved }
}
