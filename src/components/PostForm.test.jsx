import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import PostForm from './PostForm'

// API boundary: the form never talks to the backend in these tests.
vi.mock('../api')
// AI category suggestions have their own API calls and are not under test here.
vi.mock('./CategorySuggestions', () => ({ default: () => null }))
// The mention list normally comes from GET /api/mentions; only GPT is offered.
vi.mock('../utils/mentions', async (importOriginal) => ({
  ...(await importOriginal()),
  loadMentionables: vi.fn(() => Promise.resolve([{ id: 99, name: 'GPT', type: 'ai' }])),
}))

const CATEGORIES = ['General', 'Tech', 'Sports']

function renderForm(props = {}) {
  const onSubmit = props.onSubmit ?? vi.fn().mockResolvedValue(undefined)
  const user = userEvent.setup()
  render(<PostForm categories={CATEGORIES} onSubmit={onSubmit} {...props} />)
  return {
    user,
    onSubmit,
    title: screen.getByRole('textbox', { name: /post title/i }),
    body: screen.getByRole('textbox', { name: /post body/i }),
    category: screen.getByRole('combobox', { name: /post category/i }),
    visibility: screen.getByRole('combobox', { name: /post visibility/i }),
    submit: screen.getByRole('button', { name: /^post$/i }),
  }
}

/** Waits until the (mocked) mention list has loaded, so typing "@" opens the menu. */
async function typeMention(user, body) {
  await user.type(body, '@')
  return screen.findByRole('option', { name: /@GPT/ })
}

describe('PostForm', () => {
  beforeEach(() => vi.clearAllMocks())

  it('submits title, body, category and private visibility with the exact arguments', async () => {
    const { user, onSubmit, title, body, category, visibility, submit } = renderForm()

    await user.type(title, 'Hello')
    await user.type(body, 'A post')
    await user.selectOptions(category, 'Tech')
    await user.selectOptions(visibility, 'private')
    await user.click(submit)

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith('Hello', 'A post', 'Tech', 'private', { mentions: [], gptConsent: false })
  })

  it('a public post sends no consent value at all', async () => {
    const { user, onSubmit, title, body, submit } = renderForm()
    await user.type(title, 'Hi')
    await user.type(body, 'Text')
    await user.click(submit)
    expect(onSubmit).toHaveBeenCalledWith('Hi', 'Text', 'General', 'public', { mentions: [], gptConsent: undefined })
  })

  it('a successful submit clears every field and resets visibility to public', async () => {
    const { user, title, body, category, visibility, submit } = renderForm()
    await user.type(title, 'Hello')
    await user.type(body, 'A post')
    await user.selectOptions(category, 'Sports')
    await user.selectOptions(visibility, 'private')
    await user.click(submit)

    await waitFor(() => expect(title).toHaveValue(''))
    expect(body).toHaveValue('')
    expect(category).toHaveValue('General')
    expect(visibility).toHaveValue('public')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('a rejected submit shows the server message as an alert and keeps the typed text', async () => {
    const error = { response: { status: 400, data: { error: { message: 'The server said no' } } } }
    const { user, title, body, submit } = renderForm({ onSubmit: vi.fn().mockRejectedValue(error) })
    await user.type(title, 'Keep me')
    await user.type(body, 'And me')
    await user.click(submit)

    expect(await screen.findByRole('alert')).toHaveTextContent('The server said no')
    expect(title).toHaveValue('Keep me')
    expect(body).toHaveValue('And me')
    expect(submit).toBeEnabled()
  })

  it('a private post cannot select @GPT until consent is ticked; then it sends the mention and consent', async () => {
    const { user, onSubmit, title, body, visibility, submit } = renderForm()
    await user.type(title, 'Private question')
    await user.selectOptions(visibility, 'private')

    // Without consent the option is shown as blocked and cannot be picked.
    const option = await typeMention(user, body)
    expect(option).toHaveAttribute('aria-disabled', 'true')
    expect(option).toHaveTextContent(/allow gpt to read this private post/i)
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('button', { name: /remove the gpt mention/i })).not.toBeInTheDocument()

    // Ticking consent makes the same mention selectable.
    await user.clear(body)
    await user.click(screen.getByRole('checkbox', { name: /allow gpt to read this private post/i }))
    await typeMention(user, body)
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: /remove the gpt mention/i })).toBeInTheDocument()
    await user.type(body, 'what do you think?')
    await user.click(submit)

    expect(onSubmit).toHaveBeenCalledWith('Private question', '@GPT what do you think?', 'General', 'private',
      { mentions: [{ userId: 99 }], gptConsent: true })
  })

  it('keeps the caret in place when typing continues before the next animation frame', async () => {
    const frames = []
    vi.stubGlobal('requestAnimationFrame', (callback) => frames.push(callback))
    try {
      const { user, body } = renderForm()
      await typeMention(user, body)
      await user.keyboard('{Enter}w')
      frames.forEach((callback) => callback())
      await user.keyboard('hat')
      expect(body).toHaveValue('@GPT what')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('a private post without consent sends gptConsent false and no mention, even with "@GPT" typed by hand', async () => {
    const { user, onSubmit, title, body, visibility, submit } = renderForm()
    await user.type(title, 'Private')
    await user.selectOptions(visibility, 'private')
    await user.type(body, 'hey @GPT ')
    await user.click(submit)

    expect(onSubmit).toHaveBeenCalledWith('Private', 'hey @GPT ', 'General', 'private', { mentions: [], gptConsent: false })
  })
})
