import { useEffect, useRef, useState } from 'react'
import { container } from '../ui/styles'
import { BrandLogo } from '../brand/BrandLogo'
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
  const [active, setActive] = useState(
    items.find((item) => item.href === currentPath)?.id ??
      (currentPath === '/' ? items[0]?.id : '') ??
      '',
  )
  const toggleRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (currentPath !== '/') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id)
        }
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
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        toggleRef.current?.focus()
      }
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [open])
  return (
    <header className="sticky top-0 z-30 border-b border-ink/10 bg-canvas">
      <nav
        aria-label="Main navigation"
        className={`${container} relative flex min-h-22 items-center justify-between gap-6`}
      >
        <a
          href="/"
          aria-label="GDG on Campus APU home"
          onClick={() => setOpen(false)}
          className="shrink-0 rounded-md"
        >
          <BrandLogo compact />
        </a>
        <button
          type="button"
          ref={toggleRef}
          aria-expanded={open}
          aria-controls="primary-menu"
          onClick={() => setOpen((value) => !value)}
          className="min-h-12 rounded-full border border-ink/20 px-4 text-sm xl:hidden"
        >
          {open ? 'Close menu' : 'Menu'}
        </button>
        <div
          id="primary-menu"
          className={`${open ? 'flex' : 'hidden'} absolute inset-x-0 top-full flex-col gap-2 border-b border-ink/15 bg-canvas p-6 xl:static xl:flex xl:flex-row xl:items-center xl:gap-6 xl:border-0 xl:p-0`}
        >
          {items
            .filter(
              (link) =>
                !currentPath.startsWith('/portal') ||
                link.id === 'event' ||
                link.id === 'portal',
            )
            .map((link) => (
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
          <ActionLink
            href={
              currentPath.startsWith('/portal')
                ? '/'
                : event.registration.status === 'open'
                  ? event.registration.url
                  : '/#register'
            }
            onClick={() => setOpen(false)}
            target={
              !currentPath.startsWith('/portal') &&
              event.registration.status === 'open'
                ? '_blank'
                : undefined
            }
            rel={
              !currentPath.startsWith('/portal') &&
              event.registration.status === 'open'
                ? 'noopener noreferrer'
                : undefined
            }
          >
            {currentPath.startsWith('/portal')
              ? 'Back to hackathon'
              : 'Register now'}
            {!currentPath.startsWith('/portal') &&
              event.registration.status === 'open' && (
                <span className="sr-only"> (opens in a new tab)</span>
              )}
          </ActionLink>
        </div>
      </nav>
    </header>
  )
}
