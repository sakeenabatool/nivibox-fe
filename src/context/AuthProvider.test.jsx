import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError } from 'axios'
import { describe, expect, it, vi } from 'vitest'

import { AuthProvider } from './AuthProvider'
import { authApi } from '../api'
import client from '../api/client'
import { useAuth } from '../hooks/useAuth'

// Only the auth API is mocked; the real axios client (and its 401 interceptor) is used.
vi.mock('../api', () => ({
  authApi: { me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() },
}))

const ALICE = { id: 7, name: 'Alice', role: 'user' }

const httpError = (status) => Object.assign(new Error(`HTTP ${status}`), {
  response: { status, data: { error: { message: `Server answered ${status}` } } },
})

/** Answers a request through the real client with `status`, without any network. */
const respondWith = (status) => (config) => Promise.reject(new AxiosError(
  `Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, null,
  { status, data: {}, headers: {}, config }))

function Consumer() {
  const { user, status, bootError, login, logout } = useAuth()
  return (
    <div>
      <p>status: {status}</p>
      <p>user: {user ? user.name : 'guest'}</p>
      {bootError && <p role="alert">{bootError}</p>}
      <button type="button" onClick={() => login('alice@example.com', 'Secret-123')}>Log in</button>
      <button type="button" onClick={() => logout()}>Log out</button>
    </div>
  )
}

function renderProvider() {
  render(<AuthProvider><Consumer /></AuthProvider>)
  return userEvent.setup()
}

const readyAs = (name) => screen.findByText(`user: ${name}`)

describe('AuthProvider', () => {
  it('shows "loading" until /auth/me answers, then restores the signed-in user', async () => {
    let answer
    authApi.me.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    renderProvider()
    expect(screen.getByText('status: loading')).toBeInTheDocument()

    answer({ user: ALICE })

    expect(await readyAs('Alice')).toBeInTheDocument()
    expect(screen.getByText('status: ready')).toBeInTheDocument()
  })

  it('a 401 from /auth/me simply means guest, with no error shown', async () => {
    authApi.me.mockRejectedValue(httpError(401))
    renderProvider()
    expect(await readyAs('guest')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('status: ready')).toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('any other failure of /auth/me leaves a guest and shows the error', async () => {
    authApi.me.mockRejectedValue(httpError(500))
    renderProvider()
    expect(await screen.findByRole('alert')).toHaveTextContent('Server answered 500')
    expect(screen.getByText('user: guest')).toBeInTheDocument()
  })

  it('login and logout update the UI, and nothing is stored in localStorage or sessionStorage', async () => {
    authApi.me.mockRejectedValue(httpError(401))
    authApi.login.mockResolvedValue({ user: ALICE, expiresAt: '2030-01-01T00:00:00Z' })
    authApi.logout.mockResolvedValue({ message: 'Logged out' })
    const user = renderProvider()
    await readyAs('guest')

    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await readyAs('Alice')).toBeInTheDocument()
    expect(authApi.login).toHaveBeenCalledWith('alice@example.com', 'Secret-123')
    expect(window.localStorage).toHaveLength(0)
    expect(window.sessionStorage).toHaveLength(0)
    expect(document.cookie).toBe('')

    await user.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await readyAs('guest')).toBeInTheDocument()
    expect(authApi.logout).toHaveBeenCalledTimes(1)
    expect(window.localStorage).toHaveLength(0)
  })

  it('a 401 from a PROTECTED API call signs the user out of the UI', async () => {
    authApi.me.mockResolvedValue({ user: ALICE })
    renderProvider()
    await readyAs('Alice')

    await expect(client.get('/posts', { adapter: respondWith(401) })).rejects.toThrow()

    expect(await readyAs('guest')).toBeInTheDocument()
  })

  it('a 401 from the auth probes (/auth/me, /auth/login) does NOT sign the user out', async () => {
    authApi.me.mockResolvedValue({ user: ALICE })
    renderProvider()
    await readyAs('Alice')

    await expect(client.get('/auth/me', { adapter: respondWith(401) })).rejects.toThrow()
    await expect(client.post('/auth/login', {}, { adapter: respondWith(401) })).rejects.toThrow()
    // Other errors from protected calls do not sign out either.
    await expect(client.get('/posts', { adapter: respondWith(403) })).rejects.toThrow()

    expect(screen.getByText('user: Alice')).toBeInTheDocument()
  })
})
