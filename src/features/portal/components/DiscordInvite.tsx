import { communityLinks } from '../../hackathon/content'

// Shown to participants once they have saved their details in the portal.
export function DiscordInvite() {
  const discord = communityLinks.find((link) => link.platform === 'discord')
  if (!discord) return null
  return (
    <div className="rounded-2xl border border-leaf/20 bg-panel-green p-4 text-sm leading-relaxed">
      <p className="font-semibold text-leaf">You’re registered.</p>
      <p className="mt-1 text-ink/70">
        Join the Discord for announcements, finding teammates, and help from the
        organisers.
      </p>
      <a
        href={discord.url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand underline"
      >
        {discord.label}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </div>
  )
}
