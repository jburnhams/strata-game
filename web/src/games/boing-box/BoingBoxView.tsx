import { twoD } from '@ignifx/2d'
import { audio } from '@ignifx/audio'
import type { App } from '@ignifx/core'
import { input } from '@ignifx/input'
import { particles } from '@ignifx/particles'
import { particles2D } from '@ignifx/particles-2d'
import { physics2d } from '@ignifx/physics-2d'
import { ArrowRight, RotateCcw, Sparkles, Volume2, VolumeX, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, format, IconButton, ToggleGroup } from 'strata-react'
import { createEtchFetch, etchAssets, HoldToConfirmButton, IgnifxStage } from 'strata-react/game'
import { etchBaseUrl, etchPictureUrl, taxonomyBaseUrl } from '../../api'
import type { GameComponentProps, RunResult } from '../registry'
import { isDarkTheme, stageClearColor, wrapShapesFetch } from '../shapes-atlas'
import { loadWorldCatalog, type WorldConcept } from '../world'
import { MODE_LIST, MODES, type ModeId } from './modes'
import { PACK_LIST, PACKS, type PackDef, type PackId, resolvePackWithWorld } from './packs'
import { BOING_SORTING_LAYERS, type BoingBoxController, type BoingBoxSnapshot, createBoingBoxGame } from './simulation'

export type BindBoingBoxOptions = {
  mode: ModeId
  pack: PackId
  packOverride?: PackDef
  dark?: boolean
  onChange: (snapshot: BoingBoxSnapshot) => void
  onFinishRun?: (run: RunResult) => void
  setController: (controller: BoingBoxController | null) => void
}

/** Wires a BoingBox simulation onto an ignifx app and returns its unmount cleanup. */
export function bindBoingBoxStage(app: App, opts: BindBoingBoxOptions): () => void {
  const activeMode = MODES[opts.mode]
  const controller = createBoingBoxGame(app, {
    mode: opts.mode,
    pack: opts.pack,
    packOverride: opts.packOverride,
    dark: opts.dark,
    onChange: opts.onChange,
    onGameOver: snap => {
      if (activeMode.leaderboard && opts.onFinishRun) {
        opts.onFinishRun({
          mode: snap.mode,
          pack: snap.pack,
          score: snap.score,
          highestTier: snap.highestTier,
          durationS: controller.elapsedSeconds,
        })
      }
    },
  })
  opts.setController(controller)
  return () => {
    controller.dispose()
    opts.setController(null)
  }
}

export function goalMessage(snapshot: BoingBoxSnapshot | null, packTitle: string): string {
  if (!snapshot || snapshot.pieceCount === 0) {
    return `Drop matching ${packTitle.toLowerCase()} together to merge them!`
  }
  if (snapshot.overflowProgress > 0.25) {
    return 'Getting high! Merge pairs to make room.'
  }
  const ev = snapshot.lastEvent
  if (ev?.kind === 'merge') {
    return `${ev.fromName} + ${ev.fromName} → ${ev.toName}! +${format.integer(ev.points)}`
  }
  if (ev?.kind === 'top-merge') {
    return `Big ${ev.name} pair! +${format.integer(ev.points)}`
  }
  if (ev?.kind === 'rescue') {
    return 'Bubble rescue cleared space!'
  }
  return `Click to drop · match two to evolve!`
}

