import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import MentionTextarea from './MentionTextarea'
import { loadMentionables } from '../utils/mentions'

vi.mock('../api')
vi.mock('../utils/mentions', async (importOriginal) => ({
  ...(await importOriginal()),
  loadMentionables: vi.fn(),
}))

const GPT = { id: 99, name: 'GPT', type: 'ai' }

/** A controlled parent, like PostForm. Every selection change is recorded. */
function Harness({ blockedReason, onSelectedChange }) {
  const [value, setValue] = useState('')
  const [selected, setSelected] = useState(null)
  return (
    <MentionTextarea
      aria-label="Message"
      value={value}
      onChange={setValue}
      selected={selected}
      onSelectedChange={(mention) => { onSelectedChange(mention); setSelected(mention) }}
      blockedReason={blockedReason}
    />
  )
}

function setup(props = {}) {
  const onSelectedChange = vi.fn()
  const user = userEvent.setup()
  render(<Harness onSelectedChange={onSelectedChange} {...props} />)
  return { user, onSelectedChange, textarea: screen.getByRole('textbox', { name: 'Message' }) }
}

describe('MentionTextarea', () => {
  beforeEach(() => {
    vi.mocked(loadMentionables).mockResolvedValue([GPT])
  })

  it('typing @ opens a list offering GPT', async () => {
    const { user, textarea } = setup()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    await user.type(textarea, 'Hello @')

    expect(await screen.findByRole('listbox', { name: 'Mention' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /@GPT/ })).toHaveAttribute('aria-selected', 'true')
    expect(textarea).toHaveAttribute('aria-expanded', 'true')
  })

  it('keyboard selection inserts "@GPT " and selects the structured mention', async () => {
    const { user, onSelectedChange, textarea } = setup()
    await user.type(textarea, 'Hello @')
    await screen.findByRole('option', { name: /@GPT/ })

    await user.keyboard('{ArrowDown}{Enter}')

    expect(textarea).toHaveValue('Hello @GPT ')
    expect(onSelectedChange).toHaveBeenLastCalledWith({ userId: 99, name: 'GPT', type: 'ai' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /remove the gpt mention/i })).toBeInTheDocument()
    expect(screen.getByText(/sent to OpenAI/i)).toBeInTheDocument()
  })

  it('typing "@GPT" by hand without choosing it creates no mention metadata', async () => {
    const { user, onSelectedChange, textarea } = setup()
    await user.type(textarea, 'ping @GPT please')

    expect(textarea).toHaveValue('ping @GPT please')
    expect(onSelectedChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /remove the gpt mention/i })).not.toBeInTheDocument()
  })

  it('Escape closes the list without selecting anything', async () => {
    const { user, onSelectedChange, textarea } = setup()
    await user.type(textarea, '@')
    await screen.findByRole('listbox')

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(textarea).toHaveValue('@')
    expect(onSelectedChange).not.toHaveBeenCalled()
  })

  it('a blocked mention is shown with the reason but cannot be selected by keyboard or mouse', async () => {
    const { user, onSelectedChange, textarea } = setup({ blockedReason: 'GPT cannot read this private post.' })
    await user.type(textarea, '@')
    const option = await screen.findByRole('option', { name: /@GPT/ })

    expect(option).toHaveAttribute('aria-disabled', 'true')
    expect(option).toHaveTextContent('GPT cannot read this private post.')

    await user.keyboard('{Enter}')
    await user.pointer({ keys: '[MouseLeft>]', target: option })

    expect(onSelectedChange).not.toHaveBeenCalled()
    expect(textarea).toHaveValue('@')
  })

  it('deleting the inserted token removes the selected mention', async () => {
    const { user, onSelectedChange, textarea } = setup()
    await user.type(textarea, '@')
    await screen.findByRole('option', { name: /@GPT/ })
    await user.keyboard('{Enter}')
    expect(onSelectedChange).toHaveBeenLastCalledWith(expect.objectContaining({ userId: 99 }))

    await user.clear(textarea)

    expect(onSelectedChange).toHaveBeenLastCalledWith(null)
  })

  it('when the mention list fails to load, typing @ opens nothing', async () => {
    vi.mocked(loadMentionables).mockResolvedValue([])
    const { user, textarea } = setup()
    await user.type(textarea, '@')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })
})
