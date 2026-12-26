import type { RouteObject } from 'react-router'
import { Layout } from './screens/Layout'
import { NotFoundScreen } from './screens/NotFoundScreen'
import { PlayScreen } from './screens/PlayScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { ShelfScreen } from './screens/ShelfScreen'
import { SystemScreen } from './screens/SystemScreen'

// Game play renders full-bleed outside AppShell so young players cannot accidentally tap side-nav links.
export const routes: RouteObject[] = [
  { path: '/games/:slug', element: <PlayScreen /> },
  {
    element: <Layout />,
    children: [
      { index: true, element: <ShelfScreen /> },
      { path: 'system', element: <SystemScreen /> },
      { path: 'settings', element: <SettingsScreen /> },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
]
