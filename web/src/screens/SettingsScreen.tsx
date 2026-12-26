import { useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import {
  AsyncButton,
  ColorSchemeChoice,
  DataView,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Skeleton,
  Tabs,
  useAsyncAction,
  useLoad,
} from 'strata-react'
import { api, keys, type Settings } from '../api'

const tabs = [
  { value: 'general', label: 'General' },
  { value: 'appearance', label: 'Appearance' },
]

export function SettingsScreen() {
  return (
    <>
      <PageHeader title="Settings" scope="Saved on this computer, for every browser that opens the games" />
      <Tabs param="tab" items={tabs} label="Settings">
        {tab => (tab === 'appearance' ? <Appearance /> : <General />)}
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
  const [etchUrl, setEtchUrl] = useState(current.etch_url)
  const [defaultLook, setDefaultLook] = useState(current.default_look)

  const save = useAsyncAction(
    async () => {
      await api.put('/api/settings', { json: { etch_url: etchUrl.trim(), default_look: defaultLook.trim() } })
      await queryClient.invalidateQueries({ queryKey: keys.settings })
    },
    {
      validate: () => ({
        etch_url: etchUrl.trim() ? undefined : 'Enter the strata-etch server URL.',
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
      <Field label="Etch server URL" hint="Upstream strata-etch server proxied at /api/etch." error={save.fieldErrors.etch_url}>
        <Input
          value={etchUrl}
          onChange={e => {
            setEtchUrl(e.target.value)
            save.clearFieldError('etch_url')
          }}
          autoComplete="off"
        />
      </Field>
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

function Appearance() {
  return (
    <div className="grid max-w-xl gap-3">
      <ColorSchemeChoice legend="Colour scheme" />
      <p className="type-body-sm text-muted-foreground">Kept in this browser only.</p>
    </div>
  )
}
