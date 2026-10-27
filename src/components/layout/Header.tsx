import { useEffect, useRef, useState } from 'react'
import { container } from '../ui/styles'
import { BrandLogo } from '../brand/BrandLogo'
import { BrandMark } from '../brand/BrandMark'
import { ActionLink } from '../ui/ActionLink'
import { event } from '../../features/hackathon/content'

export interface NavigationItem {
  id: string
  label: string
  href: string
}

export function Header({
  items,
  currentPath = '/',
}: {
  items: readonly NavigationItem[]
  currentPath?: string
}) {
  const [open, setOpen] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [active, setActive] = useState(
    items.find((item) => item.href === currentPath)?.id ??
      (currentPath === '/' ? items[0]?.id : '') ??
      '',
  )
  const toggleRef = useRef<HTMLButtonElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const isPortal = currentPath.startsWith('/portal')
  const registration = event.registration
  const links = items.filter(
    (link) => link.id !== 'portal' && (!isPortal || link.id === 'event'),
  )

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    void import('../../features/portal/client')
      .then(({ getPortalClient }) => {
        if (!active) return
        const client = getPortalClient()
        if (!client) return
        const subscription = client.auth.onAuthStateChange(
          (_event, session) => {
            if (active) setSignedIn(!!session)
          },
        )
        unsubscribe = () => subscription.data.subscription.unsubscribe()
      })
      .catch(() => {
        /* Public navigation remains usable if sign-in is unavailable. */
      })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    if (currentPath !== '/') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) setActive(entry.target.id)
      },
      { rootMargin: '-15% 0px -60% 0px' },
    )
    for (const item of items) {
      if (!item.href.startsWith('/#')) continue
      const section = document.getElementById(item.id)
      if (section) observer.observe(section)
    }
    return () => observer.disconnect()
  }, [items, currentPath])

  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() =>
      menuRef.current?.querySelector<HTMLAnchorElement>('a')?.focus(),
    )
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        toggleRef.current?.focus()
      }
    }
    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !headerRef.current?.contains(event.target)
      )
        setOpen(false)
    }
    const desktop = window.matchMedia('(min-width: 1280px)')
    const closeOnResize = () => {
      if (desktop.matches) setOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOutside)
    desktop.addEventListener('change', closeOnResize)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOutside)
      desktop.removeEventListener('change', closeOnResize)
    }
  }, [open])

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 border-b border-ink/10 bg-canvas"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOpen(false)
      }}
    >
      <nav
        aria-label="Main navigation"
        className={`${container} relative flex min-h-20 items-center justify-between gap-3 md:min-h-22 xl:gap-6`}
      >
        <a
          href="/"
          aria-label="GDG on Campus APU home"
          className="shrink-0 rounded-md"
          onClick={() => setOpen(false)}
        >
          <span className="hidden sm:inline-flex">
            <BrandLogo compact />
          </span>
          <span className="inline-flex items-center gap-2 sm:hidden">
            <BrandMark />
            <span className="text-sm font-semibold leading-tight text-ink">
              GDGOC
              <br />
              <span className="text-xs font-normal text-ink/65">APU</span>
            </span>
          </span>
        </a>
        <div
          ref={menuRef}
          id="primary-menu"
          className={`${open ? 'flex' : 'hidden'} absolute inset-x-0 top-full flex-col gap-1 border-b border-ink/15 bg-canvas p-6 xl:static xl:ml-auto xl:flex xl:flex-row xl:items-center xl:gap-5 xl:border-0 xl:p-0`}
        >
          {links.map((link) => (
            <a
              key={link.id}
              href={link.href}
              aria-current={
                active === link.id
                  ? currentPath === '/'
                    ? 'location'
                    : 'page'
                  : undefined
              }
              onClick={() => setOpen(false)}
              className="rounded-sm py-3 text-sm font-medium text-ink/75 transition-colors hover:text-brand aria-[current]:text-brand aria-[current]:underline aria-[current]:decoration-brand/40"
            >
              {link.label}
            </a>
          ))}
          {isPortal && (
            <a
              href="/"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-11 items-center rounded-sm py-3 text-sm font-semibold text-brand transition-colors hover:text-ink xl:hidden"
            >
              ← Back to hackathon
            </a>
          )}
          {!isPortal && (
            <div className="mt-4 space-y-2 border-t border-ink/10 pt-4 xl:hidden">
              <p className="text-xs leading-relaxed text-ink/55">
                Register for the event first. Sign in later for your team
                workspace.
              </p>
              <ActionLink
                href={
                  registration.status === 'open'
                    ? registration.url
                    : '/#register'
                }
                target={registration.status === 'open' ? '_blank' : undefined}
                rel={
                  registration.status === 'open'
                    ? 'noopener noreferrer'
                    : undefined
                }
                onClick={() => setOpen(false)}
                className="w-full"
              >
                Register now
                <span className="sr-only">
                  {registration.status === 'open'
                    ? ' (opens in a new tab)'
                    : ''}
                </span>
              </ActionLink>
            </div>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2 xl:ml-0 xl:gap-3">
          {isPortal ? (
            <a
              href="/"
              className="hidden min-h-11 items-center rounded-full border border-ink/15 px-4 text-sm font-semibold text-ink/75 transition-colors hover:border-brand hover:text-brand xl:inline-flex"
            >
              ← Hackathon
            </a>
          ) : null}
          <a
            href={isPortal ? '#portal-content' : '/portal/'}
            aria-current={isPortal ? 'page' : undefined}
            title={
              signedIn
                ? 'Open your team workspace'
                : 'Sign in to your team workspace'
            }
            className={`inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold transition-colors duration-200 active:scale-[0.98] motion-reduce:active:scale-100 ${isPortal ? 'bg-panel-blue text-brand' : 'border border-ink/20 text-ink hover:border-brand hover:text-brand'}`}
            onClick={() => setOpen(false)}
          >
            {signedIn ? 'Workspace' : 'Sign in'}
          </a>
          {!isPortal && (
            <div className="hidden xl:block">
              <ActionLink
                href={
                  registration.status === 'open'
                    ? registration.url
                    : '/#register'
                }
                target={registration.status === 'open' ? '_blank' : undefined}
                rel={
                  registration.status === 'open'
                    ? 'noopener noreferrer'
                    : undefined
                }
              >
                Register now
                {registration.status === 'open' && (
                  <span className="sr-only"> (opens in a new tab)</span>
                )}
              </ActionLink>
            </div>
          )}
          <button
            type="button"
            ref={toggleRef}
            aria-expanded={open}
            aria-controls="primary-menu"
            aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setOpen((value) => !value)}
            className="flex size-11 items-center justify-center rounded-full border border-ink/20 text-ink transition-colors hover:border-brand hover:text-brand xl:hidden"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            >
              {open ? (
                <path d="m6 6 12 12M6 18 18 6" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>
      </nav>
    </header>
  )
}
