import { container } from '../ui/styles'
import { BrandLogo } from '../brand/BrandLogo'
import { communityLinks } from '../../features/hackathon/content'
export function Footer({
  eventName,
  organizer,
}: {
  eventName: string
  organizer: string
}) {
  return (
    <footer
      className={`${container} flex flex-wrap items-center justify-between gap-8 border-t border-ink/15 py-12 text-sm text-ink/65`}
    >
      <a href="#top" className="font-bold text-ink">
        <BrandLogo />
      </a>
      <p>{eventName}</p>
      {communityLinks.length > 0 && (
        <nav aria-label="Social media and community">
          <h2 className="font-semibold text-ink">Connect with us</h2>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
            {communityLinks.map((link) => (
              <li key={link.url}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center font-medium text-brand underline"
                >
                  {link.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <p>© 2026 {organizer}</p>
    </footer>
  )
}
