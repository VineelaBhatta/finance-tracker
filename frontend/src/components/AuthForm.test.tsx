import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import AuthForm from './AuthForm'

const renderForm = (mode: 'login' | 'register', onSubmit = vi.fn().mockResolvedValue(undefined)) => {
  render(
    <MemoryRouter>
      <AuthForm mode={mode} onSubmit={onSubmit} />
    </MemoryRouter>,
  )
  return onSubmit
}

describe('AuthForm', () => {
  it('submits the typed email and password', async () => {
    const onSubmit = renderForm('login')
    await userEvent.type(screen.getByLabelText('Email'), 'me@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-pass')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(onSubmit).toHaveBeenCalledWith('me@example.com', 'secret-pass')
  })

  it('shows the error from a failed sign in and lets the user retry', async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error('Invalid credentials')).mockResolvedValue(undefined)
    renderForm('login', onSubmit)
    await userEvent.type(screen.getByLabelText('Email'), 'me@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'wrong')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('toggles password visibility', async () => {
    renderForm('login')
    const password = screen.getByLabelText('Password')
    expect(password).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('register mode asks for at least 8 characters and links to sign in', () => {
    renderForm('register')
    expect(screen.getByLabelText(/^Password/)).toHaveAttribute('minlength', '8')
    expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  })

  it('offers "Try the demo" only when the server enables it', async () => {
    renderForm('login')
    expect(screen.queryByRole('button', { name: /Try the demo/ })).not.toBeInTheDocument()

    const onDemo = vi.fn().mockResolvedValue(undefined)
    render(
      <MemoryRouter>
        <AuthForm mode="login" onSubmit={vi.fn()} onDemo={onDemo} />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', { name: /Try the demo/ }))
    expect(onDemo).toHaveBeenCalledTimes(1)
  })

  it('shows an error if the demo cannot start', async () => {
    render(
      <MemoryRouter>
        <AuthForm mode="login" onSubmit={vi.fn()} onDemo={vi.fn().mockRejectedValue(new Error('Not found'))} />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', { name: /Try the demo/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not found')
  })
})
