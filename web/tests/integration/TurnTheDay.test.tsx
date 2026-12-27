import { fireEvent, render } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { installFakeSpeech, renderRoutes } from 'strata-react/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import '../../src/games/turn-the-day/TurnTheDayView'
import type { RunOut } from '../../src/api'
import { ClockDial } from '../../src/games/turn-the-day/ClockDial'
import { type Day, formatClock } from '../../src/games/turn-the-day/rules'
import { TurnTheDayView } from '../../src/games/turn-the-day/TurnTheDayView'
import { mock, startRunFails } from '../../src/mocks/handlers'
import made from '../../src/mocks/turn-the-day-runs.json'
import { openTown, TURN_THE_DAY_TOWN } from '../../src/town'
import { act, openApp, screen, waitFor } from '../utils/render'
import { fakePen, havokBytes, openPhysicsApp } from '../utils/room'
import { server } from '../utils/server'

let app: import('@ignifx/core').App | null = null
let clock: ReturnType<typeof import('@ignifx/core').createManualClock> | null = null

vi.mock('@ignifx/physics', async importOriginal => {
  const actual = await importOriginal<typeof import('@ignifx/physics')>()
  return { ...actual, physics: () => actual.physics({ wasmBinary: havokBytes() }) }
})
vi.mock('@ignifx/core', async importOriginal => {
  const actual = await importOriginal<typeof import('@ignifx/core')>()
  return {
    ...actual,
    createApp: async (options: import('@ignifx/core').CreateAppOptions) => {
      clock = actual.createManualClock()
      app = await actual.createApp({ ...options, canvas: undefined, headless: true, clock, logLevel: 'error' })
      return app
    },
  }
})

let speech: ReturnType<typeof installFakeSpeech>
beforeEach(() => {
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
  speech = installFakeSpeech()
  vi.spyOn(Element.prototype, 'setPointerCapture').mockReturnValue()
  fakePen()
})
afterEach(() => {
  speech.uninstall()
  vi.restoreAllMocks()
})

const SLOW = { timeout: 20_000 }
vi.setConfig({ testTimeout: 60_000 })

const stepSeconds = (seconds: number) => {
  for (let tenth = 0; tenth < seconds * 10; tenth += 1)
    act(() => {
      for (let i = 0; i < 6; i += 1) {
        clock!.advance(1000 / 60)
        app!.step(1 / 60)
      }
    })
}

async function openDay(day: Day, { level = 1 } = {}) {
  const base = made.runs[level - 1] as unknown as RunOut
  const puzzles = base.puzzles.map(p => ({ ...p, tries: 0, done: false, puzzle: { ...day, bells: [...day.bells] } }))
  mock.runs.set(12, { ...base, id: 12, puzzles })
  const opened = openApp('/games/turn-the-day?run=12')
  await screen.findByRole('region', { name: 'Clock Tower Square' }, SLOW)
  await waitFor(() => expect(screen.getByTestId('clock-readout')).toBeInTheDocument(), SLOW)
  stepSeconds(0.5)
  return opened
}

