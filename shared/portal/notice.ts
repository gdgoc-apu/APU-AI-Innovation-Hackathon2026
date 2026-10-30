export const privacyNotice = {
  title: 'What we collect and why',
  summary:
    'We collect your name as per IC/passport, university, course, year of study and WhatsApp number to run the hackathon, contact your team, and verify eligibility. Your account email is taken from sign-in and cannot be edited here.',
  storage:
    'Your resume is required. It is stored in the portal’s own private storage — not in Google Drive — and only the organisers can open it.',
  consentLabel:
    'I agree to the data privacy notice above and confirm these details are accurate.',
} as const

/** Eligibility rule shown where a participant picks their university and where a team is formed. */
export const teamInstitutionRule =
  'Team members must be from the same university.'

/** Who may take part, stated once and reused on every public page. */
export const audienceRule =
  'Only Asia Pacific University (APU) students can take part.'

export const profileWording = {
  stepTitle: 'Add your details',
  stepIntro:
    'Everyone on a team fills this in once for themselves. Your leader does not need to enter your information.',
} as const
