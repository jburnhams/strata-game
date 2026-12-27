import type { StorageBackend, StoredValue } from '@ignifx/core'
import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vite-plus/test'
import { useKept } from '../../src/chapters/useKept'

/** Storage that answers when it is told to. */
function slow() {
  let answer: (value: StoredValue | null) => void = () => undefined
  const storage = {
    get: () =>
      new Promise<StoredValue | null>(resolve => {
        answer = resolve
      }),
  } as unknown as StorageBackend
  return {
    storage,
    answer: (done: string[]) =>
      act(async () => {
        answer({ kind: 'json', json: JSON.stringify({ done }) })
        await Promise.resolve()
      }),
  }
}

it('takes no notice of an answer about the player before', async () => {
  const [fox, owl] = [slow(), slow()]
  const { result, rerender } = renderHook(({ player, storage }) => useKept('a-game', player, storage), {
    initialProps: { player: 1, storage: fox.storage },
  })
  expect(result.current.kept).toBeNull()
  rerender({ player: 2, storage: owl.storage })
  await owl.answer(['two'])
  await fox.answer(['one'])
  expect(result.current.kept).toMatchObject({ done: ['two'] })
})
