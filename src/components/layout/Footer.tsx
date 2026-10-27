import { container } from '../ui/styles'
import { BrandLogo } from '../brand/BrandLogo'
import { communityLinks, event } from '../../features/hackathon/content'

export function Footer({
  eventName,
  organizer,
}: {
  eventName: string
  organizer: string
}) {
  const discord = communityLinks.find((link) => link.platform === 'discord')
  const otherLinks = communityLinks.filter(
    (link) => link.platform !== 'discord',
  )

  return (
    <footer className="border-t border-ink/15">
      <div
        className={`${container} grid gap-8 py-12 text-sm text-ink/65 sm:grid-cols-[1.2fr_1fr] lg:grid-cols-[1.4fr_1fr_auto] lg:items-start`}
      >
        <div className="space-y-3">
          <a href="#top" className="inline-flex font-bold text-ink">
            <BrandLogo />
          </a>
          <p className="max-w-sm leading-relaxed text-ink/70">{eventName}</p>
          <p className="max-w-sm text-xs leading-relaxed text-ink/70">
            Organised by {organizer}. Event coordination and execution supported
            by {event.supportingOrganization}.
          </p>
        </div>

        {communityLinks.length > 0 && (
          <nav aria-label="Social media and community" className="space-y-3">
            <h2 className="text-sm font-semibold text-ink">Connect with us</h2>
            <ul className="flex flex-col gap-2">
              {discord && (
                <li>
                  <a
                    href={discord.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm font-medium text-brand underline transition-colors hover:text-ink"
                  >
                    <CommunityIcon platform="discord" />
                    {discord.label}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
              )}
              {otherLinks.map((link) => (
                <li key={link.url}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm font-medium text-ink/75 underline transition-colors hover:text-brand"
                  >
                    <CommunityIcon platform={link.platform} />
                    {link.label}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <p className="self-end text-ink/55 lg:text-right">© 2026 {organizer}</p>
      </div>
    </footer>
  )
}

function CommunityIcon({ platform }: { platform: 'linktree' | 'discord' }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="currentColor"
      className="shrink-0"
    >
      {/* Brand silhouettes from Simple Icons (CC0). */}
      <path
        d={
          platform === 'linktree'
            ? 'm13.73635 5.85251 4.00467-4.11665 2.3248 2.3808-4.20064 4.00466h5.9085v3.30473h-5.9365l4.22865 4.10766-2.3248 2.3338L12.0005 12.099l-5.74052 5.76852-2.3248-2.3248 4.22864-4.10766h-5.9375V8.12132h5.9085L3.93417 4.11666l2.3248-2.3808 4.00468 4.11665V0h3.4727zm-3.4727 10.30614h3.4727V24h-3.4727z'
            : 'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z'
        }
      />
    </svg>
  )
}
