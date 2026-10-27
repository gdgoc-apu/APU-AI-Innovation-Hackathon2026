import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import type { PortalClient } from '../client'
import { captureInvite } from '../teams'
import { event } from '../../hackathon/content'
import { PortalHelp } from './PortalHelp'
import { inputStyle, Notice, PortalButton } from './PortalUI'

export function SignInForm({
  client,
  returnPath,
}: {
  client: PortalClient
  returnPath: string
}) {
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [pending, setPending] = useState(false)
  const [googlePending, setGooglePending] = useState(false)
  const [error, setError] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [invited] = useState(() => !!captureInvite())
  const organiser =
    returnPath.includes('/review') || returnPath.includes('/judge')
  const judging = returnPath.includes('/judge')
  const messageRef = useRef<HTMLDivElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(
      () => setCooldown((value) => value - 1),
      1000,
    )
    return () => window.clearTimeout(timer)
  }, [cooldown])
  useEffect(() => {
    if (sentTo || error) messageRef.current?.focus()
  }, [sentTo, error])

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
        'Google sign-in could not start. Try again or use an email link below.',
      )
    }
  }

  async function sendLink(address: string) {
    if (pending || googlePending || cooldown > 0) return
    setPending(true)
    setError('')
    try {
      const { error } = await client.auth.signInWithOtp({
        email: address,
        options: {
          emailRedirectTo: new URL(returnPath, window.location.origin).href,
          shouldCreateUser: !organiser,
        },
      })
      if (error) throw error
      setSentTo(address)
      setCooldown(60)
    } catch {
      setError(
        'We couldn’t send your link. Check the address and try again. If this continues, contact the organisers.',
      )
    } finally {
      setPending(false)
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendLink(email.trim())
  }

  return (
    <div className="mx-auto grid max-w-5xl items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-12">
      <section
        aria-labelledby="sign-in-title"
        className="rounded-2xl border border-ink/15 bg-white p-6 md:p-8 lg:p-10"
      >
        {sentTo ? (
          <div ref={messageRef} tabIndex={-1}>
            <svg
              aria-hidden="true"
              viewBox="0 0 48 48"
              fill="none"
              className="mb-6 size-12 text-brand"
            >
              <rect
                x="5"
                y="10"
                width="38"
                height="28"
                rx="6"
                fill="#edf2ff"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <path
                d="m7 13 17 13 17-13"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
            <h2
              id="sign-in-title"
              className="text-2xl font-semibold tracking-tight"
            >
              Check your inbox
            </h2>
            <p
              role="status"
              className="mt-3 text-sm leading-relaxed text-ink/75"
            >
              We sent a sign-in link to{' '}
              <strong className="break-all text-ink">{sentTo}</strong>.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-ink/75">
              Open it in this browser on this device. You’ll return straight to
              your workspace; no password needed.
            </p>
            <p className="mt-4 text-sm text-ink/70">
              Can’t find it? Check your spam folder.
            </p>
            {error && (
              <div className="mt-4">
                <Notice error>{error}</Notice>
              </div>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <PortalButton
                onClick={() => void sendLink(sentTo)}
                disabled={pending || cooldown > 0}
              >
                {pending
                  ? 'Sending…'
                  : cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : 'Resend sign-in link'}
              </PortalButton>
              <PortalButton
                variant="secondary"
                disabled={pending}
                onClick={() => {
                  setSentTo('')
                  setError('')
                  window.setTimeout(() => emailRef.current?.focus(), 0)
                }}
              >
                Use another email
              </PortalButton>
            </div>
            <button
              type="button"
              className="mt-4 min-h-11 text-sm font-medium text-brand underline"
              onClick={() => {
                setSentTo('')
                setError('')
              }}
            >
              Back to sign-in options
            </button>
          </div>
        ) : (
          <>
            <h2
              id="sign-in-title"
              className="text-2xl font-semibold tracking-tight"
            >
              {judging
                ? 'Sign in as a judge'
                : organiser
                  ? 'Sign in as an organiser'
                  : 'Sign in or create an account'}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink/75">
              {judging
                ? 'Continue with the account authorised for judging.'
                : organiser
                  ? 'Continue with the account authorised by the organisers.'
                  : 'Continue with Google or email. New accounts are created on first sign-in.'}
            </p>
            {!organiser && !judging && (
              <ol className="mt-4 grid gap-2 rounded-xl border border-brand/15 bg-panel-blue/60 p-4 text-sm leading-relaxed text-ink/75 sm:grid-cols-2">
                <li>
                  <span className="font-semibold text-brand">1. Register</span>
                  <span className="mt-1 block">
                    Complete the event Google Form first.
                  </span>
                </li>
                <li>
                  <span className="font-semibold text-leaf">2. Workspace</span>
                  <span className="mt-1 block">
                    Then sign in here to create a team and submit.
                  </span>
                </li>
              </ol>
            )}
            {!organiser && (
              <p className="mt-3 rounded-xl border border-ink/10 bg-canvas px-4 py-3 text-sm leading-relaxed text-ink/70">
                Not registered for the hackathon yet?{' '}
                <a
                  href={
                    event.registration.status === 'open'
                      ? event.registration.url
                      : '/#register'
                  }
                  target={
                    event.registration.status === 'open' ? '_blank' : undefined
                  }
                  rel={
                    event.registration.status === 'open'
                      ? 'noopener noreferrer'
                      : undefined
                  }
                  className="font-semibold text-brand underline"
                >
                  Register your team first
                  {event.registration.status === 'open' && (
                    <span className="sr-only"> (opens in a new tab)</span>
                  )}
                </a>
                . Signing in here does not register you.
              </p>
            )}
            {invited && (
              <div className="mt-5">
                <Notice>
                  Your team invite is ready. Sign in first, then confirm joining
                  your team.
                </Notice>
              </div>
            )}
            <PortalButton
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={googlePending || pending}
              className="mt-6 w-full gap-2"
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                className="shrink-0 rounded-full bg-white p-0.5"
              >
                <path
                  fill="#4285F4"
                  d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.89-1.74 2.98-4.3 2.98-7.36Z"
                />
                <path
                  fill="#34A853"
                  d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.05.97-3.38.97-2.6 0-4.81-1.76-5.6-4.12H3.05v2.59A10 10 0 0 0 12 22Z"
                />
                <path
                  fill="#FBBC05"
                  d="M6.4 13.93a6 6 0 0 1 0-3.86V7.48H3.05a10 10 0 0 0 0 9.04l3.35-2.59Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.95c1.47 0 2.79.5 3.83 1.5l2.87-2.88A9.61 9.61 0 0 0 12 2a10 10 0 0 0-8.95 5.48l3.35 2.59C7.19 7.71 9.4 5.95 12 5.95Z"
                />
              </svg>
              <span className="whitespace-nowrap text-[13px] sm:text-sm">
                {googlePending
                  ? 'Connecting to Google…'
                  : 'Continue with Google'}
              </span>
            </PortalButton>
            {googlePending && (
              <p role="status" className="mt-3 text-sm text-ink/70">
                Taking too long?{' '}
                <button
                  type="button"
                  className="min-h-11 text-brand underline"
                  onClick={() => setGooglePending(false)}
                >
                  Return to sign-in options
                </button>
              </p>
            )}
            {error && (
              <div ref={messageRef} tabIndex={-1} className="mt-4">
                <Notice error>{error}</Notice>
              </div>
            )}
            <div className="my-6 flex items-center gap-4 text-sm text-ink/60">
              <span className="h-px flex-1 bg-ink/15" />
              <span>or continue with email</span>
              <span className="h-px flex-1 bg-ink/15" />
            </div>
            <form
              onSubmit={handleSubmit}
              className="space-y-5"
              aria-busy={pending}
            >
              <label
                className="block text-sm font-medium"
                htmlFor="participant-email"
              >
                Your email
                <input
                  ref={emailRef}
                  id="participant-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  disabled={pending || googlePending}
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-describedby="email-help"
                  className={inputStyle}
                />
              </label>
              <p
                id="email-help"
                className="text-sm leading-relaxed text-ink/70"
              >
                We’ll email you a secure sign-in link. Open it in this browser
                on this device.
              </p>
              <PortalButton
                type="submit"
                variant="secondary"
                className="w-full"
                disabled={pending || googlePending || cooldown > 0}
              >
                {pending
                  ? 'Sending link…'
                  : cooldown > 0
                    ? `Try again in ${cooldown}s`
                    : 'Email me a sign-in link'}
              </PortalButton>
              <p className="text-center text-xs text-ink/65">
                No password needed. Use your own email, not a shared team
                account.
              </p>
            </form>
          </>
        )}
        {!error && <PortalHelp />}
      </section>
      <aside
        aria-labelledby="portal-guide-title"
        className="portal-guide relative isolate overflow-hidden rounded-2xl border border-brand/20 bg-panel-blue p-6 md:p-8"
      >
        <h2
          id="portal-guide-title"
          className="text-xl font-semibold tracking-tight md:text-2xl"
        >
          {judging
            ? 'Your judging workspace.'
            : organiser
              ? 'Your review workspace.'
              : 'After you sign in'}
        </h2>
        <ol className="mt-6 space-y-5">
          {(judging
            ? [
                [
                  'Open submitted projects',
                  'Read summaries, repositories, demos, and pitch decks.',
                ],
                [
                  'Leave private notes',
                  'Add one comment and an optional score from 1 to 10.',
                ],
              ]
            : organiser
              ? [
                  [
                    'Review entries',
                    'View team submissions and download pitch decks.',
                  ],
                  [
                    'Manage the window',
                    'Control when teams can save and submit.',
                  ],
                ]
              : [
                  ['Create or join a team', 'Leaders invite members by link.'],
                  [
                    'Prepare your entry',
                    'Save project details and upload the PDF deck.',
                  ],
                  [
                    'Submit when ready',
                    'Review once, then lock your final entry.',
                  ],
                ]
          ).map(([title, description], index) => (
            <li key={title} className="flex gap-3">
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-sm font-semibold text-brand"
              >
                {index + 1}
              </span>
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink/70">
                  {description}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6 border-t border-ink/10 pt-4 text-sm leading-relaxed text-ink/65">
          {judging
            ? 'Access is limited to authorised judge accounts. Comments stay private from teams.'
            : organiser
              ? 'Access is limited to authorised organiser accounts.'
              : 'Only your team and organisers can see your saved entry.'}
        </p>
        <a
          href="/event/"
          className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand underline"
        >
          View schedule and event details
        </a>
      </aside>
    </div>
  )
}
