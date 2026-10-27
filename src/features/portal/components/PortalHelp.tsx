import { communityLinks } from '../../hackathon/content'

export function PortalHelp() {
  const discord = communityLinks.find((link) => link.platform === 'discord')
  if (!discord) return null
  return (
    <p className="mt-4 text-sm leading-relaxed">
      Need help?{' '}
      <a
        href={discord.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center font-semibold underline"
      >
        Ask the organisers on Discord
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      .
      <span className="mt-1 block text-xs opacity-80">
        Never share your sign-in link or password in a public channel.
      </span>
    </p>
  )
}
