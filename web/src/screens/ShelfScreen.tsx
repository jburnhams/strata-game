// The one question: "Who is playing, and which game should we open?" Lets families pick or add a
// privacy-safe player profile (nickname + Etch child-vivid avatar), launch any registered game at a
// chosen mode/pack, and inspect family best scores.
import { useQuery, useQueryClient } from '@tanstack/react-query'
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
import { api, cardUrl, cardVideoUrl, etchPictureUrl, keys, profileLimits, profileProblem, type ProfileOut, type ScoreOut } from '../api'
import { AVATAR_CHOICES, findGame, type GameDefinition, GAMES, type LaunchAction } from '../games/registry'
import { SHELF } from '../static/shelf'
import { ShelfCard, ShelfGrid } from './Shelf'

// The same order, words and drafts as the public shelf, then the games that are only at home.
const SHELVES: readonly { heading?: string; games: readonly (GameDefinition & { summary: string })[] }[] = [
  { games: SHELF.filter(game => !game.draft).map(game => ({ ...findGame(game.slug)!, summary: game.summary })) },
  { heading: 'Draft games', games: SHELF.filter(game => game.draft).map(game => ({ ...findGame(game.slug)!, summary: game.summary })) },
  { heading: 'Only at home', games: GAMES.filter(game => !SHELF.some(shelved => shelved.slug === game.slug)) },
]

export function ShelfScreen() {
  const queryClient = useQueryClient()
  const undoable = useUndoable()
  const primaryGame = GAMES[0]!
  const [selectedProfile, setSelectedProfile] = useSearchParam<string>('player', { default: '' })
  const profilesLoad = useLoad({ queryKey: keys.profiles, queryFn: () => api.get('/api/profiles') })
  const scoresLoad = useLoad({
    queryKey: keys.scores(primaryGame.slug),
    queryFn: () => api.get('/api/games/{game_slug}/scores', { path: { game_slug: primaryGame.slug } }),
  })

  const visibleProfiles = profilesLoad.status === 'ready' ? profilesLoad.data.filter(p => !undoable.isRemoved(String(p.id))) : []
  const activeProfile = visibleProfiles.find(p => String(p.id) === selectedProfile) ?? visibleProfiles[0]
  // Extra to the shelf: with none to be had, the games are still there to play.
  const progressLoad = useQuery({
    queryKey: keys.progress(activeProfile?.id ?? 0),
    queryFn: () => api.get('/api/profiles/{profile_id}/progress', { path: { profile_id: activeProfile!.id } }),
    enabled: activeProfile !== undefined,
  })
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
          await queryClient.invalidateQueries({ queryKey: keys.scores(primaryGame.slug) })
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
        scope="Internal games built on strata-etch and strata-taxonomy"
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
        {SHELVES.map(shelf => {
          // Under the shelf's own heading where it has one, so no level is skipped.
          const Title = shelf.heading ? 'h4' : 'h3'
          return (
            <div key={shelf.heading ?? 'ready'} className="grid gap-4">
              {shelf.heading && <h3 className="type-heading">{shelf.heading}</h3>}
              <ShelfGrid>
                {shelf.games.map(game => {
                  const reached = progressLoad.data?.find(found => found.game_slug === game.slug)
                  const playerQuery = activeProfile ? `&player=${activeProfile.id}` : ''
                  const address = ({ mode, pack }: LaunchAction) => `/games/${game.slug}?mode=${mode}&pack=${pack}${playerQuery}`
                  return (
                    <ShelfCard
                      key={game.slug}
                      to={launchBlocked ? undefined : address(game.launchActions[0]!)}
                      picture={cardUrl(game.slug)}
                      video={cardVideoUrl(game.slug)}
                      spare={etchPictureUrl(game.coverName, 128)}
                      summary={game.summary}
                    >
                      {/* The picture carries the title; this says it to a screen reader. */}
                      <Title className="sr-only">{game.title}</Title>
                      {reached && (
                        <p className="type-caption">
                          {activeProfile!.name} is at level {reached.level} of {reached.levels}: {reached.name}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {game.launchActions.map((action, actionIndex) => {
                          // One filled button on the screen: the first game's.
                          const variant = game.slug === SHELF[0].slug && actionIndex === 0 ? 'default' : 'outline'
                          return launchBlocked ? (
                            <Button key={action.label} variant={variant} disabled>
                              {action.label}
                            </Button>
                          ) : (
                            <ButtonLink key={action.label} variant={variant} to={address(action)}>
                              {action.label}
                            </ButtonLink>
                          )
                        })}
                      </div>
                    </ShelfCard>
                  )
                })}
              </ShelfGrid>
            </div>
          )
        })}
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
          Family bests
        </h2>
        <DataView
          state={scoresLoad}
          isEmpty={rows => rows.length === 0}
          skeleton={<Skeleton className="h-32 w-full" />}
          empty={<EmptyState title="No scores yet">Scores appear here once a game reports them.</EmptyState>}
        >
          {rows => <DataTable caption="Scores" columns={scoreColumns} rows={rows} rowKey={r => String(r.id)} />}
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