describe('Turn the Day', () => {
  it('auto-starts a run, lets you turn the clock by buttons/keys/pointer, hang/unhang bells, and solve a day', async () => {
    const simple: Day = {
      id: 'simple-1',
      name: "O'clock",
      bells: [
        { job: 'The bakery opens', says: "The bakery opens at one o'clock.", answer: 60, ask: 'at', ticket: '', to: null, gap: 0 },
        { job: 'The ferry sails', says: "The ferry sails at two o'clock.", answer: 120, ask: 'at', ticket: '', to: null, gap: 0 },
      ],
      step: 60,
      halves: false,
      start: 0,
      steps: 1,
    }
    await openDay(simple)
    expect(screen.getByTestId('clock-readout')).toHaveTextContent('12:00')

    // Turn by buttons and keys.
    fireEvent.click(screen.getByRole('button', { name: '+60m' }))
    expect(screen.getByTestId('clock-readout')).toHaveTextContent('1:00')
    fireEvent.click(screen.getByRole('button', { name: '−60m' }))
    fireEvent.click(screen.getByRole('button', { name: '+1h' }))
    fireEvent.click(screen.getByRole('button', { name: '−1h' }))
    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
    fireEvent.keyDown(document.body, { key: 'ArrowUp' })
    fireEvent.keyDown(document.body, { key: 'ArrowDown' })
    expect(screen.getByTestId('clock-readout')).toHaveTextContent('12:00')

    // Drag clock face pointer to 3 o'clock area.
    const dial = screen.getByTestId('clock-dial')
    vi.spyOn(dial, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 240,
      height: 240,
      right: 240,
      bottom: 240,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })
    fireEvent.pointerDown(dial, { clientX: 200, clientY: 120, pointerId: 1 })
    fireEvent.pointerMove(dial, { clientX: 120, clientY: 40, pointerId: 1 })
    fireEvent.pointerUp(dial, { pointerId: 1 })

    // Tap hour number "1".
    fireEvent.click(screen.getByText('1'))
    expect(screen.getByTestId('clock-readout')).toHaveTextContent('1:00')

    // Hang bell 1 by key, unhang by button, rehang by key.
    fireEvent.keyDown(document.body, { key: '1' })
    expect(screen.getByRole('button', { name: /Take bell 1/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Take bell 1/ }))
    fireEvent.keyDown(document.body, { key: '1' })

    // Guarded keys before hanging all bells.
    fireEvent.keyDown(document.body, { key: 'Enter' })
    fireEvent.keyDown(document.body, { key: 'm' })
    fireEvent.keyDown(document.body, { key: '5' })
    fireEvent.keyDown(document.body, { key: 'x' })
    fireEvent.keyDown(screen.getByRole('button', { name: '+60m' }), { key: 'Enter' })

    // Set 2:00 and hang bell 2, then pull lever with Enter.
    fireEvent.keyDown(document.body, { key: 'ArrowUp' })
    fireEvent.keyDown(document.body, { key: '2' })
    fireEvent.keyDown(document.body, { key: 'Enter' })

    // Guarded keys while playback is active + zero-delta frame.
    fireEvent.keyDown(document.body, { key: '1' })
    fireEvent.keyDown(document.body, { key: 'h' })
    act(() => app!.step(0))

    // Scrub, pause, resume, replay, and run to completion.
    const slider = await screen.findByRole('slider', { name: 'Day time' })
    fireEvent.change(slider, { target: { value: '1.0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    fireEvent.click(screen.getByRole('button', { name: 'Again!' }))
    stepSeconds(7)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next day' })).toBeInTheDocument(), SLOW)
    expect(screen.getByRole('status')).toHaveTextContent('Every bell rang right on time!')
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }))
  })

  it('handles AM/PM toggle, Dot help stages, wrong bell retry, sound toggle, and run start error', async () => {
    const halvesDay: Day = {
      id: 'halves-1',
      name: 'Morning and evening',
      bells: [
        {
          job: 'Breakfast',
          says: "Breakfast is at eight o'clock in the morning.",
          answer: 480,
          ask: 'at',
          ticket: '8:00 am',
          to: null,
          gap: 0,
        },
        {
          job: 'The show starts',
          says: "The show starts at seven o'clock in the evening.",
          answer: 1140,
          ask: 'at',
          ticket: '',
          to: null,
          gap: 0,
        },
      ],
      step: 30,
      halves: true,
      start: 720,
      steps: 1,
    }
    await openDay(halvesDay, { level: 9 })
    expect(screen.getByText('8:00 am')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sound' }))
    fireEvent.click(screen.getByRole('button', { name: /Evening \(switch to morning\)/ }))
    expect(screen.getByTestId('clock-readout')).toHaveTextContent('12:00 am')
    fireEvent.keyDown(document.body, { key: 'm' })
    expect(screen.getByTestId('clock-readout')).toHaveTextContent('12:00 pm')

    // Hang wrong times and pull lever -> loose bells + retry.
    fireEvent.keyDown(document.body, { key: '1' })
    fireEvent.keyDown(document.body, { key: '2' })
    fireEvent.click(screen.getByRole('button', { name: 'Pull the lever' }))
    stepSeconds(7)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mend loose bells' })).toBeInTheDocument(), SLOW)
    fireEvent.click(screen.getByRole('button', { name: 'Mend loose bells' }))

    // Walk through Dot help stages (miss already showed stage 1; h -> 2, click -> 3, click -> 4, click -> all ready).
    fireEvent.keyDown(document.body, { key: 'h' })
    fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
    expect(screen.getByRole('status')).toHaveTextContent('Dot has hung every bell')
    expect(screen.getByRole('button', { name: /Take bell 1/ })).toHaveTextContent(formatClock(480, true))
    fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
    expect(screen.getByRole('status')).toHaveTextContent('All bells look ready — pull the lever!')

    // Start error state on fresh route (also covers keydown while !day).
    server.use(startRunFails)
    openApp('/games/turn-the-day')
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start the day.')
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
  })

  it('opens Free day after finishing the last puzzle in a run and handles missing place focus gracefully', async () => {
    const base = made.runs[0] as unknown as RunOut
    const puzzles = base.puzzles.map((p, idx) => ({ ...p, tries: Number(idx < 4), done: idx < 4 }))
    mock.runs.set(15, { ...base, id: 15, puzzles })
    const lastDay = puzzles[4]!.puzzle as unknown as Day
    openApp('/games/turn-the-day?run=15')
    await screen.findByRole('region', { name: 'Clock Tower Square' }, SLOW)
    stepSeconds(0.5)

    // Solve last bell directly with Ask Dot x4.
    fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pull the lever' }))
    stepSeconds(7)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next day' })).toBeInTheDocument(), SLOW)
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }))
    expect(await screen.findByText('Free day')).toBeInTheDocument()
    expect(lastDay.bells.length).toBeGreaterThan(0)

    // Watch a Free Day playback and return via "Plan another day".
    for (const k of ['1', '2', '3', '4', '5']) fireEvent.keyDown(document.body, { key: k })
    fireEvent.click(screen.getByRole('button', { name: 'Pull the lever' }))
    stepSeconds(13)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Plan another day' })).toBeInTheDocument(), SLOW)
    fireEvent.click(screen.getByRole('button', { name: 'Plan another day' }))
    expect(screen.getByRole('button', { name: 'Pull the lever' })).toBeInTheDocument()

    // Exercise openTown missing place fallback, model-404 plain-shape fallbacks, and single-node / empty-path walker interpolation.
    server.use(http.get('*/api/etch/*', () => new HttpResponse(null, { status: 404 })))
    const { openRoom } = await import('../../src/engine')
    const fresh = await openPhysicsApp()
    try {
      const room = openRoom(fresh.app, () => undefined, { view: { from: [0, 10, -10], at: [0, 0, 0], fov: 36 } })
      const addSpy = vi.spyOn(room, 'add')
      const stage = openTown(room, TURN_THE_DAY_TOWN, 1)
      const afterSync = addSpy.mock.calls.length
      const expectedAdds = (TURN_THE_DAY_TOWN.buildings.filter(b => b.unlock_level <= 1).length + 1) * 3
      await fresh.app.start()
      await vi.waitFor(
        () => {
          fresh.step(0.1)
          expect(addSpy.mock.calls.length).toBeGreaterThanOrEqual(afterSync + expectedAdds)
        },
        { timeout: 10_000 },
      )
      stage.focusPlace('no_such_place')
      stage.poseBeat({
        minutes: 1200,
        focus: 'bakery',
        walker: { fromNode: 'sq_center', toNode: 'sq_center', progress: 0.5, mood: 'yawn' },
        badge: { placeId: 'bakery', colour: '#34a853' },
      })
      stage.poseBeat({ minutes: 900, focus: 'overview', walker: { fromNode: 'nope', toNode: 'sq_center', progress: 0.5, mood: 'grumpy' } })
    } finally {
      fresh.app.dispose()
    }
  })

  it('covers linked bells, right+wrong lock retention, ClockDial modes/hints, and WebGPU fallback banner', async () => {
    const onChange = vi.fn()
    const { rerender, unmount } = render(
      <ClockDial minutes={12 * 60 + 45} step={15} halves={true} disabled={false} visualHint="sun_moon" onChange={onChange} />,
    )
    const dial = screen.getByTestId('clock-dial')
    vi.spyOn(dial, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 240,
      height: 240,
      right: 240,
      bottom: 240,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })
    // Pointer move without down is ignored.
    fireEvent.pointerMove(dial, { clientX: 120, clientY: 40, pointerId: 1 })
    // Wrap forward across 12 o'clock (45 -> 0 => +15 min).
    fireEvent.pointerDown(dial, { clientX: 120, clientY: 40, pointerId: 1 })
    expect(onChange).toHaveBeenLastCalledWith(13 * 60)
    // Click hour 2 while halves && isEvening.
    fireEvent.click(screen.getByText('2'))
    expect(onChange).toHaveBeenLastCalledWith(14 * 60 + 45)
    // Step 60 with halves && isEvening.
    rerender(<ClockDial minutes={13 * 60} step={60} halves={true} disabled={false} visualHint="snail_hare" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 200, clientY: 120, pointerId: 2 })
    expect(onChange).toHaveBeenLastCalledWith(15 * 60)
    // Wrap backward across 12 o'clock (0 -> 45 => -15 min) with halves=false and normal drag.
    rerender(<ClockDial minutes={0} step={15} halves={false} disabled={false} visualHint="none" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 40, clientY: 120, pointerId: 3 })
    expect(onChange).toHaveBeenLastCalledWith(705)
    fireEvent.pointerDown(dial, { clientX: 200, clientY: 120, pointerId: 4 })
    expect(onChange).toHaveBeenLastCalledWith(15)
    // Disabled ignores pointerDown, pointerMove, and hour click.
    onChange.mockClear()
    rerender(<ClockDial minutes={60} step={15} halves={false} disabled={true} visualHint="none" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 200, clientY: 120, pointerId: 5 })
    fireEvent.pointerMove(dial, { clientX: 120, clientY: 40, pointerId: 5 })
    fireEvent.click(screen.getByText('1'))
    expect(onChange).not.toHaveBeenCalled()
    unmount()

    // Linked day where bell 1 is right (locked) and bell 2 is wrong (loose).
    const linked: Day = {
      id: 'linked-1',
      name: 'One thing after another',
      bells: [
        { job: 'Breakfast', says: "Breakfast is at eight o'clock.", answer: 480, ask: 'at', ticket: '', to: null, gap: 0 },
        {
          job: 'The market opens',
          says: 'The market opens an hour after breakfast.',
          answer: 540,
          ask: 'after',
          ticket: '',
          to: 0,
          gap: 60,
        },
      ],
      step: 30,
      halves: false,
      start: 480,
      steps: 2,
    }
    await openDay(linked, { level: 6 })
    fireEvent.keyDown(document.body, { key: '1' })
    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    fireEvent.keyDown(document.body, { key: '2' })
    fireEvent.click(screen.getByRole('button', { name: 'Pull the lever' }))
    stepSeconds(7)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mend loose bells' })).toBeInTheDocument(), SLOW)
    expect(screen.getByRole('button', { name: /Bell 1 locked/ })).toBeDisabled()

    // WebGPU fallback banner.
    const base = made.runs[0] as unknown as RunOut
    mock.runs.set(19, { ...base, id: 19 })
    renderRoutes([{ path: '/', element: <TurnTheDayView webgpuAvailable={false} onExit={() => undefined} /> }], { route: '/?run=19' })
    expect(await screen.findByText('Playing in clock mode (3D view needs WebGPU).', undefined, SLOW)).toBeInTheDocument()
  })
})
