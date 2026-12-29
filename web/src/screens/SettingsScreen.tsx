import { useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import {
  AsyncButton,
  ColorSchemeChoice,
  DataView,
  EmptyState,
  Field,
  Input,
  NativeSelect,
  PageHeader,
  Skeleton,
  Tabs,
  useAsyncAction,
  useLoad,
} from 'strata-react'
import { api, keys, type Settings } from '../api'
import { choosePicture, HEIGHTS, type PictureChoice, pictureChoice, RATES } from '../engine/picture-choice'

const tabs = [
  { value: 'general', label: 'General' },
  { value: 'picture', label: 'Picture' },
  { value: 'appearance', label: 'Appearance' },
]

export function SettingsScreen() {
  return (
    <>
      <PageHeader title="Settings" scope="Saved on this computer, for every browser that opens the games" />
      <Tabs param="tab" items={tabs} label="Settings">
        {tab => (tab === 'appearance' ? <Appearance /> : tab === 'picture' ? <Picture /> : <General />)}
      </Tabs>
    </>
  )
}

function General() {
  const load = useLoad({ queryKey: keys.settings, queryFn: () => api.get('/api/settings') })
  return (
    <DataView
      state={load}
      isEmpty={() => false}
      skeleton={<Skeleton className="h-48 w-full max-w-xl" />}
      empty={<EmptyState title="No settings">The server sent none.</EmptyState>}
    >
      {s => <SettingsForm current={s} />}
    </DataView>
  )
}

export function SettingsForm({ current }: { current: Settings }) {
  const queryClient = useQueryClient()
  const [defaultLook, setDefaultLook] = useState(current.default_look)

  const save = useAsyncAction(
    async () => {
      await api.put('/api/settings', { json: { default_look: defaultLook.trim() } })
      await queryClient.invalidateQueries({ queryKey: keys.settings })
    },
    {
      validate: () => ({
        default_look: defaultLook.trim() ? undefined : 'Enter a default Etch look, such as child-vivid.',
      }),
    },
  )

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void save.run()
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-xl gap-6">
      <Field label="Default look" hint="Etch look slug for sprites and player avatars." error={save.fieldErrors.default_look}>
        <Input
          value={defaultLook}
          onChange={e => {
            setDefaultLook(e.target.value)
            save.clearFieldError('default_look')
          }}
          autoComplete="off"
        />
      </Field>
      <p className="type-body-sm text-muted-foreground">
        The upstream strata-etch server URL is configured on the server via <code>GAME_ETCH_URL</code>.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <AsyncButton
          type="submit"
          variant="default"
          phase={save.phase}
          error={save.error}
          labels={{ idle: 'Save settings', pending: 'Saving…', done: 'Saved' }}
        />
        {save.phase === 'error' && <p className="type-body-sm text-danger">{save.error} The settings were not changed.</p>}
      </div>
    </form>
  )
}

function Picture() {
  const [choice, setChoice] = useState(pictureChoice)
  const choose = (change: Partial<PictureChoice>) => {
    const next = { ...choice, ...change }
    choosePicture(next)
    setChoice(next)
  }
  return (
    <div className="grid max-w-xl gap-6">
      <Field
        label="Most detail"
        hint="The tallest picture a game draws when it fills the screen. Lower it if a game is slow or goes black."
      >
        <NativeSelect value={choice.height} onChange={e => choose({ height: Number(e.target.value) })}>
          {HEIGHTS.map(height => (
            <option key={height} value={height}>
              {height === 0 ? 'Automatic' : `${height}p`}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Most pictures a second" hint="Fewer is less work for the graphics card.">
        <NativeSelect value={choice.fps} onChange={e => choose({ fps: Number(e.target.value) })}>
          {RATES.map(rate => (
            <option key={rate} value={rate}>
              {rate === 0 ? 'Automatic' : rate}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <p className="type-body-sm text-muted-foreground">Kept in this browser only. A game takes them when it is next opened.</p>
    </div>
  )
}

function Appearance() {
  return (
    <div className="grid max-w-xl gap-3">
      <ColorSchemeChoice legend="Colour scheme" />
      <p className="type-body-sm text-muted-foreground">Kept in this browser only.</p>
    </div>
  )
}
