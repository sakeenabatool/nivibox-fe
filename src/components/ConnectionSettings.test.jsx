import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ConnectionSettings from './ConnectionSettings'
import { integrationsApi, usersApi } from '../api'
import { AuthContext } from '../context/authContext'
import DeleteApprovalPage from '../pages/DeleteApprovalPage'
import ProfilePage from '../pages/ProfilePage'

// The API is mocked at the boundary: no backend and no real agent.
vi.mock('../api', () => ({
  integrationsApi: {
    list: vi.fn(), createPairingCode: vi.fn(), disconnect: vi.fn(), claudePackageUrl: 'http://localhost:5000/api/integrations/claude-package',
    getDeleteApproval: vi.fn(), approveDelete: vi.fn(), declineDelete: vi.fn(),
  },
  usersApi: { get: vi.fn(), posts: vi.fn() },
  paymentsApi: { me: vi.fn(() => new Promise(() => {})) },
  auditApi: { history: vi.fn(() => new Promise(() => {})) },
  blocksApi: {}, chatsApi: {}, postsApi: {},
}))

const CODE = 'ABCD-EFGH-JKMN'
const SETUP = { serverPath: 'D:\\nivibox\\nivibox-mcp.mjs', serverBuilt: true, claudePackageBuilt: true }
const connection = (provider, status = 'setup_needed', connectionId = null) =>
  ({ provider, status, connectionId, scopes: [], connectedAt: '2026-12-31T10:00:00Z', lastUsedAt: null, expiresAt: null })
const listing = (overrides = {}, setup = SETUP) => ({
  connections: ['chatgpt', 'claude', 'antigravity'].map((p) => overrides[p] ?? connection(p)), setup,
})
const apiError = (status, code, message) => ({ response: { status, data: { error: { code, message } } } })
const card = (name) => screen.findByRole('article', { name })
const inMinutes = (n) => new Date(Date.now() + n * 60_000).toISOString()

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.useRealTimers())

