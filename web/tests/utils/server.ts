// The one MSW server for the jsdom tests, serving the app's own mock handlers (src/mocks/handlers.ts),
// the same ones Storybook and the visual suite use. Put the server into another state with
// `server.use(messagesError)`; every request needs a handler (setup.ts fails the test otherwise).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { handlers } from '../../src/mocks/handlers'

// The shaders the app fetches by address. The build serves them as files; here they are read from the source.
const shaders = http.get(
  '*/src/engine/:shader',
  ({ params }) => new HttpResponse(readFileSync(join(import.meta.dirname, '../../src/engine', String(params.shader)), 'utf8')),
)

export const server = setupServer(shaders, ...handlers)
export { mock, resetMock } from '../../src/mocks/handlers'
