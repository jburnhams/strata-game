import { fireEvent, render } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vite-plus/test'
import '../../src/games/silly-theatre/SillyTheatreView' // loaded ahead, so no test waits for the lazy import
import { FALLBACK_META } from '../../src/games/silly-theatre/assets'
import { PuppetStage } from '../../src/games/silly-theatre/PuppetStage'
import { openApp, screen, waitFor } from '../utils/render'
import { server } from '../utils/server'

describe('SillyTheatre', () => {
  vi.setConfig({ testTimeout: 30_000 })
  it('opens from the shelf, plays missing-stop loop, adds full stop, rewinds, and toggles real-world facts', async () => {
    let rafId = 0
    let nowMs = 0
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs)
    const callbacks = new Map<number, FrameRequestCallback>()
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafId += 1
      callbacks.set(rafId, cb)
      return rafId
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id))
    const pump = (steps = 80) => {
      for (let i = 0; i < steps; i += 1) {
        const next = Array.from(callbacks.values())
        if (next.length === 0) break
        callbacks.clear()
        nowMs += 45
        for (const cb of next) cb(nowMs)
      }
    }
    const speak = vi.fn()
    const cancel = vi.fn()
    vi.stubGlobal('speechSynthesis', { speak, cancel })
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        lang = ''
        constructor(public text: string) {}
      },
    )

    try {
      const { user } = openApp('/games/silly-theatre')
      expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, { timeout: 10_000 })).toBeInTheDocument()
      expect(screen.getByText(/1\. Finish the sentence/)).toBeInTheDocument()

      // Toggle real-world facts and read aloud
      await user.click(screen.getByRole('button', { name: 'Real-world facts' }))
      expect(screen.getByRole('region', { name: 'Real-world facts' })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Read again' }))
      expect(speak).toHaveBeenCalled()

      // Act 1 starts without a full stop: Go loops endlessly until Stop is pressed
      await user.click(screen.getByRole('button', { name: 'Go' }))
      const stopBtn = await screen.findByRole('button', { name: 'Stop' })
      // Advance frames past duration to hit loop branch
      pump(75)
      await user.click(stopBtn)
      expect(screen.getByRole('button', { name: 'Go again' })).toBeInTheDocument()

      // Add a full stop, replay, rewind, and see progress advance without score/confetti gimmicks
      await user.click(screen.getByRole('button', { name: '.' }))
      await user.click(screen.getByRole('button', { name: 'Go' }))
      pump(120)
      expect(await screen.findByText(/You did it!/)).toBeInTheDocument()
      expect(screen.getByText('1 of 10 played')).toBeInTheDocument()

      // Rewind slider moves playhead
      const slider = screen.getByRole('slider', { name: 'Rewind' })
      expect(slider).toBeEnabled()
      fireEvent.change(slider, { target: { value: '1' } })

      // Pick, unpick, insert while picked, move, remove, and clear words
      await user.click(screen.getByRole('button', { name: /Word 2, bear/ }))
      await user.click(screen.getByRole('button', { name: /Word 2, bear/ }))
      await user.click(screen.getByRole('button', { name: /Word 2, bear/ }))
      await user.click(screen.getByRole('button', { name: '!' }))
      await user.click(screen.getByRole('button', { name: 'Earlier' }))
      await user.click(screen.getByRole('button', { name: 'Later' }))
      await user.click(screen.getByRole('button', { name: 'Take off' }))
      await user.click(screen.getByRole('button', { name: 'Clear' }))

      // Move to Next request (including Request 10 check), toggle weather both ways, backdrop, tense, and Free stage
      await user.click(screen.getByRole('button', { name: 'Next' }))
      expect(screen.getByText(/2\. Make the bear sad/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Back' }))
      expect(screen.getByText(/1\. Finish the sentence/)).toBeInTheDocument()
      for (let i = 0; i < 9; i += 1) await user.click(screen.getByRole('button', { name: 'Next' }))
      expect(screen.getByText(/\(check\)/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Weather' }))
      await user.click(screen.getByRole('button', { name: 'Weather' }))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Backdrop' }), 'forest')
      await user.click(screen.getByRole('radio', { name: 'Before' }))
      await user.click(screen.getByRole('button', { name: 'Sound' }))
      await user.click(screen.getByRole('button', { name: 'Read again' }))
      await user.click(screen.getByRole('button', { name: 'Sound' }))
      await user.click(screen.getByRole('radio', { name: 'Free stage' }))
      expect(screen.getByRole('group', { name: 'Who' })).toBeInTheDocument()
      // Empty free stage shows the empty real-world facts prompt, and punctuation-only Go skips speaking empty text
      expect(screen.getByText(/Add an actor or prop/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: '.' }))
      await user.click(screen.getByRole('button', { name: 'Go' }))
      await user.click(screen.getByRole('button', { name: 'Clear' }))
      await user.click(screen.getByRole('button', { name: 'elephant' }))
      await user.click(screen.getByRole('button', { name: 'sat' }))
      await user.click(screen.getByRole('button', { name: 'chair' }))
      await user.click(screen.getByRole('button', { name: '.' }))
      await user.click(screen.getByRole('button', { name: 'Go' }))
      pump(120)
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/squashed/i))

      // Switch back to Requests mode (stays on request 10)
      await user.click(screen.getByRole('radio', { name: 'Requests' }))
      expect(screen.getByText(/10\. Final check: rainy day/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Real-world facts' }))
      expect(screen.queryByRole('region', { name: 'Real-world facts' })).not.toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('unmounts cleanly while assets are still loading', async () => {
    let release!: () => void
    const gate = new Promise<void>(resolve => {
      release = resolve
    })
    let finished!: () => void
    const done = new Promise<void>(resolve => {
      finished = resolve
    })
    let calls = 0
    server.use(
      http.get('*/api/etch/v1/pictures/:name/meta', async ({ params }) => {
        calls += 1
        await gate
        if (calls === 18) finished()
        return HttpResponse.json({ name: decodeURIComponent(String(params.name)), concept_id: 91, regions: null, parts: [] })
      }),
    )
    const view = openApp('/games/silly-theatre')
    expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, { timeout: 10_000 })).toBeInTheDocument()
    await waitFor(() => expect(calls).toBeGreaterThan(0))
    view.unmount()
    release()
    await done
  })

  it('shows live label in Real-world facts when Taxonomy/Etch return live records', async () => {
    server.use(
      http.get('*/api/etch/v1/pictures/:name/meta', ({ params }) =>
        HttpResponse.json({
          name: decodeURIComponent(String(params.name)),
          concept_id: 91,
          regions: [{ id: 'head', label: 'head', shape: 'rect', x0: 0.2, y0: 0.1, x1: 0.8, y1: 0.4 }],
          parts: [],
        }),
      ),
    )
    const { user } = openApp('/games/silly-theatre')
    expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, { timeout: 10_000 })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Real-world facts' }))
    expect(await screen.findByText(/Live strata-taxonomy & strata-etch facts/)).toBeInTheDocument()
  })

  it('renders attached props, tints, moods, silly marks, rain, sepia, and spotlight on PuppetStage', () => {
    const base = {
      key: 'a',
      concept: 'bear',
      label: 'bear',
      x: 240,
      y: 368,
      scale: 1,
      rotate: 0,
      squashY: 1,
      tint: 'red' as const,
      attached: null,
      prop: null,
    }
    const view = render(
      <PuppetStage
        label="Test stage"
        metaByName={FALLBACK_META}
        backdrop="stage"
        look="child-vivid"
        pose={{
          curtain: 1,
          spotlight: true,
          rain: true,
          sepia: true,
          shakeX: 0,
          caption: 'All effects',
          actors: [
            { ...base, key: 'eyes', mood: 'sad', sillyMark: 'splat', attached: { concept: 'glasses', slot: 'eyes', tilt: 0 } },
            {
              ...base,
              key: 'hands',
              tint: 'blue',
              mood: 'angry',
              sillyMark: 'spark',
              attached: { concept: 'umbrella', slot: 'hands', tilt: 0 },
            },
            {
              ...base,
              key: 'head',
              tint: null,
              mood: 'happy',
              sillyMark: 'clank',
              attached: { concept: 'top hat', slot: 'head', tilt: 0 },
            },
            { ...base, key: 'sleep', tint: null, mood: 'sleep', sillyMark: 'notes', attached: null },
            { ...base, key: 'surprised', tint: null, mood: 'surprised', sillyMark: 'question', attached: null },
            { ...base, key: 'stop', tint: null, mood: 'neutral', sillyMark: 'stop', attached: null },
          ],
        }}
      />,
    )
    expect(view.getByText('No full stop!')).toBeInTheDocument()
    expect(view.getByText('CLANK!')).toBeInTheDocument()
    expect(view.getByText('Zzz')).toBeInTheDocument()

    // Also cover missing metadata lookup on PuppetStage.
    const emptyMeta = render(
      <PuppetStage
        label="Fallback meta"
        metaByName={{}}
        backdrop="stage"
        look="child-vivid"
        pose={{
          curtain: 1,
          spotlight: false,
          rain: false,
          sepia: false,
          shakeX: 0,
          caption: '',
          actors: [{ ...base, mood: 'neutral', sillyMark: 'none', attached: { concept: 'unknown', slot: 'hands', tilt: 0 } }],
        }}
      />,
    )
    expect(emptyMeta.getByRole('img', { name: 'Fallback meta' })).toBeInTheDocument()
  })
})
