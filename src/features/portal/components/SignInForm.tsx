import { useEffect, useState, type SubmitEvent } from 'react'
import type { PortalClient } from '../client'
import { inputStyle, Notice, PortalButton } from './PortalUI'

export function SignInForm({
  client,
  returnPath,
}: {
  client: PortalClient
  returnPath: string
}) {
  const [email, setEmail] = useState('')
  const [pending, setPending] = useState(false)
  const [googlePending, setGooglePending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  useEffect(() => {
    if (cooldown <= 0) return
    const timeout = window.setTimeout(
      () => setCooldown((value) => value - 1),
      1000,
    )
    return () => window.clearTimeout(timeout)
  }, [cooldown])

  async function handleGoogleSignIn() {
    setGooglePending(true)
    setError('')
    try {
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: new URL(returnPath, window.location.origin).href,
        },
      })
      if (error) throw error
    } catch {
      setGooglePending(false)
      setError(
        'Google sign-in could not start. Please try again or use an email link instead.',
      )
    }
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const result = await client.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: new URL(returnPath, window.location.origin).href,
        },
      })
      if (result.error) throw result.error
      setSent(true)
      setCooldown(60)
    } catch {
      setError(
        'We could not send the sign-in link. Please check your email address and try again later. If this continues, contact the organisers.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <section
      aria-labelledby="sign-in-title"
      className="max-w-xl rounded-2xl border border-ink/15 bg-white p-6 md:p-8"
    >
      <h2 id="sign-in-title" className="text-2xl font-semibold tracking-tight">
        Sign in as your team captain
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-ink/70">
        One captain manages one team entry. Continue with Google or request an
        email sign-in link. Use the same account throughout the hackathon.
      </p>
      <PortalButton
        type="button"
        onClick={() => void handleGoogleSignIn()}
        disabled={googlePending || pending}
        className="mt-6 w-full"
      >
        {googlePending ? 'Connecting to Google…' : 'Continue with Google'}
      </PortalButton>
      {error && (
        <div className="mt-4">
          <Notice error>{error}</Notice>
        </div>
      )}
      <div className="my-6 flex items-center gap-4 text-sm text-ink/60">
        <span className="h-px flex-1 bg-ink/15" />
        <span>or use email</span>
        <span className="h-px flex-1 bg-ink/15" />
      </div>
      <p className="text-sm leading-relaxed text-ink/70">
        Open the email link in the same browser and device where you request it.
      </p>
      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <label className="block text-sm font-medium" htmlFor="captain-email">
          Captain’s email
          <input
            id="captain-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            disabled={pending || googlePending}
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputStyle}
          />
        </label>
        {sent && (
          <Notice>
            Check your inbox for a sign-in link. If it doesn’t arrive, check
            your spam folder.
          </Notice>
        )}
        <PortalButton
          type="submit"
          variant="secondary"
          disabled={pending || googlePending || cooldown > 0}
        >
          {pending
            ? 'Sending link…'
            : cooldown > 0
              ? `Resend in ${cooldown}s`
              : sent
                ? 'Send another link'
                : 'Send sign-in link'}
        </PortalButton>
      </form>
    </section>
  )
}
