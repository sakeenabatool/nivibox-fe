import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { AdminRoute, ProtectedRoute, PublicOnlyRoute } from './RouteGuards'
import { AuthContext } from '../context/authContext'

const USER = { id: 1, name: 'Ordinary', role: 'user' }
const ADMIN = { id: 2, name: 'Admin', role: 'admin' }

function LoginPage() {
  const location = useLocation()
  return <h1>Login page (from {location.state?.from?.pathname ?? 'nowhere'})</h1>
}

/** Renders the app's guarded routes at `path` with a mocked auth context. */
function renderAt(path, auth) {
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<h1>Feed</h1>} />
            <Route path="/chats" element={<h1>Chats</h1>} />
          </Route>
          <Route element={<AdminRoute />}>
            <Route path="/admin/review" element={<h1>Admin review</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const loading = { user: null, status: 'loading' }
const guest = { user: null, status: 'ready' }
const signedIn = (user) => ({ user, status: 'ready' })

describe('RouteGuards', () => {
  it('while the session is being checked, a loader is shown instead of the page', () => {
    renderAt('/chats', loading)
    expect(screen.getByRole('status')).toHaveTextContent(/checking your session/i)
    expect(screen.queryByRole('heading', { name: 'Chats' })).not.toBeInTheDocument()
  })

  it('a guest opening a protected page is sent to login, remembering where they wanted to go', () => {
    renderAt('/chats', guest)
    expect(screen.getByRole('heading', { name: 'Login page (from /chats)' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Chats' })).not.toBeInTheDocument()
  })

  it('a guest opening an admin page is also sent to login', () => {
    renderAt('/admin/review', guest)
    expect(screen.getByRole('heading', { name: /login page/i })).toBeInTheDocument()
  })

  it('a signed-in user sees protected pages', () => {
    renderAt('/chats', signedIn(USER))
    expect(screen.getByRole('heading', { name: 'Chats' })).toBeInTheDocument()
  })

  it('an ordinary user cannot see the admin page and gets "Page not found"', () => {
    renderAt('/admin/review', signedIn(USER))
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Admin review' })).not.toBeInTheDocument()
  })

  // DELIBERATE FAILURE (Assignment 9 red-to-green demo): an ordinary user must
  // NOT see the admin page, so this expectation is wrong and CI must go red.
  it('DEMO (deliberately wrong): an ordinary user can see the admin page', () => {
    renderAt('/admin/review', signedIn(USER))
    expect(screen.getByRole('heading', { name: 'Admin review' })).toBeInTheDocument()
  })

  it('an admin can see the admin page', () => {
    renderAt('/admin/review', signedIn(ADMIN))
    expect(screen.getByRole('heading', { name: 'Admin review' })).toBeInTheDocument()
  })

  it('a signed-in user opening /login is sent on to the feed', () => {
    renderAt('/login', signedIn(USER))
    expect(screen.getByRole('heading', { name: 'Feed' })).toBeInTheDocument()
  })
})
