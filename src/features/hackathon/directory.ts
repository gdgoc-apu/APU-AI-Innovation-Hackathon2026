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

// Add only confirmed people and partners; use locally stored, approved images.
export const communityGroups: readonly DirectoryGroup[] = [
  {
    id: 'speakers',
    title: 'Speakers',
    emptyMessage: 'The speaker lineup will be announced here.',
    entries: [],
  },
  {
    id: 'mentors',
    title: 'Mentors',
    emptyMessage:
      'Confirmed mentors and their areas of expertise will be listed here.',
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
    description:
      'Participant eligibility and registration requirements are being confirmed.',
  },
  {
    title: 'Team formation',
    description:
      'Team size and any matching arrangements will be published with registration.',
  },
  {
    title: 'Submissions',
    description:
      'Submission format, deadlines, and project requirements will be published before the competition.',
  },
  {
    title: 'Judging',
    description:
      'The evaluation criteria and scoring rubric will be published before judging.',
  },
] as const
