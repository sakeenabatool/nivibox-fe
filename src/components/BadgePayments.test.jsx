import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import BadgePurchasePanel from './BadgePurchasePanel'
import PaymentResultPage from '../pages/PaymentResultPage'
import { paymentsApi } from '../api'
import { AuthContext } from '../context/authContext'

// Payments API mocked at the boundary: no backend, no Stripe.
vi.mock('../api', () => ({ paymentsApi: { me: vi.fn(), startBadgeCheckout: vi.fn() } }))

const OFFER = { enabled: true, amountMinor: 500, currency: 'USD' }
const inactiveBadge = { active: false, grantedAt: null, revokedAt: null }
const activeBadge = { active: true, grantedAt: '2026-12-01T10:00:00Z', revokedAt: null }
const tx = (status, extra = {}) => ({
  id: 11, status, amountMinor: 500, currency: 'USD', stripeCheckoutSessionId: 'cs_test_abc', failureMessage: null, ...extra,
})

afterEach(() => vi.unstubAllGlobals())

describe('BadgePurchasePanel', () => {
  it('a pending payment does NOT show the badge as active', async () => {
    paymentsApi.me.mockResolvedValue({ offer: OFFER, badge: inactiveBadge, transactions: [tx('pending')] })
    render(<BadgePurchasePanel />)

    expect(await screen.findByText('Pending')).toBeInTheDocument()
    expect(screen.queryByText(/your official badge is active/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /continue sandbox checkout/i })).toBeEnabled()
  })

  it('only a server-reported active badge shows it as active and disables buying again', async () => {
    paymentsApi.me.mockResolvedValue({ offer: OFFER, badge: activeBadge, transactions: [tx('paid')] })
    const onBadgeChange = vi.fn()
    render(<BadgePurchasePanel onBadgeChange={onBadgeChange} />)

    expect(await screen.findByText(/your official badge is active/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /badge active/i })).toBeDisabled()
    expect(onBadgeChange).toHaveBeenCalledWith(true)
  })

  it('shows the server price, and Buy sends no amount or user id before redirecting to Stripe', async () => {
    paymentsApi.me.mockResolvedValue({ offer: OFFER, badge: inactiveBadge, transactions: [] })
    paymentsApi.startBadgeCheckout.mockResolvedValue({ checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_abc' })
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    const user = userEvent.setup()
    render(<BadgePurchasePanel />)

    // Formatted with the machine's locale ("$5.00", "US$5.00", ...): check the amount only.
    expect(await screen.findByText(/5\.00/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /buy official badge/i }))

    expect(paymentsApi.startBadgeCheckout).toHaveBeenCalledWith()
    expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_abc')
  })

  it('when payments are not configured on the server, buying is disabled', async () => {
    paymentsApi.me.mockResolvedValue({ offer: { ...OFFER, enabled: false }, badge: inactiveBadge, transactions: [] })
    render(<BadgePurchasePanel />)
    expect(await screen.findByText(/not configured on the server/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /buy official badge/i })).toBeDisabled()
  })
})

describe('PaymentResultPage (return from Stripe Checkout)', () => {
  function renderResult(query) {
    render(
      <AuthContext.Provider value={{ user: { id: 7, name: 'Alice' }, status: 'ready' }}>
        <MemoryRouter initialEntries={[`/payments/result${query}`]}>
          <PaymentResultPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  }

  it('landing on the success URL is NOT proof of payment: while the server says pending, no badge is shown', async () => {
    paymentsApi.me.mockResolvedValue({ offer: OFFER, badge: inactiveBadge, transactions: [tx('pending')] })
    renderResult('?session_id=cs_test_abc')

    expect(await screen.findByText(/waiting for stripe to confirm/i)).toBeInTheDocument()
    expect(screen.queryByText(/payment confirmed/i)).not.toBeInTheDocument()
  })

  it('the badge is shown as active only when the server reports it', async () => {
    paymentsApi.me.mockResolvedValue({ offer: OFFER, badge: activeBadge, transactions: [tx('paid')] })
    renderResult('?session_id=cs_test_abc')

    expect(await screen.findByText(/payment confirmed/i)).toBeInTheDocument()
  })

  it('a failed payment says no badge was granted', async () => {
    paymentsApi.me.mockResolvedValue({
      offer: OFFER, badge: inactiveBadge, transactions: [tx('failed', { failureMessage: 'Your card was declined.' })],
    })
    renderResult('?session_id=cs_test_abc')

    expect(await screen.findByRole('alert')).toHaveTextContent(/declined.*no badge was granted/i)
    expect(screen.queryByText(/payment confirmed/i)).not.toBeInTheDocument()
  })
})
