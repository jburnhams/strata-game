// What stands round every game, so that a failure in one never leaves a dead page. If the game cannot be drawn at all, it
// says so in its place. If something throws while it runs, it may carry on, so the offer to start again sits under it.
import { Component, type ReactNode, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, EmptyState } from 'strata-react'
import { forget, onTrouble, reportTrouble } from '../engine/trouble'

type Fallback = { readonly fallback: ReactNode; readonly children: ReactNode }

class Boundary extends Component<Fallback, { broken: boolean }> {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  render() {
    return this.state.broken ? this.props.fallback : this.props.children
  }
}

/** `home` is where "Back to games" goes. */
export function GameGuard({ home, children }: { home: string; children: ReactNode }) {
  const navigate = useNavigate()
  const [attempt, setAttempt] = useState(0)
  const [trouble, setTrouble] = useState(false)

  useEffect(() => {
    // What the engine does not catch arrives at the window: a press that throws, or the renderer itself.
    const thrown = () => reportTrouble()
    window.addEventListener('error', thrown)
    const stop = onTrouble(() => setTrouble(true))
    return () => {
      window.removeEventListener('error', thrown)
      stop()
    }
  }, [])

  const again = () => {
    forget()
    setTrouble(false)
    setAttempt(n => n + 1)
  }

  return (
    <>
      <Boundary
        key={attempt}
        fallback={
          <div role="alert" className="grid min-h-screen place-items-center bg-background p-6">
            <EmptyState
              title="This game stopped"
              action={
                <div className="flex gap-2">
                  <Button variant="default" onClick={again}>
                    Start again
                  </Button>
                  <Button variant="outline" onClick={() => void navigate(home)}>
                    Back to games
                  </Button>
                </div>
              }
            >
              Something went wrong. Your finished levels are kept.
            </EmptyState>
          </div>
        }
      >
        {children}
      </Boundary>
      {trouble && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto flex w-fit max-w-full flex-wrap items-center gap-3 rounded-overlay border border-border bg-card p-3"
        >
          <p className="type-body-sm">Something went wrong.</p>
          <Button size="sm" variant="outline" onClick={again}>
            Start again
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setTrouble(false)}>
            Carry on
          </Button>
        </div>
      )}
    </>
  )
}
