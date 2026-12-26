import {
  CompositionBar,
  crossedThreshold,
  format,
  LinkCard,
  LinkCardList,
  type MeterThreshold,
  PageHeader,
  PauseButton,
  SystemPanel,
  useLoad,
  usePoll,
} from 'strata-react'
import { api, type Folder, keys, type SystemStatus } from '../api'

export const diskThresholds: MeterThreshold[] = [
  { at: 0.8, tone: 'warning', label: 'Filling up' },
  { at: 0.95, tone: 'danger', label: 'Nearly full' },
]

export type Disk = { size: number; used: number; free: number }

export function homeDisk(s: SystemStatus): Disk | undefined {
  const home = s.folders?.find((f: Folder) => f.name === 'home')
  if (home?.total_bytes == null || home.free_bytes == null) return undefined
  return { size: home.total_bytes, used: home.total_bytes - home.free_bytes, free: home.free_bytes }
}

export function describeDisk(s: SystemStatus, answering = true): string {
  const disk = homeDisk(s)
  if (!disk) return answering ? 'Everything is running. The data disk could not be read.' : 'The server is not answering.'
  const share = disk.used / disk.size
  const crossed = crossedThreshold(share, diskThresholds)
  const left = `${format.bytes(disk.free)} free`
  if (!answering) return `The server is not answering. When last read, the data disk was ${format.percent(share)} full, with ${left}.`
  if (!crossed) return `Everything is running. The data disk is ${format.percent(share)} full, with ${left}.`
  return crossed.tone === 'danger'
    ? `The data disk is ${format.percent(share)} full, with ${left}. Free space before scores stop saving.`
    : `The data disk is ${format.percent(share)} full, with ${left}. Nothing needs doing yet.`
}

export function SystemScreen() {
  const poll = usePoll({ every: 60_000 })
  const load = useLoad({ queryKey: keys.system, queryFn: () => api.get('/api/system') as Promise<SystemStatus>, poll })
  const answering = !(load.status === 'ready' && load.stale)
  const data = load.status === 'ready' ? load.data : undefined
  const disk = data && homeDisk(data)

  return (
    <>
      <PageHeader
        title="System"
        scope="This server, checked every minute"
        finding={data ? { text: describeDisk(data, answering) } : undefined}
      />
      <div className="grid gap-10">
        <PauseButton poll={poll} />
        <SystemPanel
          load={load}
          thresholds={diskThresholds}
          facts={
            data
              ? [
                  { term: 'Players', value: <span className="tabular-nums">{format.integer(data.profiles)}</span> },
                  { term: 'Scores kept', value: <span className="tabular-nums">{format.integer(data.scores)}</span> },
                  { term: 'Runs', value: <span className="tabular-nums">{format.integer(data.runs)}</span> },
                  { term: 'Save entries', value: <span className="tabular-nums">{format.integer(data.storage_entries)}</span> },
                ]
              : []
          }
        />
        {data && disk && (
          <section aria-labelledby="full" className="grid max-w-xl gap-3">
            <h2 id="full" className="type-heading">
              What the disk is full of
            </h2>
            <CompositionBar
              label={`${format.bytes(disk.size)} in all`}
              parts={[
                { key: 'app', label: 'This app’s data', value: data.home_bytes },
                { key: 'other', label: 'Everything else', value: Math.max(0, disk.used - data.home_bytes) },
              ]}
              total={disk.size}
              restLabel="Free"
              formatValue={v => format.bytes(v)}
            />
          </section>
        )}
        <section aria-labelledby="next" className="grid gap-3">
          <h2 id="next" className="type-heading">
            Go to
          </h2>
          <LinkCardList label="Places to go from here">
            <LinkCard to="/settings" title="Settings" description="Set the default sprite look or colour scheme." />
            <LinkCard href={api.url('/api/docs')} title="API reference" description="Every endpoint the server answers." />
            <LinkCard href={api.url('/api/health')} title="Health check" description="The JSON health endpoint." />
          </LinkCardList>
        </section>
      </div>
    </>
  )
}
