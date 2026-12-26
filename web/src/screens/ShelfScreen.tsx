// The one question: "Who is playing, and which game should we open?" Lets families pick or add a
// privacy-safe player profile (nickname + Etch child-vivid avatar), launch any registered game at a
// chosen mode/pack, and inspect family best scores.
import { useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import {
  AsyncButton,
  Button,
  ButtonLink,
  type Column,
  DataTable,
  DataView,
  EmptyState,
  Field,
  format,
  Input,
  NativeSelect,
  PageHeader,
  RowAction,
  Skeleton,
  UndoBar,
  useAsyncAction,
  useLoad,
  useSearchParam,
  useUndoable,
} from 'strata-react'
import { api, etchPictureUrl, keys, profileLimits, profileProblem, type ProfileOut, type ScoreOut } from '../api'
import { AVATAR_CHOICES } from '../games/boing-box/packs'
import { GAMES } from '../games/registry'

export function ShelfScreen() {
  const queryClient = useQueryClient()
  const undoable = useUndoable()
  const [selectedProfile, setSelectedProfile] = useSearchParam<string>('player', { default: '' })
  const profilesLoad = useLoad({ queryKey: keys.profiles, queryFn: () => api.get('/api/profiles') })
  const scoresLoad = useLoad({
    queryKey: keys.scores('boing-box'),
    queryFn: () => api.get('/api/games/{game_slug}/scores', { path: { game_slug: 'boing-box' } }),
  })

  const visibleProfiles = profilesLoad.status === 'ready' ? profilesLoad.data.filter(p => !undoable.isRemoved(String(p.id))) : []
  const activeProfile = visibleProfiles.find(p => String(p.id) === selectedProfile) ?? visibleProfiles[0]
  const launchBlocked = profilesLoad.status === 'loading' || (profilesLoad.status !== 'ready' && selectedProfile !== '')

  const removeProfile = (p: ProfileOut) =>
    undoable.schedule({
      id: String(p.id),
      ids: [String(p.id)],
      message: `Removed player “${p.name}”.`,
      failure: `“${p.name}” is back: removing the player did not go through.`,
      commit: async () => {
        try {
          await api.delete('/api/profiles/{profile_id}', { path: { profile_id: p.id } })
        } finally {
          await queryClient.invalidateQueries({ queryKey: keys.profiles })
          await queryClient.invalidateQueries({ queryKey: keys.scores('boing-box') })
          await queryClient.invalidateQueries({ queryKey: keys.system })
        }
      },
    })

  const scoreColumns: Column<ScoreOut>[] = [
    { key: 'player', header: 'Player', cell: row => row.profile_name },
    { key: 'mode', header: 'Mode', cell: row => row.mode },
    { key: 'pack', header: 'Pack', cell: row => row.pack },
    { key: 'score', header: 'Score', numeric: true, value: row => row.score, cell: row => format.integer(row.score) },
    { key: 'created', header: 'When', hideBelow: 'sm', cell: row => format.dateTime(row.created) },
  ]

  return (
    <>
      <PageHeader
        title="Games"
        scope="Internal games built on ignifx and strata-etch"
        finding={
          profilesLoad.status === 'ready'
            ? {
                text: activeProfile ? `Playing as ${activeProfile.name}.` : 'Play as a guest, or add a player below to save scores.',
              }
            : undefined
        }
      />

      <section aria-labelledby="games-list" className="grid gap-4">
        <h2 id="games-list" className="type-heading">
          Choose a game
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {GAMES.map(game => {
            const playerQuery = activeProfile ? `&player=${activeProfile.id}` : ''
            return (
              <article key={game.slug} className="grid gap-4 rounded-surface border border-border bg-card p-5">
                <div className="flex items-center gap-4">
                  <img
                    src={etchPictureUrl(game.coverName, 128)}
                    alt={game.title}
                    width={64}
                    height={64}
                    className="size-16 shrink-0 object-contain"
                  />
                  <div className="grid gap-1">
                    <h3 className="type-title">{game.title}</h3>
                    <p className="type-body-sm text-muted-foreground">{game.summary}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {launchBlocked ? (
                    <>
                      <Button variant="default" disabled>
                        Play Little (age 4)
                      </Button>
                      <Button variant="outline" disabled>
                        Toybox
                      </Button>
                      <Button variant="outline" disabled>
                        Classic
                      </Button>
                      <Button variant="outline" disabled>
                        Bouncy Fruit
                      </Button>
                    </>
                  ) : (
                    <>
                      <ButtonLink variant="default" to={`/games/${game.slug}?mode=little&pack=animals${playerQuery}`}>
                        Play Little (age 4)
                      </ButtonLink>
                      <ButtonLink variant="outline" to={`/games/${game.slug}?mode=toybox&pack=animals${playerQuery}`}>
                        Toybox
                      </ButtonLink>
                      <ButtonLink variant="outline" to={`/games/${game.slug}?mode=classic&pack=animals${playerQuery}`}>
                        Classic
                      </ButtonLink>
                      <ButtonLink variant="outline" to={`/games/${game.slug}?mode=bouncy&pack=fruit${playerQuery}`}>
                        Bouncy Fruit
                      </ButtonLink>
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section aria-labelledby="players" className="grid gap-4">
        <h2 id="players" className="type-heading">
          Players
        </h2>
        <DataView
          state={profilesLoad.status === 'ready' ? { ...profilesLoad, data: visibleProfiles } : profilesLoad}
          isEmpty={items => items.length === 0}
          skeleton={<Skeleton className="h-20 w-full" />}
          empty={<EmptyState title="No players yet">Add a nickname and avatar below to keep personal bests and scores.</EmptyState>}
        >
          {items => (
            <ul aria-label="Players" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map(p => {
                const chosen = activeProfile?.id === p.id
                return (
                  <li key={p.id} className="flex items-center gap-3 rounded-surface border border-border bg-card p-3">
                    <button
                      type="button"
                      aria-pressed={chosen}
                      onClick={() => setSelectedProfile(String(p.id))}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <img src={etchPictureUrl(p.avatar, 64)} alt="" width={40} height={40} className="size-10 shrink-0 object-contain" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate type-label">{p.name}</span>{' '}
                        <span className="block type-caption text-muted-foreground">{chosen ? 'Active player' : 'Switch to player'}</span>
                      </span>
                    </button>
                    <RowAction label="Remove" subject={p.name} onClick={() => removeProfile(p)} />
                  </li>
                )
              })}
            </ul>
          )}
        </DataView>
        <AddPlayerForm />
      </section>

      <section aria-labelledby="leaderboard" className="grid gap-3">
        <h2 id="leaderboard" className="type-heading">
          Family bests (BoingBox)
        </h2>
        <DataView
          state={scoresLoad}
          isEmpty={rows => rows.length === 0}
          skeleton={<Skeleton className="h-32 w-full" />}
          empty={<EmptyState title="No scores yet">Finish a Classic or Bouncy game to appear here.</EmptyState>}
        >
          {rows => <DataTable caption="BoingBox scores" columns={scoreColumns} rows={rows} rowKey={r => String(r.id)} />}
        </DataView>
      </section>
      <UndoBar undoable={undoable} />
    </>
  )
}

function AddPlayerForm() {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState<string>(AVATAR_CHOICES[0])

  const add = useAsyncAction(
    async () => {
      await api.post('/api/profiles', { json: { name: name.trim(), avatar } })
      setName('')
      await queryClient.invalidateQueries({ queryKey: keys.profiles })
      await queryClient.invalidateQueries({ queryKey: keys.system })
    },
    { validate: () => ({ name: profileProblem(name) }) },
  )

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void add.run()
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-xl gap-4 sm:grid-cols-2">
      <Field label="Nickname" hint={`Privacy-safe name, up to ${profileLimits.name} characters.`} error={add.fieldErrors.name}>
        <Input
          value={name}
          onChange={e => {
            setName(e.target.value)
            add.clearFieldError('name')
          }}
          autoComplete="off"
        />
      </Field>
      <Field label="Avatar">
        <NativeSelect value={avatar} onChange={e => setAvatar(e.target.value)}>
          {AVATAR_CHOICES.map(choice => (
            <option key={choice} value={choice}>
              {choice}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <AsyncButton
          type="submit"
          variant="outline"
          phase={add.phase}
          error={add.error}
          labels={{ idle: 'Add player', pending: 'Adding…', done: 'Added' }}
        />
        {add.phase === 'error' && <p className="type-body-sm text-danger">{add.error} Nothing was saved.</p>}
      </div>
    </form>
  )
}
