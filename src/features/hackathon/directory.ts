import {
  teamInstitutionRule,
  audienceRule,
} from '../../../shared/portal/notice.ts'

export interface DirectoryEntry {
  id: string
  name: string
  description: string
  image?: string
  url?: `https://${string}`
}

export interface DirectoryGroup {
  id: string
  title: string
  emptyMessage: string
  entries: readonly DirectoryEntry[]
}

/** Display order is part of the event's approved sponsor lockup. */
export const eventPartners = [
  {
    id: 'nexconnect',
    name: 'NexConnect 2026',
    image: '/partners/nexconnect-2026.png',
    width: 1140,
    height: 1136,
    role: '',
  },
  {
    id: 'ntt-data',
    name: 'NTT DATA',
    image: '/partners/ntt-data.svg',
    width: 340,
    height: 70,
    role: 'Sponsor',
  },
  {
    id: 'google-cloud',
    name: 'Google Cloud',
    image: '/partners/google-cloud.svg',
    width: 123,
    height: 20,
    role: '',
  },
  {
    id: 'gdgoc-apu',
    name: 'GDGOC APU',
    image: null,
    width: 0,
    height: 0,
    role: 'Event execution support',
  },
] as const

// Add only confirmed people and partners; use locally stored, approved images.
export const communityGroups: readonly DirectoryGroup[] = [
  {
    id: 'speakers',
    title: 'Speakers',
    emptyMessage: 'The speaker lineup will be announced here.',
    entries: [],
  },
  {
    id: 'judges',
    title: 'Judges',
    emptyMessage: 'The judging panel will be announced before the event.',
    entries: [],
  },
  {
    id: 'partners',
    title: 'Partners',
    emptyMessage: 'Confirmed partners and sponsors will be announced here.',
    entries: [],
  },
]

export const participationDetails = [
  {
    title: 'Eligibility',
    description: `${audienceRule} Every participant signs in with their own account and adds their details before joining a team. Contact the organisers on Discord if you need clarification before registering.`,
  },
  {
    title: 'Team formation',
    description: `Teams must have 2–5 members, including the leader. ${teamInstitutionRule} The leader creates a team in the workspace and shares a private invite link; every member signs in with their own account. Ask in Discord if you are looking for teammates.`,
  },
  {
    title: 'Submissions',
    description:
      'Prepare a project title, challenge, summary of at least 50 characters, HTTPS repository link, deployed website demo URL, demo video link, and PDF pitch deck up to 10 MB. Save drafts in the team workspace, then review and confirm your final entry.',
  },
  {
    title: 'Judging',
    description:
      'Judging criteria will be released soon. Assessment is scheduled for 13–14 November, followed by the top-five announcement on 15 November. Follow the community channels for the criteria.',
  },
] as const