describe('ConnectionSettings', () => {
  it('shows three labelled cards whose status comes from the server', async () => {
    integrationsApi.list.mockResolvedValue(listing({
      chatgpt: connection('chatgpt', 'expired', 1), claude: connection('claude', 'connected', 2), antigravity: connection('antigravity', 'disconnected', 3),
    }))
    render(<ConnectionSettings />)

    for (const [name, status] of [['ChatGPT', 'Expired'], ['Claude', 'Connected'], ['Antigravity', 'Disconnected']]) {
      const el = await card(name)
      expect(within(el).getByText(status)).toBeInTheDocument()
      expect(within(el).getByRole('img', { name: `${name} logo` })).toBeInTheDocument()
    }
    expect(within(await card('ChatGPT')).getByText(/session ended, reconnect/i)).toBeInTheDocument()
  })

  it('opening the steps, downloading or making a code does not count as connected', async () => {
    integrationsApi.list.mockResolvedValue(listing())
    integrationsApi.createPairingCode.mockResolvedValue({ provider: 'claude', code: CODE, expiresAt: inMinutes(5) })
    const user = userEvent.setup()
    render(<ConnectionSettings />)
    const claude = within(await card('Claude'))

    await user.click(claude.getByRole('button', { name: /set up claude/i }))
    expect(claude.getByRole('link', { name: /download extension/i })).toHaveAttribute('href', integrationsApi.claudePackageUrl)
    await user.click(claude.getByRole('button', { name: /create pairing code/i }))

    expect(await claude.findByText(CODE)).toBeInTheDocument()
    expect(claude.getByText('Setup needed')).toBeInTheDocument()
    expect(claude.queryByText('Connected')).not.toBeInTheDocument()
    expect(integrationsApi.createPairingCode).toHaveBeenCalledWith('claude')
  })

  it('works with the keyboard and tells assistive technology whether the steps are open', async () => {
    integrationsApi.list.mockResolvedValue(listing())
    const user = userEvent.setup()
    render(<ConnectionSettings />)
    await card('ChatGPT')
    await user.tab()
    const button = screen.getByRole('button', { name: /set up chatgpt/i })
    expect(button).toHaveFocus()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: /hide steps/i })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(/this account cannot use the required tunnel/i)).toBeInTheDocument()
  })

  it('gives Antigravity a config that is valid JSON with the local path, and no secret', async () => {
    integrationsApi.list.mockResolvedValue(listing())
    const user = userEvent.setup()
    render(<ConnectionSettings />)
    const el = within(await card('Antigravity'))
    await user.click(el.getByRole('button', { name: /set up antigravity/i }))
    expect(JSON.parse(el.getByLabelText('Antigravity configuration').textContent)).toEqual({
      mcpServers: { nivibox: { command: 'node', args: ['D:/nivibox/nivibox-mcp.mjs', '--provider', 'antigravity'] } },
    })
  })

  it('notices the connection by itself, then removes the code', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    integrationsApi.list.mockResolvedValue(listing())
    integrationsApi.createPairingCode.mockResolvedValue({ provider: 'claude', code: CODE, expiresAt: inMinutes(5) })
    render(<ConnectionSettings />)
    const claude = within(await card('Claude'))
    await user.click(claude.getByRole('button', { name: /set up claude/i }))
    await user.click(claude.getByRole('button', { name: /create pairing code/i }))
    await claude.findByText(CODE)

    integrationsApi.list.mockResolvedValue(listing({ claude: connection('claude', 'connected', 9) }))
    await act(() => vi.advanceTimersByTimeAsync(3100))
    expect(claude.getByText('Claude is connected.')).toBeInTheDocument()
    expect(claude.queryByText(CODE)).not.toBeInTheDocument()
  })

  it('an unused code disappears when it expires and offers a new one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    integrationsApi.list.mockResolvedValue(listing())
    integrationsApi.createPairingCode.mockResolvedValue({ provider: 'claude', code: CODE, expiresAt: inMinutes(1) })
    render(<ConnectionSettings />)
    const claude = within(await card('Claude'))
    await user.click(claude.getByRole('button', { name: /set up claude/i }))
    await user.click(claude.getByRole('button', { name: /create pairing code/i }))
    await claude.findByText(CODE)
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    expect(claude.getByRole('alert')).toHaveTextContent(/code expired/i)
    expect(claude.queryByText(CODE)).not.toBeInTheDocument()
    expect(claude.getByRole('button', { name: /create a new code/i })).toBeEnabled()
  })

  it('never puts the code in browser storage or the address', async () => {
    integrationsApi.list.mockResolvedValue(listing())
    integrationsApi.createPairingCode.mockResolvedValue({ provider: 'claude', code: CODE, expiresAt: inMinutes(5) })
    const user = userEvent.setup()
    render(<ConnectionSettings />)
    const claude = within(await card('Claude'))
    await user.click(claude.getByRole('button', { name: /set up claude/i }))
    await user.click(claude.getByRole('button', { name: /create pairing code/i }))
    await claude.findByText(CODE)
    expect(window.localStorage).toHaveLength(0)
    expect(window.sessionStorage).toHaveLength(0)
    expect(window.location.href).not.toContain(CODE)
  })

  it('a failed pairing request explains what to do, and can be tried again', async () => {
    integrationsApi.list.mockResolvedValue(listing())
    integrationsApi.createPairingCode
      .mockRejectedValueOnce({ code: 'ERR_NETWORK' })
      .mockRejectedValueOnce(apiError(401, 'UNAUTHENTICATED', 'Authentication required'))
      .mockResolvedValueOnce({ provider: 'claude', code: CODE, expiresAt: inMinutes(5) })
    const user = userEvent.setup()
    render(<ConnectionSettings />)
    const claude = within(await card('Claude'))
    await user.click(claude.getByRole('button', { name: /set up claude/i }))
    const create = claude.getByRole('button', { name: /create pairing code/i })
    await user.click(create)
    expect(await claude.findByText(/local server is offline/i)).toBeInTheDocument()
    await user.click(create)
    expect(await claude.findByText(/log in to nivibox first/i)).toBeInTheDocument()
    await user.click(create)
    expect(await claude.findByText(CODE)).toBeInTheDocument()
    expect(claude.queryByText(/log in to nivibox first/i)).not.toBeInTheDocument()
  })

  it('disconnects the right connection and shows the new status', async () => {
    integrationsApi.list
      .mockResolvedValueOnce(listing({ claude: connection('claude', 'connected', 42) }))
      .mockResolvedValue(listing({ claude: connection('claude', 'disconnected', 42) }))
    integrationsApi.disconnect.mockResolvedValue({})
    const user = userEvent.setup()
    render(<ConnectionSettings />)
    await user.click(await screen.findByRole('button', { name: 'Disconnect' }))
    expect(integrationsApi.disconnect).toHaveBeenCalledWith(42)
    expect(await within(await card('Claude')).findByText('Disconnected')).toBeInTheDocument()
  })
})

