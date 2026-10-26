export type Accent = 'brand' | 'leaf' | 'rose'

// Populate with the organiser's confirmed social profiles and Discord invite.
export const communityLinks: readonly {
  label: string
  url: `https://${string}`
}[] = []
export interface Track {
  id: string
  title: string
  description: string
  accent: Accent
}
export interface Milestone {
  id: string
  title: string
  description: string
}
export interface FAQItem {
  id: string
  question: string
  answer: string
}

export type RegistrationState =
  | { status: 'upcoming' | 'closed'; message: string }
  | { status: 'open'; url: `https://${string}` }

interface EventDetails {
  name: string
  organizer: string
  date: string
  venue: string
  description: string
  registration: RegistrationState
}

// Replace unconfirmed details here before publishing.
export const event: Readonly<EventDetails> = {
  name: 'APU AI Innovation Hackathon 2026',
  organizer: 'GDGOC APU',
  date: 'Dates to be announced',
  venue: 'Asia Pacific University, Kuala Lumpur',
  registration: {
    status: 'open',
    url: 'https://forms.gle/hUwwa6zvepqhT6fr6',
  },
  description: 'When Cloud, IoT, and Network Converge',
}
export const tracks: readonly Track[] = [
  {
    id: 'human',
    title: 'Smart Campus & Student Experience',
    description:
      'Build connected experiences that make campus life more useful, accessible, and engaging.',
    accent: 'brand',
  },
  {
    id: 'campus',
    title: 'Intelligent Automation & Digital Transformation',
    description:
      'Bring AI into everyday workflows and turn complex tasks into thoughtful digital solutions.',
    accent: 'leaf',
  },
  {
    id: 'open',
    title: 'Data-Driven Research & Intelligent Decision Making',
    description:
      'Connect data with real questions and help people make better decisions.',
    accent: 'rose',
  },
]
export const milestones: readonly Milestone[] = [
  {
    id: 'register',
    title: 'Find your crew',
    description: 'Registration details coming soon',
  },
  {
    id: 'build',
    title: 'Build & experiment',
    description: 'Event schedule coming soon',
  },
  {
    id: 'pitch',
    title: 'Pitch the future',
    description: 'Final showcase details coming soon',
  },
]
export const prizes = [
  { place: '1st Place', amount: 2500 },
  { place: '2nd Place', amount: 1500 },
  { place: '3rd Place', amount: 1000 },
  { place: '4th Place', amount: 600 },
  { place: '5th Place', amount: 400 },
] as const

export const prizePool = prizes.reduce(
  (total, prize) => total + prize.amount,
  0,
)

export const faqs: readonly FAQItem[] = [
  {
    id: 'audience',
    question: 'Who is this event for?',
    answer:
      'The event is being organized by GDGOC APU for curious builders. Full eligibility and participation rules will be shared when registration opens.',
  },
  {
    id: 'team',
    question: 'Can I join without a team?',
    answer:
      'Team size and matching arrangements will be announced with the registration details.',
  },
  {
    id: 'experience',
    question: 'Do I need AI experience?',
    answer:
      'Bring your curiosity and willingness to learn. Specific requirements and preparation resources will be announced before the event.',
  },
]
export const benefits = [
  'Explore an idea beyond the classroom.',
  'Connect with the APU developer community.',
  'Create a project you can share and keep improving.',
] as const
