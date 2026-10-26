import { container } from '../ui/styles'
import { BrandLogo } from '../brand/BrandLogo'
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
      <p>© 2026 {organizer}</p>
    </footer>
  )
}