describe('Where the settings appear', () => {
  const show = (viewedId) => {
    integrationsApi.list.mockResolvedValue(listing())
    usersApi.get.mockResolvedValue({ user: { id: viewedId, name: 'Someone', createdAt: '2026-01-01T00:00:00Z', postCount: 0, email: 'x@example.com' } })
    usersApi.posts.mockResolvedValue({ items: [], meta: { total: 0 } })
    render(
      <AuthContext.Provider value={{ user: { id: 7, name: 'Me' }, status: 'ready', updateUser: vi.fn() }}>
        <MemoryRouter><ProfilePage userId={String(viewedId)} /></MemoryRouter>
      </AuthContext.Provider>,
    )
  }

  it('on your own profile', async () => {
    show(7)
    expect(await screen.findByRole('region', { name: 'Connection settings' })).toBeInTheDocument()
    expect(await screen.findAllByRole('article')).toHaveLength(3)
  })

  it('never on another profile', async () => {
    show(8)
    await screen.findByRole('heading', { name: 'Someone' })
    expect(screen.queryByText('Connection settings')).not.toBeInTheDocument()
    expect(integrationsApi.list).not.toHaveBeenCalled()
  })
})

describe('DeleteApprovalPage', () => {
  const approval = (status = 'pending') => ({
    id: 5, provider: 'claude', status, expiresAt: inMinutes(5),
    post: { id: 11, title: 'Holiday photos', excerpt: 'From the beach', createdAt: '2026-12-30T10:00:00Z', visibility: 'public' },
    impact: { comments: 3, likes: 1, shares: 0 },
  })
  const open = () => render(<MemoryRouter><DeleteApprovalPage approvalId="5" /></MemoryRouter>)

  it('shows the exact post and what is lost, and approves only on a click', async () => {
    integrationsApi.getDeleteApproval.mockResolvedValue({ approval: approval() })
    integrationsApi.approveDelete.mockResolvedValue({ approval: approval('approved') })
    const user = userEvent.setup()
    open()
    expect(await screen.findByRole('heading', { name: /let claude delete this post/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Holiday photos' })).toBeInTheDocument()
    expect(screen.getByText(/3 comments and replies, 1 like and 0 shares/i)).toBeInTheDocument()
    expect(integrationsApi.approveDelete).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /approve deletion/i }))
    expect(await screen.findByText(/you approved this/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /approve deletion/i })).not.toBeInTheDocument()
  })

  it('keeping the post refuses the request', async () => {
    integrationsApi.getDeleteApproval.mockResolvedValue({ approval: approval() })
    integrationsApi.declineDelete.mockResolvedValue({})
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', { name: /keep my post/i }))
    expect(await screen.findByText(/you kept your post/i)).toBeInTheDocument()
    expect(integrationsApi.approveDelete).not.toHaveBeenCalled()
  })

  it('an expired or foreign request offers no approve button', async () => {
    integrationsApi.getDeleteApproval.mockResolvedValueOnce({ approval: approval('expired') })
    const first = open()
    expect(await screen.findByText(/this request expired/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /approve/i })).not.toBeInTheDocument()
    first.unmount()

    integrationsApi.getDeleteApproval.mockRejectedValueOnce(apiError(404, 'APPROVAL_NOT_FOUND', 'This delete request was not found.'))
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent(/not found/i)
  })
})