export function BoingBoxView({
  initialMode = 'little',
  initialPack = 'animals',
  defaultLook,
  storage,
  onExit,
  onFinishRun,
  webgpuAvailable,
}: GameComponentProps) {
  const [mode, setMode] = useState<ModeId>((Object.hasOwn(MODES, initialMode) ? initialMode : 'little') as ModeId)
  const [pack, setPack] = useState<PackId>((Object.hasOwn(PACKS, initialPack) ? initialPack : 'animals') as PackId)
  const [muted, setMuted] = useState(false)
  const [dark, setDark] = useState(isDarkTheme)
  const [snapshot, setSnapshot] = useState<BoingBoxSnapshot | null>(null)
  const [showGrownUp, setShowGrownUp] = useState(false)
  const [worldCatalog, setWorldCatalog] = useState<readonly WorldConcept[]>([])
  const controllerRef = useRef<BoingBoxController | null>(null)
  const mutedRef = useRef(muted)
  mutedRef.current = muted
  const darkRef = useRef(dark)
  darkRef.current = dark

  useEffect(() => {
    const sync = () => setDark(isDarkTheme())
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    controllerRef.current?.setDarkTheme(dark)
  }, [dark])

  useEffect(() => {
    let active = true
    void loadWorldCatalog(taxonomyBaseUrl()).then(items => {
      if (active) setWorldCatalog(items)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('button, input, select')) {
        return
      }
      const controller = controllerRef.current
      if (!controller) return
      if (e.key === 'ArrowLeft' || e.key === 'a') {
        controller.nudgeAim(-0.35)
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        controller.nudgeAim(0.35)
      } else if (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter') {
        e.preventDefault()
        controller.drop()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const activeMode = MODES[mode]
  const activePack = useMemo(() => resolvePackWithWorld(PACKS[pack], worldCatalog), [pack, worldCatalog])
  const activeSnapshot = snapshot && snapshot.mode === mode && snapshot.pack === pack ? snapshot : null
  const extensions = useMemo(
    () => [
      twoD({ pixelsPerUnit: 128 }),
      physics2d(),
      particles(),
      particles2D(),
      audio(),
      input(),
      etchAssets({ baseUrl: etchBaseUrl(), defaultLook, isMuted: () => mutedRef.current }),
    ],
    [defaultLook],
  )
  const stageFetch = useMemo(() => wrapShapesFetch(createEtchFetch({ baseUrl: etchBaseUrl() })), [])

  const currentTierIndex = activeSnapshot?.currentTier ?? 0
  const highestTierIndex = activeSnapshot?.highestTier ?? 0
  const currentTier = activePack.tiers[currentTierIndex]!
  const nextTier = activePack.tiers[activeSnapshot?.nextTier ?? 0]!
  const visibleTiers = activePack.tiers.slice(0, activeMode.maxTiers)

  const overlay = activeSnapshot?.gameOver ? (
    <div className="pointer-events-auto grid size-full place-items-center bg-background/80 p-6">
      <div className="grid justify-items-center gap-3 rounded-overlay border border-border bg-card p-6 text-center">
        <h2 className="type-title">Nice playing!</h2>
        <p className="type-body text-muted-foreground">Score: {format.integer(activeSnapshot.score)}</p>
        <Button variant="default" onClick={() => controllerRef.current?.reset()}>
          <RotateCcw aria-hidden />
          Play again
        </Button>
      </div>
    </div>
  ) : undefined

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] gap-2 overflow-hidden bg-background p-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HoldToConfirmButton label="Games" holdingLabel="Hold…" holdMs={1000} onConfirm={onExit} size="sm" />
          <div>
            <h1 className="type-heading leading-tight">BoingBox</h1>
            <p className="type-caption text-muted-foreground">
              {activeMode.title} · {activePack.title}
            </p>
          </div>
        </div>
        <p role="status" className="rounded-surface border border-border bg-card px-3 py-1 type-body-sm text-foreground">
          {goalMessage(activeSnapshot, activePack.title)}
        </p>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-surface border border-border bg-card px-2.5 py-1">
            <img
              src={etchPictureUrl(currentTier.id, 64, defaultLook)}
              alt={currentTier.name}
              width={26}
              height={26}
              className="size-6 object-contain"
            />
            <span className="type-caption text-muted-foreground">Next</span>
            <img
              src={etchPictureUrl(nextTier.id, 64, defaultLook)}
              alt={nextTier.name}
              width={22}
              height={22}
              className="size-5 object-contain"
            />
          </div>
          <div className="rounded-surface border border-border bg-card px-2.5 py-1 text-right tabular-nums">
            <span className="block type-caption leading-none text-muted-foreground">Score</span>
            <span className="type-label">{format.integer(activeSnapshot?.score ?? 0)}</span>
          </div>
          <IconButton label={muted ? 'Turn sound on' : 'Mute sound'} icon={muted ? VolumeX : Volume2} onClick={() => setMuted(m => !m)} />
          <Button size="sm" variant="outline" onClick={() => setShowGrownUp(v => !v)}>
            Grown-ups
          </Button>
        </div>
      </header>

      <div
        className="relative min-h-0"
        onPointerMove={e => {
          const controller = controllerRef.current
          if (!controller) return
          const rect = e.currentTarget.getBoundingClientRect()
          controller.aimAt(controller.pointerToWorldX(e.clientX - rect.left, rect.width, rect.height))
        }}
        onPointerDown={e => {
          if (e.button !== 0 || (e.target instanceof Element && e.target.closest('button, section'))) return
          const rect = e.currentTarget.getBoundingClientRect()
          const controller = controllerRef.current
          if (!controller) return
          controller.aimAt(controller.pointerToWorldX(e.clientX - rect.left, rect.width, rect.height))
          controller.drop()
        }}
        onContextMenu={e => {
          const controller = controllerRef.current
          if (!controller) return
          const canvas = e.currentTarget.querySelector('canvas')
          const rect = e.currentTarget.getBoundingClientRect()
          const scaleX = canvas && rect.width > 0 ? canvas.width / rect.width : 1
          const scaleY = canvas && rect.height > 0 ? canvas.height / rect.height : 1
          if (controller.tapAt((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY)) {
            e.preventDefault()
          }
        }}
      >
        <IgnifxStage
          key={`${mode}-${pack}`}
          label="BoingBox"
          extensions={extensions}
          settings={{
            rendering: { clearColor: stageClearColor(dark) },
            sortingLayers: { sortingLayers: [...BOING_SORTING_LAYERS] },
            physics2d: { gravity: { x: 0, y: activeMode.gravity } },
          }}
          storage={storage}
          fetch={stageFetch}
          muted={muted}
          webgpuAvailable={webgpuAvailable}
          className="size-full min-h-0"
          setup={async app => {
            const cleanup = bindBoingBoxStage(app, {
              mode,
              pack,
              packOverride: activePack,
              dark: darkRef.current,
              onChange: setSnapshot,
              onFinishRun,
              setController: c => {
                controllerRef.current = c
              },
            })
            await controllerRef.current?.ready
            return cleanup
          }}
          overlay={overlay}
        />
        {showGrownUp && !activeSnapshot?.gameOver && (
          <section
            aria-label="Grown-up controls"
            className="absolute top-3 right-3 z-20 grid max-w-md gap-3 rounded-overlay border border-border bg-card p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="type-label">Grown-up controls</h2>
              <IconButton label="Close grown-up controls" icon={X} onClick={() => setShowGrownUp(false)} />
            </div>
            <ToggleGroup
              label="Mode"
              value={mode}
              onChange={v => {
                setSnapshot(null)
                setMode(v as ModeId)
              }}
              options={MODE_LIST.map(m => ({ value: m.id, label: m.title }))}
            />
            <ToggleGroup
              label="Pack"
              value={pack}
              onChange={v => {
                setSnapshot(null)
                setPack(v as PackId)
              }}
              options={PACK_LIST.map(p => ({ value: p.id, label: p.title }))}
            />
          </section>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto" aria-label="Evolution order">
          {visibleTiers.map((tier, index) => {
            const isCurrent = index === currentTierIndex
            const isUnlocked = index <= highestTierIndex
            return (
              <div key={tier.id} className="flex shrink-0 items-center gap-1">
                {index > 0 && <ArrowRight aria-hidden className="size-3.5 text-muted-foreground" />}
                <button
                  type="button"
                  aria-label={activeMode.freePick ? `Pick ${tier.name}` : tier.name}
                  disabled={!activeMode.freePick}
                  onClick={() => controllerRef.current?.setChosenTier(index)}
                  className={
                    isCurrent
                      ? 'rounded-surface border border-primary bg-accent p-1 disabled:cursor-default'
                      : isUnlocked
                        ? 'rounded-surface border border-border bg-card p-1 disabled:cursor-default'
                        : 'rounded-surface border border-border bg-card p-1 opacity-60 disabled:cursor-default'
                  }
                >
                  <img
                    src={etchPictureUrl(tier.id, 64, defaultLook)}
                    alt={tier.name}
                    width={24}
                    height={24}
                    className="size-6 object-contain"
                  />
                </button>
              </div>
            )
          })}
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="outline" onClick={() => controllerRef.current?.shakeBox()}>
            <Sparkles aria-hidden />
            Bounce box
          </Button>
          <Button size="sm" variant="outline" onClick={() => controllerRef.current?.reset()}>
            <RotateCcw aria-hidden />
            Start over
          </Button>
        </div>
      </footer>
    </div>
  )
}
