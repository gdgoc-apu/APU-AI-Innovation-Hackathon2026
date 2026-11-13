import {
  teamInstitutionRule,
  audienceRule,
} from '../../../shared/portal/notice.ts'

export type Accent = 'brand' | 'leaf' | 'rose'

export const communityLinks: readonly {
  platform: 'linktree' | 'discord'
  label: string
  url: `https://${string}`
}[] = [
  {
    platform: 'linktree',
    label: 'Social media',
    url: 'https://linktr.ee/gdgoc.apu',
  },
  {
    platform: 'discord',
    label: 'Join our Discord',
    url: 'https://discord.gg/uTMW3YXV3b',
  },
]
export interface Track {
  id: string
  title: string
  description: string
  accent: Accent
  ideas: readonly string[]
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
  endsAt?: string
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
  supportingOrganization: string
  date: string
  venue: string
  description: string
  registration: RegistrationState
}

// Replace unconfirmed details here before publishing.
export const event: Readonly<EventDetails> = {
  name: 'APU Cloud Innovation Hackathon 2026',
  organizer: 'APU School of Technology',
  supportingOrganization: 'GDGOC APU',
  date: '26 Oct – 17 Nov 2026',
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
    ideas: [
      'Finding and accessing campus services',
      'More accessible student experiences',
      'Connecting students with campus resources',
    ],
    title: 'Smart Campus & Student Experience',
    description:
      'Build connected experiences that make campus life more useful, accessible, and engaging.',
    accent: 'brand',
  },
  {
    id: 'campus',
    ideas: [
      'Automating repetitive campus workflows',
      'Connecting devices with useful actions',
      'Making university processes easier to use',
    ],
    title: 'Intelligent Automation & Digital Transformation',
    description:
      'Bring AI into everyday workflows and turn complex tasks into thoughtful digital solutions.',
    accent: 'leaf',
  },
  {
    id: 'open',
    ideas: [
      'Turning research data into useful insights',
      'Helping people explore patterns in data',
      'Supporting clearer, evidence-based decisions',
    ],
    title: 'Data-Driven Research & Intelligent Decision Making',
    description:
      'Connect data with real questions and help people make better decisions.',
    accent: 'rose',
  },
]
export const registrationDeadline = '2026-11-08T23:59:00+08:00'
export const submissionDeadline = '2026-11-13T12:00:00+08:00'
export const teamSize = { min: 2, max: 5 } as const

export const milestones: readonly Milestone[] = [
  {
    id: 'promotion',
    date: '26 Oct',
    dateTime: '2026-10-26',
    title: 'Registration open',
    description: 'Sign up your team through the team workspace.',
    category: 'Registration',
  },
  {
    id: 'briefing',
    date: '3 Nov',
    dateTime: '2026-11-03T18:00:00+08:00',
    time: '6:00–9:00 PM (MYT)',
    endsAt: '2026-11-03T21:00:00+08:00',
    title: 'Problem statement briefing & Gemini training',
    description: 'Hear the problem statements and learn to build with Gemini.',
    category: 'Workshop',
  },
  {
    id: 'registration-closes',
    date: '8 Nov',
    dateTime: registrationDeadline,
    time: '11:59 PM (MYT)',
    title: 'Registration closes',
    description: 'Last day to register your team for the hackathon.',
    category: 'Deadline',
  },
  {
    id: 'submission',
    date: '13 Nov',
    dateTime: submissionDeadline,
    time: '12:00 PM (MYT)',
    title: 'Prototype submission deadline',
    description: "Submit your team's working prototype for assessment.",
    category: 'Deadline',
  },
  {
    id: 'assessment',
    date: '13–14 Nov',
    dateTime: '2026-11-13',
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
    end: '2026-11-13',
    color: 'yellow',
  },
  {
    id: 'judging',
    label: 'Judging & results',
    start: '2026-11-13',
    end: '2026-11-15',
    color: 'green',
  },
]
export const prizes = [
  { place: '1st Place', amount: 2000 },
  { place: '2nd Place', amount: 1000 },
  { place: '3rd Place', amount: 700 },
  { place: '4th Place', amount: 150 },
  { place: '5th Place', amount: 150 },
] as const

export const prizePool = prizes.reduce(
  (total, prize) => total + prize.amount,
  0,
)

export const faqs: readonly FAQItem[] = [
  {
    id: 'audience',
    question: 'Who is this event for?',
    answer: `${audienceRule} This hackathon is organised by APU School of Technology, with GDGOC APU supporting event coordination and execution. If you are unsure whether you can join, contact the GDGOC APU team on Discord before registering.`,
  },
  {
    id: 'team',
    question: 'Can I join without a team?',
    answer: `Teams must have 2–5 members, including the leader. ${teamInstitutionRule} If you are looking for teammates, ask in the Discord community. In the workspace, the leader creates the team and invites each member to join with their own account.`,
  },
  {
    id: 'experience',
    question: 'Do I need AI experience?',
    answer:
      'The schedule includes an online problem statement briefing and Gemini training on 3 November 2026, from 6:00 PM to 9:00 PM Malaysia time (MYT). Check the registration form or ask the organisers about any prerequisites before joining.',
  },
  {
    id: 'registration-workspace',
    question: 'Is creating a workspace account the same as registering?',
    answer:
      'Yes. Sign in to the team workspace with your own account and add your participant details to register. Then create or join a team and prepare your project. Use the same account each time you return.',
  },
  {
    id: 'deliverables',
    question: 'What do I need to submit?',
    answer:
      'The workspace requires a project title, a selected challenge, a summary of at least 50 characters, an HTTPS repository link, a deployed website demo URL, a demo video link, and a PDF pitch deck up to 10 MB. Only the team leader can edit and submit the final entry; final submission locks the project and PDF.',
  },
  {
    id: 'judging',
    question: 'How will projects be judged?',
    answer:
      'Judging criteria will be released soon. Assessment is scheduled for 13–14 November, with the top-five announcement on 15 November. Follow the community channels for the published criteria.',
  },
  {
    id: 'deadlines',
    question: 'When do registration and submissions close?',
    answer:
      'Registration closes on 8 November 2026 at 11:59 PM Malaysia time (MYT). The published prototype submission deadline is 13 November 2026 at 12:00 PM (noon) MYT. The workspace shows the submission window currently enforced by the organisers.',
  },
]
export const benefits = [
  'Explore an idea beyond the classroom.',
  'Connect with the APU developer community.',
  'Create a project you can share and keep improving.',
] as const
