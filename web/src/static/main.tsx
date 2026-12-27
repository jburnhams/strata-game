// The static edition's entry: a shelf of the published games and the games themselves. Nothing here asks a server.
import '@fontsource-variable/source-sans-3'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/jetbrains-mono'
import '../styles/app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { StrataQueryProvider, ThemeProvider } from 'strata-react'
import { routes } from './routes'

const router = createBrowserRouter(routes, { basename: import.meta.env.BASE_URL })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <StrataQueryProvider>
        <RouterProvider router={router} />
      </StrataQueryProvider>
    </ThemeProvider>
  </StrictMode>,
)
