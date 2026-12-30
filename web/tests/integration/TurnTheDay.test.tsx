import { fireEvent, render } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { installFakeSpeech, renderRoutes } from 'strata-react/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import '../../src/games/turn-the-day/TurnTheDayView'
import { etchModelUrl, type RunOut } from '../../src/api'
import { CHAPTERS, LEVELS } from '../../src/games/turn-the-day/chapters'
import { ClockDial } from '../../src/games/turn-the-day/ClockDial'
import { type Day, formatClock } from '../../src/games/turn-the-day/rules'
import { TurnTheDayView } from '../../src/games/turn-the-day/TurnTheDayView'
import { mock, reportGoFails, startRunFails, worldTurnTheDaySliceError } from '../../src/mocks/handlers'
import sliceJson from '../../src/town/turn-the-day-slice.json'
import made from '../../src/mocks/turn-the-day-runs.json'
import { openTown, TURN_THE_DAY_TOWN } from '../../src/town'
import { act, openApp, screen, waitFor } from '../utils/render'
import { fakePen, havokBytes, openPhysicsApp } from '../utils/room'
import { server } from '../utils/server'

let app: import('@ignifx/core').App | null = null
let clock: ReturnType<typeof import('@ignifx/core').createManualClock> | null = null

vi.mock('../../src/town', { spy: true })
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
  localStorage.clear()
  app = null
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
  it('has a day of its own behind a chapter’s title, then its days one after another, the next chapter, and surprise days', async () => {
    const { user } = openApp('/games/turn-the-day?player=2')
    const go = await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
    expect(screen.getByRole('heading', { name: CHAPTERS[0]!.title })).toBeInTheDocument()
    fireEvent.pointerDown(screen.getByRole('heading', { name: CHAPTERS[0]!.title })) // does not take hold of the town
    await waitFor(() => expect(app).not.toBeNull(), SLOW)
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' }) // too soon, and nothing comes of it
    stepSeconds(20) // over and over
    expect(screen.queryByRole('button', { name: 'Pull the lever' })).toBeNull()
    await user.click(go)
    const own = LEVELS.filter(({ chapter, bonus }) => chapter === CHAPTERS[0]!.id && !bonus)
    for (const [at, { name }] of own.entries()) {
      expect(screen.getByText(`${name} (${at + 1}/4)`)).toBeInTheDocument()
      for (let i = 0; i < 4; i += 1) fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
      fireEvent.click(screen.getByRole('button', { name: 'Pull the lever' }))
      stepSeconds(18)
      fireEvent.click(await screen.findByRole('button', { name: 'Next day' }, SLOW))
    }
    // Straight on to the next chapter's splash screen; this one's days are still under Chapters.
    expect(screen.getByRole('heading', { name: CHAPTERS[1]!.title })).toBeInTheDocument()
    expect(mock.runs.size).toBe(0)
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    stepSeconds(1)

    // Leaving in the middle of a day puts the town back, and the same day starts afresh.
    await user.click(screen.getByRole('button', { name: `Level 1, ${own[0]!.name}, done` }))
    for (let i = 0; i < 4; i += 1) fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pull the lever' }))
    stepSeconds(1)
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    stepSeconds(1)

    const surprise = `Surprise levels of ${CHAPTERS[0]!.title}`
    server.use(startRunFails)
    await user.click(screen.getByRole('button', { name: surprise }))
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('The surprises did not arrive.')
    server.resetHandlers()
    await user.click(screen.getByRole('button', { name: surprise }))
    await screen.findByRole('button', { name: 'Pull the lever' }, SLOW)
    expect(mock.runs.get(1)!.level).toBe(1)
  })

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
    // With nothing focused: the keys are heard on the window.
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(screen.getByTestId('clock-readout')).toHaveTextContent('1:00')
    fireEvent.keyDown(window, { key: 'ArrowDown' })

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

    // Camera view presets, season selector, and pointer-drag look-around on the 3D stage.
    const stageRegion = screen.getByRole('region', { name: 'Clock Tower Square' }).parentElement!
    fireEvent.click(screen.getByRole('button', { name: 'Bakery' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sunrise' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sunset' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sky' }))
    fireEvent.click(screen.getByRole('button', { name: 'Town' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), { target: { value: 'winter' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), { target: { value: 'spring' } })
    fireEvent.pointerMove(stageRegion, { clientX: 50, clientY: 50, pointerId: 1 })
    fireEvent.pointerDown(stageRegion, { clientX: 100, clientY: 100, pointerId: 1 })
    fireEvent.pointerMove(stageRegion, { clientX: 130, clientY: 85, pointerId: 1 })
    fireEvent.pointerUp(stageRegion, { pointerId: 1 })
    fireEvent.pointerCancel(stageRegion, { pointerId: 1 })

    // Scrub, pause, resume, replay, and run to completion. Pause must NOT expose "Next day" before finish.
    const slider = await screen.findByRole('slider', { name: 'Day time' })
    fireEvent.change(slider, { target: { value: '1.0' } })
    expect(screen.queryByRole('button', { name: 'Next day' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.queryByRole('button', { name: 'Next day' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Again!' }))
    stepSeconds(9)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next day' })).toBeInTheDocument(), SLOW)
    expect(screen.getByRole('status')).toHaveTextContent('Every bell rang right on time!')
    // Replaying a completed show does not double-report tries.
    const triesBeforeReplay = mock.runs.get(12)!.puzzles[0]!.tries
    fireEvent.click(screen.getByRole('button', { name: 'Again!' }))
    stepSeconds(9)
    expect(mock.runs.get(12)!.puzzles[0]!.tries).toBe(triesBeforeReplay)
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
    stepSeconds(12)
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

    // A run that did not come can be asked for again.
    server.use(http.get('*/api/runs/:id', () => new HttpResponse(null, { status: 503 })))
    // Beside the first app, which has the toasts.
    const loadErr = openApp('/games/turn-the-day?run=12', { toasts: false })
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start the day.')
    server.resetHandlers()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    loadErr.unmount()
  })

  it('goes back to the map after the last day of a run, has a Free day there, and handles missing place focus gracefully', async () => {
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
    stepSeconds(12)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next day' })).toBeInTheDocument(), SLOW)
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }))
    expect(screen.getByRole('status')).toHaveTextContent('Pick a chapter')
    expect(screen.getByRole('button', { name: 'Chapters' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Free day' }))
    expect(await screen.findByText('Free day')).toBeInTheDocument()
    expect(lastDay.bells.length).toBeGreaterThan(0)

    // Watch a Free Day playback (verifying Market, Band, Train, and Lamps are listed and play their stage headlines) and return via "Plan another day".
    expect(screen.getByText('2. Market')).toBeInTheDocument()
    expect(screen.getByText('4. Band')).toBeInTheDocument()
    expect(screen.getByText('5. Train')).toBeInTheDocument()
    expect(screen.getByText('6. Lamps')).toBeInTheDocument()
    for (const k of ['1', '2', '3', '4', '5', '6']) fireEvent.keyDown(document.body, { key: k })
    fireEvent.click(screen.getByRole('button', { name: 'Pull the lever' }))
    const daySlider = screen.getByRole('slider', { name: 'Day time' })
    fireEvent.change(daySlider, { target: { value: '6' } })
    expect(screen.getByRole('status')).toHaveTextContent('The market opens:')
    fireEvent.change(daySlider, { target: { value: '15' } })
    expect(screen.getByRole('status')).toHaveTextContent('The band practises:')
    fireEvent.change(daySlider, { target: { value: '20' } })
    expect(screen.getByRole('status')).toHaveTextContent('The train goes:')
    fireEvent.change(daySlider, { target: { value: '25' } })
    expect(screen.getByRole('status')).toHaveTextContent('The street lamps come on:')
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    stepSeconds(12)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Plan another day' })).toBeInTheDocument(), SLOW)
    fireEvent.click(screen.getByRole('button', { name: 'Plan another day' }))
    // Pressing arrows/Enter on the Season select keeps the key instead of moving the clock or pulling the lever.
    const seasonSelect = screen.getByLabelText('Season')
    const clockBefore = screen.getByTestId('clock-readout').textContent
    fireEvent.keyDown(seasonSelect, { key: 'ArrowRight' })
    fireEvent.keyDown(seasonSelect, { key: 'Enter' })
    expect(screen.getByTestId('clock-readout')).toHaveTextContent(clockBefore ?? '')
    expect(screen.getByRole('button', { name: 'Pull the lever' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Chapters' }))
    expect(screen.getByRole('list', { name: 'All chapters' })).toBeInTheDocument()

    // Exercise openTown missing place fallback, model-404 plain-shape fallbacks, skyRig states, luminous uniform wiring, and all 4 bakeryStage modes.
    const luminousWgsl = (await import('node:fs')).readFileSync(
      (await import('node:path')).join(import.meta.dirname, '../../src/engine/luminous.post.wgsl'),
      'utf8',
    )
    server.use(
      http.get('*/luminous.post.wgsl', () => HttpResponse.text(luminousWgsl)),
      http.get('*/api/etch/*', () => new HttpResponse(null, { status: 404 })),
    )
    const { openRoom } = await import('../../src/engine')
    const { PostProcessStack } = await import('@ignifx/core')
    const { SKY_PRESETS } = await import('../../src/town')
    const fresh = await openPhysicsApp()
    try {
      const room = openRoom(fresh.app, () => undefined, { view: { from: [0, 10, -10], at: [0, 0, 0], fov: 36 }, finish: 'luminous' })
      // The tower's own hands follow the time: at half past three the hour hand, made at ten o'clock, is 165 degrees on from there.
      const hands = new Map<string, number>()
      const watched = {
        ...room,
        model: (url: string, opts: Parameters<typeof room.model>[1]) => {
          if (url.includes('clock%20tower')) opts.onLoad?.()
          return { ...room.model(url, opts), turnPart: (part: string, _: 'x' | 'z', degrees: number) => void hands.set(part, degrees) }
        },
      }
      openTown(watched, TURN_THE_DAY_TOWN, 1).applyDay(15 * 60 + 30)
      expect(hands.size).toBe(8)
      expect(hands.get('clock_nz.minute_hand')).toBe(180)
      expect(hands.get('clock_nz.hour_hand')).toBe(105 - 300)
      expect(hands.get('clock_pz.hour_hand')).toBe(300 - 105) // seen from the other side
      const tower = TURN_THE_DAY_TOWN.buildings.find(b => b.building_type === 'clock_tower')!
      const addSpy = vi.spyOn(room, 'add')
      const origLocation = globalThis.location
      vi.stubGlobal('location', { search: '?quality=low' })
      openTown(room, TURN_THE_DAY_TOWN, 1)
      vi.stubGlobal('location', origLocation)
      const stage = openTown(room, TURN_THE_DAY_TOWN, 1)
      const afterSync = addSpy.mock.calls.length
      await fresh.app.start()
      await vi.waitFor(() => {
        fresh.step(0.1)
        expect(addSpy.mock.calls.length).toBeGreaterThan(afterSync + 15)
        // Asked of the calls directly: each miss of toHaveBeenCalledWith writes out every call so far, which with this many
        // shapes took seconds a poll and used up the wait.
        expect(addSpy.mock.calls.some(([shape, options]) => shape === 'box' && options.colour === '#dfd5c2')).toBe(true)
        // And the clock tower's own, and a shopper's fallback loaf, whichever model fails first.
        expect(addSpy.mock.calls.some(([shape, options]) => shape === 'box' && options.size?.[1] === tower.size_m[1] * 0.8)).toBe(true)
        expect(addSpy.mock.calls.some(([shape, options]) => shape === 'ball' && options.colour === '#c9883c')).toBe(true)
      }, SLOW)
      // Midday vs night updates the luminous finish uniforms through openTown.
      stage.setLocation(SKY_PRESETS.spring)
      await vi.waitFor(() => expect(room.camera.getComponent(PostProcessStack)?.bloom.kernel).toBe(88))
      stage.applyDay(780)
      fresh.step(1 / 60)
      const noonUniforms = room.camera.getComponent(PostProcessStack)!.custom[0]!.values as Record<string, number>
      expect(noonUniforms.night).toBe(0)
      stage.applyDay(240)
      fresh.step(1 / 60)
      const nightUniforms = room.camera.getComponent(PostProcessStack)!.custom[0]!.values as Record<string, number>
      expect(nightUniforms.night).toBe(1)

      // Cover sky dome across night (moonless), twilight/sunrise, midday, sunset, and moonlit evening.
      stage.setLocation(SKY_PRESETS.winter)
      stage.applyDay(240)
      stage.setLocation(SKY_PRESETS.spring)
      stage.applyDay(360) // sunrise
      stage.applyDay(780) // midday
      stage.applyDay(1195) // sunset
      stage.applyDay(1320) // moonlit evening
      stage.applyDay(1320) // same key skips redraw
      stage.setLocation({ ...SKY_PRESETS.spring, lunarAgeDays: 3.5 }) // waxing crescent (day + night)
      stage.applyDay(960) // daytime crescent (darkAlpha === 0)
      stage.applyDay(1260) // night crescent (darkAlpha > 0)
      stage.setLocation({ ...SKY_PRESETS.spring, lunarAgeDays: 7.4 }) // quarter moon disc
      stage.applyDay(1180)
      stage.setLocation({ ...SKY_PRESETS.spring, lunarAgeDays: 10.8 })
      // Cover carry.two bound-attachment branch on BakeryStage.
      const { createBakeryStage } = await import('../../src/town')
      const boundRoom = {
        ...room,
        model: (url: string, opts: Parameters<typeof room.model>[1]) => ({ ...room.model(url, opts), attach: () => true }),
      }
      const boundBakery = createBakeryStage(
        boundRoom,
        TURN_THE_DAY_TOWN.buildings.find(b => b.building_type === 'bakery')!,
      )
      boundBakery.update(420, 'on_time', 0.9, 0.1)
      // Cover bakeryStage idle closed/open, puff burst timing, on_time phases, too_early phases, and too_late queue, plus potionShopStage open/closed/dusk/sparkles.
      stage.applyDay(300) // closed + dusk
      stage.step(0.5)
      stage.applyDay(480) // bakery open + potion shop closed daytime + idle puffs
      stage.step(0.5)
      stage.applyDay(600) // both open + potion shop sparkle burst
      stage.step(0.7)
      stage.applyDay(1050) // both open at dusk
      stage.step(0.1)
      stage.poseBeat({ minutes: 300, focus: 'bakery', stage: { placeId: 'bakery', mode: 'too_early', progress: 0.2 } }, true)
      stage.poseBeat({ minutes: 300, focus: 'bakery', stage: { placeId: 'bakery', mode: 'too_early', progress: 0.55 } }, true)
      stage.poseBeat({ minutes: 300, focus: 'bakery', stage: { placeId: 'bakery', mode: 'too_early', progress: 0.85 } }, true)
      stage.poseBeat({ minutes: 540, focus: 'bakery', stage: { placeId: 'bakery', mode: 'too_late', progress: 0.5 } }, true)
      stage.poseBeat({ minutes: 1260, focus: 'bakery', stage: { placeId: 'bakery', mode: 'wrong_half', progress: 0.2 } }, true)
      stage.poseBeat({ minutes: 1260, focus: 'bakery', stage: { placeId: 'bakery', mode: 'wrong_half', progress: 0.8 } }, true)
      stage.poseBeat({ minutes: 540, focus: 'bakery', stage: { placeId: 'bakery', mode: 'clash', progress: 0.2 } }, true)
      stage.poseBeat({ minutes: 540, focus: 'bakery', stage: { placeId: 'bakery', mode: 'clash', progress: 0.8 } }, true)
      for (const p of [0.02, 0.1, 0.25, 0.5, 0.95]) {
        stage.poseBeat({ minutes: 420, focus: 'bakery', stage: { placeId: 'bakery', mode: 'on_time', progress: p } }, true)
      }
      // Verify Potion Shop stage sign redraws, lamp glow, visitor visibility, all 6 StageModes, and camera preset framing.
      const { createPotionShopStage } = await import('../../src/town')
      const lampShine = vi.fn()
      const boardRedraw = vi.fn()
      const toadPose = vi.fn()
      const visitorVisible = vi.fn()
      const visitorPose = vi.fn()
      const drawnBoards: string[][] = []
      const spiedPotionRoom = {
        ...room,
        lamp: (opts: Parameters<typeof room.lamp>[0]) => ({ ...room.lamp(opts), shine: lampShine }),
        board: (
          size: Parameters<typeof room.board>[0],
          px: Parameters<typeof room.board>[1],
          draw: Parameters<typeof room.board>[2],
          on?: Parameters<typeof room.board>[3],
        ) => {
          const texts: string[] = []
          drawnBoards.push(texts)
          const wrappedDraw: typeof draw = pen => {
            const origFillText = pen.fillText.bind(pen)
            const spyPen = new Proxy(pen, {
              get(target, prop) {
                if (prop === 'fillText') {
                  return (text: string, x: number, y: number, maxWidth?: number) => {
                    texts.push(text)
                    return origFillText(text, x, y, maxWidth)
                  }
                }
                const val = Reflect.get(target, prop)
                return typeof val === 'function' ? val.bind(target) : val
              },
            })
            draw(spyPen)
          }
          const realBoard = room.board(size, px, wrappedDraw, on)
          return {
            ...realBoard,
            redraw: () => {
              boardRedraw()
              realBoard.redraw()
            },
          }
        },
        model: (url: string, opts: Parameters<typeof room.model>[1]) => {
          const madeModel = room.model(url, opts)
          if (url.includes('/toad/') && url.includes('variant=shopper')) return { ...madeModel, pose: toadPose }
          if (url.includes('/penguin/') && url.includes('variant=shopper'))
            return { ...madeModel, visible: visitorVisible, pose: visitorPose }
          return madeModel
        },
      }
      const potionStage = createPotionShopStage(
        spiedPotionRoom,
        TURN_THE_DAY_TOWN.buildings.find(b => b.building_type === 'potion_shop')!,
      )
      expect(drawnBoards).toEqual([['CLOSED'], ['CLOSED']])
      potionStage.update(300, 'idle', 0, 0.1) // closed at night -> glow 4
      expect(lampShine).toHaveBeenLastCalledWith(4)
      expect(boardRedraw).toHaveBeenCalledTimes(0)
      expect(toadPose).toHaveBeenLastCalledWith('sleep', expect.any(Number))
      expect(visitorVisible).toHaveBeenLastCalledWith(false)
      potionStage.update(480, 'idle', 0, 0.1) // closed in daytime -> glow 0
      expect(lampShine).toHaveBeenLastCalledWith(0)
      potionStage.update(600, 'idle', 0, 0.7) // open in daytime -> glow 6, signs flip OPEN
      expect(lampShine).toHaveBeenLastCalledWith(6)
      expect(boardRedraw).toHaveBeenCalledTimes(2)
      expect(drawnBoards.map(b => b.at(-1))).toEqual(['OPEN', 'OPEN'])
      expect(toadPose).toHaveBeenLastCalledWith('idle', expect.any(Number))
      expect(visitorVisible).toHaveBeenLastCalledWith(true)
      potionStage.update(1050, 'idle', 0, 0.1) // open at dusk -> glow 14
      expect(lampShine).toHaveBeenLastCalledWith(14)
      potionStage.update(1140, 'idle', 0, 0.1) // dusk brewing -> stir, signs flip CLOSED
      expect(boardRedraw).toHaveBeenCalledTimes(4)
      expect(drawnBoards.map(b => b.at(-1))).toEqual(['CLOSED', 'CLOSED'])
      expect(toadPose).toHaveBeenLastCalledWith('stir', expect.any(Number))
      expect(visitorVisible).toHaveBeenLastCalledWith(false)
      potionStage.update(360, 'too_early', 0.4, 0.4)
      expect(toadPose).toHaveBeenLastCalledWith('startled', expect.any(Number))
      potionStage.update(660, 'too_late', 0.5, 0.1)
      expect(toadPose).toHaveBeenLastCalledWith('doze', expect.any(Number))
      potionStage.update(1260, 'wrong_half', 0.2, 0.7)
      expect(toadPose).toHaveBeenLastCalledWith('float', expect.any(Number))
      potionStage.update(1260, 'wrong_half', 0.8, 0.1)
      potionStage.update(540, 'clash', 0.2, 0.3)
      expect(toadPose).toHaveBeenLastCalledWith('startled', expect.any(Number))
      potionStage.update(540, 'clash', 0.8, 0.1)
      expect(toadPose).toHaveBeenLastCalledWith('nudge', expect.any(Number))
      for (const p of [0.02, 0.1, 0.21, 0.3, 0.5, 0.85]) potionStage.update(540, 'on_time', p, 0.1)
      expect(toadPose).toHaveBeenLastCalledWith('pleased', expect.any(Number))
      stage.poseBeat({ minutes: 540, focus: 'potion_shop', stage: { placeId: 'potion_shop', mode: 'on_time', progress: 0.4 } }, true)
      stage.step(0.1)

      // Exercise Clock Tower Square (Wick), Market Stall (Gideon), Bandstand (Percy & Kip), and Station (Cinder) stages across all 6 modes + idle states.
      const { createBandstandStage, createHangingSign, createMarketStage, createSquareStage, createStationStage } =
        await import('../../src/town')
      const customSign = createHangingSign(room, { at: [0, 5, 0], openBg: '#2b547e', openText: 'ALL ABOARD', closedText: 'WAITING' })
      customSign.setOpen(true)
      const lampGlow = vi.fn()
      const testLamps = TURN_THE_DAY_TOWN.lamps.map(pos => ({ pos, bulbPos: [pos[0], pos[1] + 3.35, pos[2]] as const, setGlow: lampGlow }))
      const sparkVisCalls: boolean[] = []
      const baseAdd = room.add.bind(room)
      const squareStage = createSquareStage(
        {
          ...room,
          add: (shape, opts) => {
            const b = baseAdd(shape, opts)
            if (shape === 'ball' && opts.colour === '#ffe28f') {
              const origVis = b.visible
              return {
                ...b,
                visible: v => {
                  sparkVisCalls.push(v)
                  origVis(v)
                },
              }
            }
            return b
          },
        },
        TURN_THE_DAY_TOWN.buildings.find(b => b.building_type === 'clock_tower')!,
        testLamps,
      )
      squareStage.update(600, 'idle', 0, 0.1)
      squareStage.update(1140, 'idle', 0, 0.1)
      squareStage.update(1140, 'idle', 0, 3.0)
      for (const p of [0.05, 0.25, 0.5, 0.85]) squareStage.update(1140, 'on_time', p, 0.1)
      expect(lampGlow).toHaveBeenLastCalledWith(1)
      expect(sparkVisCalls.filter(Boolean).length).toBeGreaterThan(0)
      // Rewinding within on_time expires active sparks (visible(false)) and re-emits them (visible(true)) as lamps relight.
      sparkVisCalls.length = 0
      squareStage.update(1140, 'on_time', 0.1, 0.1)
      expect(sparkVisCalls).toContain(false)
      sparkVisCalls.length = 0
      squareStage.update(1140, 'on_time', 0.3, 0.1)
      expect(sparkVisCalls).toContain(true)
      squareStage.update(960, 'too_early', 0.2, 0.1)
      squareStage.update(960, 'too_early', 0.8, 0.1)
      squareStage.update(1260, 'too_late', 0.1, 0.1)
      squareStage.update(1260, 'too_late', 0.35, 0.1)
      squareStage.update(1260, 'too_late', 0.7, 0.5)
      squareStage.update(420, 'wrong_half', 0.2, 0.1)
      squareStage.update(420, 'wrong_half', 0.8, 0.5)
      squareStage.update(1140, 'clash', 0.2, 0.1)
      squareStage.update(1140, 'clash', 0.8, 0.3)

      const marketStage = createMarketStage(
        room,
        TURN_THE_DAY_TOWN.buildings.find(b => b.building_type === 'market_stall')!,
      )
      marketStage.update(300, 'idle', 0, 0.1)
      marketStage.update(600, 'idle', 0, 0.1)
      for (const p of [0.02, 0.1, 0.21, 0.3, 0.5, 0.85]) marketStage.update(480, 'on_time', p, 0.1)
      marketStage.update(1140, 'on_time', 0.5, 0.1)
      marketStage.update(300, 'too_early', 0.4, 0.1)
      marketStage.update(600, 'too_late', 0.4, 0.1)
      marketStage.update(1200, 'wrong_half', 0.2, 0.1)
      marketStage.update(1200, 'wrong_half', 0.8, 0.1)
      marketStage.update(480, 'clash', 0.2, 0.1)
      marketStage.update(480, 'clash', 0.5, 0.05)
      marketStage.update(480, 'clash', 0.8, 0.35)

      const puffVisByColour = new Map<string, boolean[]>()
      const watchPuffs = (colours: readonly string[]) => {
        for (const c of colours) puffVisByColour.set(c, [])
        return {
          ...room,
          add: (shape: Parameters<typeof room.add>[0], opts: Parameters<typeof room.add>[1]) => {
            const b = baseAdd(shape, opts)
            const log = shape === 'ball' && opts.colour ? puffVisByColour.get(opts.colour) : undefined
            if (log) {
              const origVis = b.visible
              return {
                ...b,
                visible: (v: boolean) => {
                  log.push(v)
                  origVis(v)
                },
              }
            }
            return b
          },
        }
      }
      const bandstandStage = createBandstandStage(
        watchPuffs(['#ffe07a', '#f5e7c4']),
        TURN_THE_DAY_TOWN.buildings.find(b => b.building_type === 'bandstand')!,
      )
      bandstandStage.update(600, 'idle', 0, 0.1)
      bandstandStage.update(1140, 'idle', 0, 0.1)
      for (const p of [0.05, 0.3, 0.55, 0.85]) bandstandStage.update(660, 'on_time', p, 0.4)
      expect(puffVisByColour.get('#ffe07a')!).toContain(true)
      puffVisByColour.get('#ffe07a')!.length = 0
      bandstandStage.update(660, 'on_time', 0.1, 0.1) // rewind clears puffs
      expect(puffVisByColour.get('#ffe07a')!).toContain(false)
      bandstandStage.update(540, 'too_early', 0.2, 0.1)
      bandstandStage.update(540, 'too_early', 0.8, 0.1)
      bandstandStage.update(780, 'too_late', 0.5, 0.1)
      bandstandStage.update(1380, 'wrong_half', 0.2, 0.1)
      bandstandStage.update(1380, 'wrong_half', 0.8, 0.1)
      const impactLog = puffVisByColour.get('#f5e7c4')!
      impactLog.length = 0
      for (const p of [0.05, 0.18, 0.3, 0.55]) bandstandStage.update(690, 'clash', p, 0.1)
      expect(impactLog.filter(Boolean).length).toBe(6)
      impactLog.length = 0
      bandstandStage.update(690, 'clash', 0.55, 0.1) // second tick after hit skips duplicate burst
      expect(impactLog.filter(Boolean).length).toBe(0)
      impactLog.length = 0
      bandstandStage.update(690, 'clash', 0.1, 0.1) // rewind clears puffs and resets kicked
      expect(impactLog).toContain(false)
      impactLog.length = 0
      bandstandStage.update(690, 'clash', 0.55, 0.1) // advancing again re-emits clash burst
      expect(impactLog.filter(Boolean).length).toBe(6)
      bandstandStage.update(300, 'idle', 0, 0.1)

      const trainFixture = TURN_THE_DAY_TOWN.fixtures.find(f => f.etch_name === 'steam train')!
      const trainStub = room.model(etchModelUrl('steam train'), {
        at: [...trainFixture.at],
        turn: trainFixture.turn,
        scale: trainFixture.scale,
        instead: () => undefined,
      })
      const trainPlaceSpy = vi.spyOn(trainStub, 'place')
      const stationStage = createStationStage(
        watchPuffs(['#f0f0eb', '#d9d4cc']),
        TURN_THE_DAY_TOWN.buildings.find(b => b.building_type === 'station')!,
        trainStub,
        trainFixture,
      )
      stationStage.update(600, 'idle', 0, 0.1)
      stationStage.update(1140, 'idle', 0, 0.1)
      for (const p of [0.05, 0.2, 0.42, 0.55, 0.85]) stationStage.update(840, 'on_time', p, 0.3)
      stationStage.update(1140, 'on_time', 0.5, 0.3)
      expect(puffVisByColour.get('#f0f0eb')!).toContain(true)
      puffVisByColour.get('#f0f0eb')!.length = 0
      stationStage.update(840, 'on_time', 0.1, 0.1) // rewind clears puffs
      expect(puffVisByColour.get('#f0f0eb')!).toContain(false)
      stationStage.update(600, 'too_early', 0.4, 0.1)
      stationStage.update(300, 'too_early', 0.4, 0.1)
      stationStage.update(960, 'too_late', 0.2, 0.45)
      stationStage.update(1140, 'too_late', 0.6, 0.1)
      stationStage.update(120, 'wrong_half', 0.2, 0.1)
      stationStage.update(120, 'wrong_half', 0.8, 0.1)
      const clashSteamLog = puffVisByColour.get('#d9d4cc')!
      clashSteamLog.length = 0
      stationStage.update(900, 'clash', 0.1, 0.25)
      stationStage.update(900, 'clash', 0.5, 0.1)
      expect(clashSteamLog).toContain(true)
      clashSteamLog.length = 0
      stationStage.update(900, 'clash', 0.05, 0.25) // rewind clears puffs
      expect(clashSteamLog).toContain(false)
      stationStage.update(600, 'idle', 0, 0.1)
      expect(trainPlaceSpy).toHaveBeenLastCalledWith(...trainFixture.at)
      trainPlaceSpy.mockRestore()

      // Exercise setView presets and orbit clamping.
      stage.setView('bakery', 0)
      stage.setView('square', 0)
      stage.setView('market_stall', 0)
      stage.setView('bandstand', 0)
      stage.setView('station', 0)
      // Ensure unlocked level 1 omits Market, Bandstand, and Station stage props, while level >= 7 registers all of them and their fallbacks.
      const lockedModelSpy = vi.spyOn(room, 'model')
      openTown(room, TURN_THE_DAY_TOWN, 1)
      expect(lockedModelSpy.mock.calls.some(([url]) => url.includes('/carrot/'))).toBe(false)
      expect(lockedModelSpy.mock.calls.some(([url]) => url.includes('/drum/'))).toBe(false)
      expect(lockedModelSpy.mock.calls.some(([url]) => url.includes('/suitcase/'))).toBe(false)
      lockedModelSpy.mockRestore()
      const aspectSpy = vi.spyOn(room, 'aspect').mockReturnValue(0.6)
      stage.poseBeat({ minutes: 1140, focus: 'square', stage: { placeId: 'square', mode: 'on_time', progress: 0.4 } }, true)
      aspectSpy.mockReturnValue(1.8)
      const fovLookSpy = vi.spyOn(room, 'look')
      stage.step(0.1)
      expect(fovLookSpy).toHaveBeenCalledWith(expect.objectContaining({ fov: 40 }), 0)
      stage.step(0.1)
      fovLookSpy.mockClear()
      stage.setView('sky', 0.45)
      stage.step(0.1)
      expect(fovLookSpy).toHaveBeenCalledTimes(1)
      expect(fovLookSpy).toHaveBeenCalledWith(expect.objectContaining({ fov: 62 }), 0.45)
      fovLookSpy.mockRestore()
      aspectSpy.mockRestore()
      const marketAddSpy = vi.spyOn(room, 'add')
      const fullTown = openTown(room, TURN_THE_DAY_TOWN, 7)
      fullTown.poseBeat({ minutes: 480, focus: 'market_stall', stage: { placeId: 'market_stall', mode: 'on_time', progress: 0.5 } }, true)
      fullTown.poseBeat({ minutes: 660, focus: 'bandstand', stage: { placeId: 'bandstand', mode: 'clash', progress: 0.5 } }, true)
      fullTown.poseBeat({ minutes: 840, focus: 'station', stage: { placeId: 'station', mode: 'on_time', progress: 0.3 } }, true)
      await vi.waitFor(() => {
        fresh.step(0.1)
        expect(marketAddSpy.mock.calls.some(([shape, options]) => shape === 'box' && options.colour === '#f2e8d4')).toBe(true)
        expect(marketAddSpy.mock.calls.some(([shape, options]) => shape === 'box' && options.colour === '#d97828')).toBe(true)
        expect(marketAddSpy.mock.calls.some(([shape, options]) => shape === 'ball' && options.colour === '#ebd3aa')).toBe(true)
        expect(marketAddSpy.mock.calls.some(([shape, options]) => shape === 'cone' && options.colour === '#8f4f3c')).toBe(true)
        expect(marketAddSpy.mock.calls.some(([shape, options]) => shape === 'post' && options.colour === '#c44536')).toBe(true)
        expect(marketAddSpy.mock.calls.some(([shape, options]) => shape === 'box' && options.colour === '#6e4d32')).toBe(true)
      }, SLOW)
      marketAddSpy.mockRestore()
      fullTown.reset()
      stage.reset()
      const presetLookSpy = vi.spyOn(room, 'look')
      stage.setView('potion_shop', 0)
      const potionPlace = TURN_THE_DAY_TOWN.places.potion_shop!
      expect(presetLookSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ from: potionPlace.camera_spot, at: potionPlace.camera_look_at }),
        0,
      )
      presetLookSpy.mockRestore()
      stage.setView('east', 0)
      stage.setView('west', 0)
      stage.setView('sky', 0)
      stage.setView('overview', 0)
      stage.orbit(45, 200)
      stage.orbit(-45, -200)
      // Calling poseBeat twice with same focus skips redundant look transitions; snap=true snaps immediately; omitted walker resets deterministically; distinct badge colours create distinct beacons.
      stage.reset()
      stage.focusPlace('no_such_place')
      const lookSpy = vi.spyOn(room, 'look')
      stage.poseBeat({
        minutes: 1200,
        focus: 'bakery',
        walker: { fromNode: 'sq_center', toNode: 'sq_center', progress: 0.5, mood: 'yawn' },
        badge: { placeId: 'bakery', colour: '#34a853' },
      })
      stage.poseBeat({
        minutes: 1210,
        focus: 'bakery',
        walker: { fromNode: 'sq_center', toNode: 'sq_center', progress: 0.5, mood: 'pleased' },
        badge: { placeId: 'bakery', colour: '#34a853' },
      })
      expect(lookSpy).toHaveBeenCalledTimes(1)
      // Manual camera preset stays active while the same story beat continues.
      stage.setView('sky', 0)
      expect(lookSpy).toHaveBeenCalledTimes(2)
      stage.poseBeat({
        minutes: 1215,
        focus: 'bakery',
        walker: { fromNode: 'sq_center', toNode: 'sq_center', progress: 0.5, mood: 'pleased' },
        badge: { placeId: 'bakery', colour: '#34a853' },
      })
      expect(lookSpy).toHaveBeenCalledTimes(2)
      stage.poseBeat(
        {
          minutes: 900,
          focus: 'bakery',
          badge: { placeId: 'bakery', colour: '#d64040' },
        },
        true,
      )
      expect(lookSpy).toHaveBeenCalledTimes(3)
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
    fireEvent.pointerUp(dial, { pointerId: 1 })
    // Hour label pointerDown stops propagation so minute drag never fires, and click preserves minutes.
    onChange.mockClear()
    fireEvent.pointerDown(screen.getByText('2'), { clientX: 200, clientY: 80, pointerId: 1 })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('2'))
    expect(onChange).toHaveBeenLastCalledWith(14 * 60 + 45)
    // Step 60 with halves && isEvening: click moves forward 2 hours, dragging past 12 flips PM -> AM / AM -> PM automatically.
    rerender(<ClockDial minutes={13 * 60} step={60} halves={true} disabled={false} visualHint="snail_hare" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 200, clientY: 120, pointerId: 2 })
    expect(onChange).toHaveBeenLastCalledWith(15 * 60)
    fireEvent.pointerUp(dial, { pointerId: 2 })
    // Click directly at 11 o'clock then drag clockwise across 12 -> 12:00 pm -> 1:00 pm, then counter-clockwise back across 12 -> 11:00 am.
    rerender(<ClockDial minutes={11 * 60} step={60} halves={true} disabled={false} visualHint="none" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 120 - 40, clientY: 120 - 69, pointerId: 6 }) // 11 o'clock
    expect(onChange).toHaveBeenLastCalledWith(11 * 60)
    // Second finger down, move, up, cancel, and lost capture are ignored while pointer 6 owns the drag.
    onChange.mockClear()
    fireEvent.pointerDown(dial, { clientX: 200, clientY: 120, pointerId: 99 })
    fireEvent.pointerMove(dial, { clientX: 200, clientY: 120, pointerId: 99 })
    fireEvent.pointerUp(dial, { pointerId: 99 })
    fireEvent.pointerCancel(dial, { pointerId: 99 })
    fireEvent.lostPointerCapture(dial, { pointerId: 99 })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.pointerMove(dial, { clientX: 120, clientY: 40, pointerId: 6 }) // 12 o'clock -> 12:00 pm
    expect(onChange).toHaveBeenLastCalledWith(12 * 60)
    fireEvent.pointerMove(dial, { clientX: 120 + 40, clientY: 120 - 69, pointerId: 6 }) // 1 o'clock -> 1:00 pm
    expect(onChange).toHaveBeenLastCalledWith(13 * 60)
    fireEvent.pointerMove(dial, { clientX: 120, clientY: 40, pointerId: 6 }) // back to 12 -> 12:00 pm
    expect(onChange).toHaveBeenLastCalledWith(12 * 60)
    fireEvent.pointerMove(dial, { clientX: 120 - 40, clientY: 120 - 69, pointerId: 6 }) // back to 11 -> 11:00 am
    expect(onChange).toHaveBeenLastCalledWith(11 * 60)
    fireEvent.pointerCancel(dial, { pointerId: 6 })
    onChange.mockClear()
    fireEvent.pointerMove(dial, { clientX: 120, clientY: 40, pointerId: 6 })
    expect(onChange).not.toHaveBeenCalled()
    // Crossing 12 with step=30 (11:30 am -> 12:00 pm -> 12:30 pm) must advance forward into PM, not jump backwards.
    rerender(<ClockDial minutes={11 * 60 + 30} step={30} halves={true} disabled={false} visualHint="none" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 120, clientY: 200, pointerId: 7 }) // :30
    expect(onChange).toHaveBeenLastCalledWith(11 * 60 + 30)
    fireEvent.pointerMove(dial, { clientX: 40, clientY: 120, pointerId: 7 }) // :45 clockwise
    fireEvent.pointerMove(dial, { clientX: 120, clientY: 40, pointerId: 7 }) // :00 clockwise -> 12:00 pm
    expect(onChange).toHaveBeenLastCalledWith(12 * 60)
    fireEvent.pointerMove(dial, { clientX: 200, clientY: 120, pointerId: 7 }) // :15 clockwise
    fireEvent.pointerMove(dial, { clientX: 120, clientY: 200, pointerId: 7 }) // :30 clockwise -> 12:30 pm
    expect(onChange).toHaveBeenLastCalledWith(12 * 60 + 30)
    fireEvent.lostPointerCapture(dial, { pointerId: 7 })
    onChange.mockClear()
    fireEvent.pointerMove(dial, { clientX: 120, clientY: 40, pointerId: 7 })
    expect(onChange).not.toHaveBeenCalled()
    // Drag started between ticks (:15 at 90°) on a 30-minute dial at noon reaches :00 cleanly when dragged back to 12.
    rerender(<ClockDial minutes={12 * 60} step={30} halves={true} disabled={false} visualHint="none" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 200, clientY: 120, pointerId: 10 }) // :15 -> snaps to :30 (750)
    expect(onChange).toHaveBeenLastCalledWith(750)
    fireEvent.pointerMove(dial, { clientX: 120, clientY: 40, pointerId: 10 }) // back to :00 -> 720
    expect(onChange).toHaveBeenLastCalledWith(720)
    fireEvent.pointerUp(dial, { pointerId: 10 })
    // Starting near :45 (270°) wraps across 0 cleanly (covers diff > period/2 in seedCont).
    rerender(<ClockDial minutes={12 * 60} step={30} halves={true} disabled={false} visualHint="none" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 40, clientY: 120, pointerId: 11 }) // :45 -> snaps to 720
    expect(onChange).toHaveBeenLastCalledWith(720)
    fireEvent.pointerMove(dial, { clientX: 51, clientY: 160, pointerId: 11 }) // drag CCW to 240° (:40) -> 11:30 am (690)
    expect(onChange).toHaveBeenLastCalledWith(690)
    fireEvent.pointerUp(dial, { pointerId: 11 })
    // Numeral clicks cross 12 by the shortest path (11:00 am -> click 12 -> 12:00 pm; 12:00 pm -> click 11 -> 11:00 am).
    rerender(<ClockDial minutes={11 * 60} step={60} halves={true} disabled={false} visualHint="none" onChange={onChange} />)
    fireEvent.click(screen.getByText('12'))
    expect(onChange).toHaveBeenLastCalledWith(12 * 60)
    rerender(<ClockDial minutes={12 * 60} step={60} halves={true} disabled={false} visualHint="none" onChange={onChange} />)
    fireEvent.click(screen.getByText('11'))
    expect(onChange).toHaveBeenLastCalledWith(11 * 60)
    // Click across 12 on step>=60 via shortest path (11:00 pm -> 1:00 am; 1:00 am -> 11:00 pm).
    rerender(<ClockDial minutes={23 * 60} step={60} halves={true} disabled={false} visualHint="none" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 120 + 40, clientY: 120 - 69, pointerId: 8 })
    expect(onChange).toHaveBeenLastCalledWith(60)
    fireEvent.pointerUp(dial, { pointerId: 8 })
    rerender(<ClockDial minutes={60} step={60} halves={true} disabled={false} visualHint="none" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 120 - 40, clientY: 120 - 69, pointerId: 9 })
    expect(onChange).toHaveBeenLastCalledWith(23 * 60)
    fireEvent.pointerUp(dial, { pointerId: 9 })
    // Wrap backward across 12 o'clock (0 -> 1425 => -15 min) with halves=false and normal drag.
    rerender(<ClockDial minutes={0} step={15} halves={false} disabled={false} visualHint="none" onChange={onChange} />)
    fireEvent.pointerDown(dial, { clientX: 40, clientY: 120, pointerId: 3 })
    expect(onChange).toHaveBeenLastCalledWith(1425)
    fireEvent.pointerUp(dial, { pointerId: 3 })
    fireEvent.pointerDown(dial, { clientX: 200, clientY: 120, pointerId: 4 })
    expect(onChange).toHaveBeenLastCalledWith(15)
    fireEvent.pointerUp(dial, { pointerId: 4 })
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
    const linkedView = await openDay(linked, { level: 6 })
    fireEvent.keyDown(document.body, { key: '1' })
    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    fireEvent.keyDown(document.body, { key: '2' })
    fireEvent.click(screen.getByRole('button', { name: 'Pull the lever' }))
    stepSeconds(12)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mend loose bells' })).toBeInTheDocument(), SLOW)
    expect(screen.getByRole('button', { name: /Bell 1 locked/ })).toBeDisabled()
    linkedView.unmount()

    // On a halves=false level (Milk and books), Ask Dot with milk hung, library empty, and clock at 10 pm must NOT say "All bells look ready".
    const books: Day = {
      id: 'time-books',
      name: 'Milk and books',
      bells: [
        { job: 'The milk comes', says: 'The milk comes at seven.', answer: 420, ask: 'at', ticket: '', to: null, gap: 0 },
        { job: 'The library opens', says: 'The library opens at ten.', answer: 600, ask: 'at', ticket: '', to: null, gap: 0 },
      ],
      step: 60,
      halves: false,
      start: 420,
      steps: 1,
    }
    const booksView = await openDay(books, { level: 1 })
    fireEvent.keyDown(document.body, { key: '1' }) // hang milk at 7 am
    for (let i = 0; i < 15; i += 1) fireEvent.keyDown(document.body, { key: 'ArrowUp' }) // advance to 10 pm (1320)
    expect(screen.getByTestId('clock-readout')).toHaveTextContent('10:00')
    fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
    expect(screen.getByRole('status')).not.toHaveTextContent('All bells look ready')
    booksView.unmount()

    // WebGPU fallback drives playback via rAF, finishes, and exposes unsaved retry when PUT fails; Flashtap hides Games button.
    const base = made.runs[0] as unknown as RunOut
    mock.runs.set(19, { ...base, id: 19 })
    server.use(reportGoFails)
    let rafId = 0
    const rafQueue = new Map<number, FrameRequestCallback>()
    let fakeNow = 0
    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow)
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = ++rafId
      rafQueue.set(id, cb)
      return id
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafQueue.delete(id)
    })
    try {
      const fb = renderRoutes([{ path: '/', element: <TurnTheDayView webgpuAvailable={false} onExit={() => undefined} /> }], {
        route: '/?run=19&from=flashtap',
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Let’s go!' }, SLOW))
      expect(await screen.findByText('Playing in clock mode (3D view needs WebGPU).', undefined, SLOW)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Games' })).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
      fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
      fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
      fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
      fireEvent.click(screen.getByRole('button', { name: 'Pull the lever' }))
      for (let i = 0; i < 160 && rafQueue.size > 0; i += 1) {
        const pending = [...rafQueue.values()]
        rafQueue.clear()
        fakeNow += 100
        act(() => {
          for (const cb of pending) cb(fakeNow)
        })
      }
      expect(await screen.findByRole('button', { name: 'Next day' }, SLOW)).toBeInTheDocument()
      expect(await screen.findByText('That day was not saved yet.', undefined, SLOW)).toBeInTheDocument()
      server.resetHandlers()
      fireEvent.click(screen.getByRole('button', { name: 'Save it again' }))
      await waitFor(() => expect(screen.queryByText('That day was not saved yet.')).not.toBeInTheDocument(), SLOW)
      expect(mock.runs.get(19)!.puzzles[0]!.helped).toBe(true)
      // Flashtap on final puzzle does not advance into Free day.
      fb.unmount()
      mock.runs.set(20, { ...base, id: 20, puzzles: base.puzzles.map((p, idx) => ({ ...p, tries: Number(idx < 4), done: idx < 4 })) })
      renderRoutes([{ path: '/', element: <TurnTheDayView webgpuAvailable={false} onExit={() => undefined} /> }], {
        route: '/?run=20&from=flashtap',
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Let’s go!' }, SLOW))
      await screen.findByText('Playing in clock mode (3D view needs WebGPU).', undefined, SLOW)
      fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
      fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
      fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
      fireEvent.click(screen.getByRole('button', { name: 'Ask Dot' }))
      fireEvent.click(screen.getByRole('button', { name: 'Pull the lever' }))
      for (let i = 0; i < 160 && rafQueue.size > 0; i += 1) {
        const pending = [...rafQueue.values()]
        rafQueue.clear()
        fakeNow += 100
        act(() => {
          for (const cb of pending) cb(fakeNow)
        })
      }
      await waitFor(() => expect(mock.runs.get(20)!.puzzles[4]!.done).toBe(true), SLOW)
      expect(screen.queryByText('Free day')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Next day' })).not.toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('fetches the read-only Market World slice live, gates input until ready, and falls back cleanly when unreachable', async () => {
    const liveTownName = 'Live Slice Square'
    let releaseSlice!: () => void
    const sliceGate = new Promise<void>(resolve => {
      releaseSlice = resolve
    })
    server.use(
      http.get('*/api/world/slices/turn-the-day', async () => {
        await sliceGate
        return HttpResponse.json({ ...sliceJson, town: { ...sliceJson.town, name: liveTownName } })
      }),
    )
    vi.mocked(openTown).mockClear()
    const live = renderRoutes([{ path: '/', element: <TurnTheDayView onExit={() => undefined} /> }], {
      route: '/?player=2',
    })
    // While the slice fetch is pending, Free day is disabled and keyboard controls are inert.
    fireEvent.click(await screen.findByRole('button', { name: 'Chapters' }, SLOW))
    expect(screen.getByRole('button', { name: 'Free day' })).toBeDisabled()
    for (const key of ['1', '2', '3', '4', '5', 'Enter']) fireEvent.keyDown(document.body, { key })
    releaseSlice()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Free day' })).toBeEnabled(), SLOW)
    await waitFor(() => expect(openTown).toHaveBeenCalled(), SLOW)
    expect(vi.mocked(openTown).mock.calls[0]![1].name).toBe(liveTownName)
    live.unmount()

    server.use(worldTurnTheDaySliceError)
    vi.mocked(openTown).mockClear()
    renderRoutes([{ path: '/', element: <TurnTheDayView onExit={() => undefined} /> }], {
      route: '/?player=2',
    })
    expect(await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)).toBeInTheDocument()
    await waitFor(() => expect(openTown).toHaveBeenCalled(), SLOW)
    expect(vi.mocked(openTown).mock.calls[0]![1]).toBe(TURN_THE_DAY_TOWN)
  })
})
