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
export type MilestoneCategory =
  'Registration' | 'Workshop' | 'Deadline' | 'Judging' | 'Results'
export interface Milestone {
  id: string
  date: string
  /** ISO start date (MYT); `end` marks the last day of a multi-day milestone. */
  dateTime: string
  end?: string
  time?: string
  title: string
  description: string
  category: MilestoneCategory
}
export interface TimelinePhase {
  id: string
  label: string
  start: string
  end: string
  color: 'blue' | 'yellow' | 'green'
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
  date: '26 Oct – 15 Nov 2026',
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
    id: 'promotion',
    date: '26 Oct',
    dateTime: '2026-10-26',
    title: 'Registration open',
    description: 'Sign up your team through the official registration form.',
    category: 'Registration',
  },
  {
    id: 'briefing',
    date: '3 Nov',
    dateTime: '2026-11-03',
    title: 'Problem statement briefing & Gemini training',
    description: 'Hear the problem statements and learn to build with Gemini.',
    category: 'Workshop',
  },
  {
    id: 'registration-closes',
    date: '8 Nov',
    dateTime: '2026-11-08',
    title: 'Registration closes',
    description: 'Last day to register your team for the hackathon.',
    category: 'Deadline',
  },
  {
    id: 'submission',
    date: '10 Nov',
    dateTime: '2026-11-10T23:59+08:00',
    time: '11:59 PM (MYT)',
    title: 'Prototype submission deadline',
    description: "Submit your team's working prototype for assessment.",
    category: 'Deadline',
  },
  {
    id: 'assessment',
    date: '11–14 Nov',
    dateTime: '2026-11-11',
    end: '2026-11-14',
    title: 'Submission assessment',
    description: 'Every submitted prototype is reviewed and scored.',
    category: 'Judging',
  },
  {
    id: 'announcement',
    date: '15 Nov',
    dateTime: '2026-11-15',
    title: 'Top 5 announcement',
    description: 'The five strongest teams are announced.',
    category: 'Results',
  },
]
// Spans drawn on the timeline's phase strip, derived from the milestones above.
export const timelinePhases: readonly TimelinePhase[] = [
  {
    id: 'registration',
    label: 'Registration',
    start: '2026-10-26',
    end: '2026-11-08',
    color: 'blue',
  },
  {
    id: 'build',
    label: 'Briefing & build',
    start: '2026-11-03',
    end: '2026-11-10',
    color: 'yellow',
  },
  {
    id: 'judging',
    label: 'Judging & results',
    start: '2026-11-11',
    end: '2026-11-15',
    color: 'green',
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
