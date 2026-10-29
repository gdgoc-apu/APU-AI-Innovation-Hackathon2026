import type { NavigationItem } from '../components/layout/Header'

export const navigation = [
  { id: 'about', label: 'About', href: '/#about' },
  { id: 'event', label: 'Event', href: '/event/' },
  { id: 'community', label: 'Community', href: '/community/' },
  { id: 'faq', label: 'FAQ', href: '/#faq' },
  { id: 'portal', label: 'Team workspace', href: '/portal/' },
] as const satisfies readonly NavigationItem[]
